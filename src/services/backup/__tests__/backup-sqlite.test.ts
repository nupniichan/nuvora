/// <reference types="node" />

import { Buffer } from 'node:buffer';
import { createRequire } from 'node:module';
import type { DatabaseSync as SqliteDatabase, SQLInputValue } from 'node:sqlite';

import { MIGRATION_001_INITIAL } from '@/database/migrations/001_initial';
import { MIGRATION_002_GOALS_AND_LIMITS } from '@/database/migrations/002_goals_and_limits';
import { MIGRATION_003_FUNDS } from '@/database/migrations/003_funds';
import { MIGRATION_004_INDEXES_AND_SOFT_ARCHIVE } from '@/database/migrations/004_indexes_and_soft_archive';

import { BackupEnvelope, BackupPayload, createEncryptedBackup, restoreFromEncryptedBackup } from '../backup-service';

// Use Node's actual SQLite engine: the web adapter does not enforce foreign keys.
const { DatabaseSync } = createRequire(__filename)('node:sqlite') as typeof import('node:sqlite');
let mockSqlite: SqliteDatabase;

const mockDatabaseAdapter = {
  getAllAsync: async (sql: string, params: SQLInputValue[] = []) =>
    mockSqlite.prepare(sql).all(...params),
  runAsync: async (sql: string, params: SQLInputValue[] = []) =>
    mockSqlite.prepare(sql).run(...params),
  withTransactionAsync: async (operation: () => Promise<void>) => {
    mockSqlite.exec('BEGIN IMMEDIATE;');
    try {
      await operation();
      mockSqlite.exec('COMMIT;');
    } catch (error) {
      mockSqlite.exec('ROLLBACK;');
      throw error;
    }
  },
};

jest.mock('@/database/database', () => ({
  getDatabase: () => mockDatabaseAdapter,
}));

jest.mock('@/services/security/crypto', () => ({
  DEFAULT_KDF_PARAMS: {
    algorithm: 'argon2id', memoryKb: 65_536, iterations: 3, parallelism: 1, keyLength: 32,
  },
  generateRandomHex: (size: number) => 'ab'.repeat(size),
  deriveKey: async () => 'cd'.repeat(32),
  // These tests exercise the database restore contract, not encryption.
  encryptAesGcm: async (plaintext: string) => ({
    ciphertextHex: Buffer.from(plaintext).toString('hex'),
    nonceHex: 'ef'.repeat(12),
    authTagHex: '01'.repeat(16),
  }),
  decryptAesGcm: async (ciphertextHex: string) => Buffer.from(ciphertextHex, 'hex').toString('utf8'),
}));

const migrations = [
  MIGRATION_001_INITIAL,
  MIGRATION_002_GOALS_AND_LIMITS,
  MIGRATION_003_FUNDS,
  MIGRATION_004_INDEXES_AND_SOFT_ARCHIVE,
];

function databaseSnapshot() {
  const tables = mockSqlite.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
  ).all() as { name: string }[];
  return tables.map(({ name }) => ({
    name,
    rows: mockSqlite.prepare(`SELECT * FROM "${name}" ORDER BY rowid;`).all(),
  }));
}

describe('Backup restore against SQLite with foreign keys enabled', () => {
  beforeEach(() => {
    mockSqlite = new DatabaseSync(':memory:');
    mockSqlite.exec('PRAGMA foreign_keys = ON;');
    for (const migration of migrations) {
      for (const statement of migration.up) mockSqlite.exec(statement);
    }
    mockSqlite.exec(`
      INSERT INTO app_settings VALUES ('currency', 'VND', '2026-01-01');
      INSERT INTO accounts (id, name, type, currency, balance, created_at, updated_at)
        VALUES ('wallet', 'Wallet', 'cash', 'VND', 100000, '2026-01-01', '2026-01-01');
      INSERT INTO funds (id, name, balance, currency, created_at, updated_at)
        VALUES ('reserve', 'Reserve', 50000, 'VND', '2026-01-01', '2026-01-01');
      INSERT INTO category_groups (id, name, type, is_archived, created_at)
        VALUES ('utilities', 'Utilities', 'expense', 1, '2026-01-01');
      INSERT INTO categories (id, group_id, name, is_archived, created_at)
        VALUES ('electricity', 'utilities', 'Electricity', 1, '2026-01-01');
      INSERT INTO recurring_rules (
        id, name, type, amount, currency, account_id, category_id, frequency,
        start_date, created_at, updated_at
      ) VALUES (
        'rule', 'Monthly bill', 'expense', 10000, 'VND', 'wallet', 'electricity',
        'monthly', '2026-01-01', '2026-01-01', '2026-01-01'
      );
      INSERT INTO automation_occurrences (
        id, recurring_rule_id, scheduled_date, transaction_id, status
      ) VALUES ('occurrence', 'rule', '2026-01-01', 'transaction', 'confirmed');
      INSERT INTO transactions (
        id, type, amount, currency, account_id, fund_id, category_id, recurring_rule_id,
        occurrence_id, date, created_at, updated_at
      ) VALUES (
        'transaction', 'expense', 10000, 'VND', 'wallet', 'reserve', 'electricity',
        'rule', 'occurrence', '2026-01-01', '2026-01-01', '2026-01-01'
      );
      INSERT INTO budgets (
        id, name, period_type, start_date, currency, total_budget, created_at, updated_at
      ) VALUES ('budget', 'January', 'monthly', '2026-01-01', 'VND', 500000, '2026-01-01', '2026-01-01');
      INSERT INTO budget_allocations (id, budget_id, category_id, rule_type, amount)
        VALUES ('allocation', 'budget', 'electricity', 'fixed', 20000);
      INSERT INTO financial_goals (
        id, name, target_amount, current_amount, linked_category_id, linked_account_id, created_at, updated_at
      ) VALUES ('goal', 'Savings', 100000, 5000, 'electricity', 'wallet', '2026-01-01', '2026-01-01');
      INSERT INTO goal_contributions (id, goal_id, amount, transaction_id, date, created_at)
        VALUES ('contribution', 'goal', 5000, 'transaction', '2026-01-01', '2026-01-01');
    `);
  });

  afterEach(() => mockSqlite.close());

  it('round-trips linked recurring transactions, funds, goals and archived categories', async () => {
    const expected = databaseSnapshot();
    const backup = await createEncryptedBackup('test-password');
    mockSqlite.exec("UPDATE accounts SET balance = 1 WHERE id = 'wallet';");

    await expect(restoreFromEncryptedBackup(backup, 'test-password')).resolves.toMatchObject({
      success: true, accountsRestored: 1, transactionsRestored: 1, budgetsRestored: 1, recurringRulesRestored: 1,
    });

    expect(databaseSnapshot()).toEqual(expected);
    expect(mockSqlite.prepare('PRAGMA foreign_key_check;').all()).toEqual([]);
    expect(mockSqlite.prepare('SELECT occurrence_id FROM transactions;').get())
      .toMatchObject({ occurrence_id: 'occurrence' });
  });

  it('rolls back every delete and insert if a late restore row violates a foreign key', async () => {
    const expected = databaseSnapshot();
    const envelope = JSON.parse(await createEncryptedBackup('test-password')) as BackupEnvelope;
    const payload = JSON.parse(Buffer.from(envelope.ciphertextHex, 'hex').toString('utf8')) as BackupPayload;
    payload.goal_contributions![0].goal_id = 'missing-goal';
    envelope.ciphertextHex = Buffer.from(JSON.stringify(payload)).toString('hex');

    await expect(restoreFromEncryptedBackup(JSON.stringify(envelope), 'test-password'))
      .rejects.toThrow(/FOREIGN KEY constraint failed/);

    expect(databaseSnapshot()).toEqual(expected);
    expect(mockSqlite.prepare('PRAGMA foreign_key_check;').all()).toEqual([]);
  });
});
