import { getDatabase } from '@/database/database';
import {
  AccountRow,
  AppSettingRow,
  AutomationOccurrenceRow,
  BudgetAllocationRow,
  BudgetRow,
  CategoryGroupRow,
  CategoryRow,
  FinancialGoalRow,
  FundRow,
  GoalContributionRow,
  RecurringRuleRow,
  TransactionRow,
} from '@/database/types';
import { enqueueDbWrite } from '@/database/write-queue';
import * as CryptoService from '@/services/security/crypto';

export type BackupErrorCode =
  | 'passwordRequired'
  | 'restorePasswordRequired'
  | 'invalidFormat'
  | 'unsupportedVersion'
  | 'invalidAuthData'
  | 'invalidKdfParams'
  | 'unsupportedKdf'
  | 'decryptFailed'
  | 'corruptedPayload';

export class BackupError extends Error {
  constructor(
    public readonly code: BackupErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'BackupError';
  }
}

export type BackupKdfAlgorithm = 'argon2id' | 'pbkdf2-sha256';

export interface BackupKdfParameters {
  algorithm: BackupKdfAlgorithm;
  memoryKb?: number;
  iterations: number;
  parallelism?: number;
  keyLength: number;
}

export interface BackupEnvelope {
  version: number;
  schemaVersion: number;
  createdAt: string;
  kdf: string;
  kdfParams: BackupKdfParameters | CryptoService.KdfParameters;
  saltHex: string;
  nonceHex: string;
  authTagHex: string;
  ciphertextHex: string;
}

export interface BackupPayload {
  app_settings: AppSettingRow[];
  accounts: AccountRow[];
  category_groups: CategoryGroupRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  budgets: BudgetRow[];
  budget_allocations: BudgetAllocationRow[];
  recurring_rules: RecurringRuleRow[];
  automation_occurrences: AutomationOccurrenceRow[];
  financial_goals?: FinancialGoalRow[];
  goal_contributions?: GoalContributionRow[];
  funds?: FundRow[];
}

export interface RestoreResult {
  success: boolean;
  accountsRestored: number;
  transactionsRestored: number;
  budgetsRestored: number;
  recurringRulesRestored: number;
}

const CURRENT_BACKUP_SCHEMA_VERSION = 4;
const MIN_SUPPORTED_SCHEMA_VERSION = 1;
const MAX_SUPPORTED_SCHEMA_VERSION = 4;

const KDF_BOUNDS = {
  keyLength: 32,
  argon2id: {
    minMemoryKb: 1024,
    maxMemoryKb: 262_144,
    minIterations: 1,
    maxIterations: 10,
    minParallelism: 1,
    maxParallelism: 4,
  },
  pbkdf2: {
    minIterations: 10_000,
    maxIterations: 1_000_000,
  },
} as const;

type CategoryGroupWithOptionalArchived = CategoryGroupRow & {
  is_archived?: number | null;
};

interface CryptoModuleWithOptionalDeriveKey {
  deriveKey?: (
    passwordStr: string,
    saltHex: string,
    params?: CryptoService.KdfParameters
  ) => Promise<string>;
  deriveKeyArgon2id: (
    passwordStr: string,
    saltHex: string,
    params?: CryptoService.KdfParameters
  ) => Promise<string>;
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isSupportedKdfAlgorithm(value: unknown): value is BackupKdfAlgorithm {
  return value === 'argon2id' || value === 'pbkdf2-sha256';
}

function resolveValidatedKdfParams(
  rawParams: unknown,
  envelopeKdf: unknown
): CryptoService.KdfParameters {
  if (rawParams === undefined || rawParams === null ||
      (typeof rawParams === 'object' && !Array.isArray(rawParams) && Object.keys(rawParams).length === 0)) {
    if (envelopeKdf !== undefined && !isSupportedKdfAlgorithm(envelopeKdf)) {
      throw new BackupError(
        'invalidKdfParams',
        'Thuật toán dẫn xuất khóa (KDF) không được hỗ trợ.'
      );
    }
    if (envelopeKdf === 'pbkdf2-sha256') {
      return { algorithm: 'pbkdf2-sha256', memoryKb: 0, iterations: 310_000, parallelism: 1, keyLength: 32 };
    }
    if (envelopeKdf === 'argon2id') {
      return { algorithm: 'argon2id', memoryKb: 65_536, iterations: 3, parallelism: 1, keyLength: 32 };
    }
    return CryptoService.DEFAULT_KDF_PARAMS;
  }

  if (typeof rawParams !== 'object' || Array.isArray(rawParams)) {
    throw new BackupError(
      'invalidKdfParams',
      'Tham số dẫn xuất khóa (KDF) không hợp lệ.'
    );
  }

  const paramsObj = rawParams as Record<string, unknown>;
  if (
    envelopeKdf !== undefined &&
    paramsObj.algorithm !== undefined &&
    envelopeKdf !== paramsObj.algorithm
  ) {
    throw new BackupError(
      'invalidKdfParams',
      'Tham số thuật toán KDF không khớp với bản sao lưu.'
    );
  }

  const algorithm = paramsObj.algorithm ?? envelopeKdf;
  if (paramsObj.keyLength !== KDF_BOUNDS.keyLength) {
    throw new BackupError(
      'invalidKdfParams',
      'Độ dài khóa KDF không hợp lệ.'
    );
  }

  if (algorithm === 'argon2id') {
    if (
      !isIntegerInRange(
        paramsObj.memoryKb,
        KDF_BOUNDS.argon2id.minMemoryKb,
        KDF_BOUNDS.argon2id.maxMemoryKb
      ) ||
      !isIntegerInRange(
        paramsObj.iterations,
        KDF_BOUNDS.argon2id.minIterations,
        KDF_BOUNDS.argon2id.maxIterations
      ) ||
      !isIntegerInRange(
        paramsObj.parallelism,
        KDF_BOUNDS.argon2id.minParallelism,
        KDF_BOUNDS.argon2id.maxParallelism
      )
    ) {
      throw new BackupError(
        'invalidKdfParams',
        'Tham số Argon2id vượt quá giới hạn an toàn cho phép.'
      );
    }

    return {
      algorithm: 'argon2id',
      memoryKb: paramsObj.memoryKb,
      iterations: paramsObj.iterations,
      parallelism: paramsObj.parallelism,
      keyLength: KDF_BOUNDS.keyLength,
    };
  }

  if (algorithm === 'pbkdf2-sha256') {
    if (
      !isIntegerInRange(
        paramsObj.iterations,
        KDF_BOUNDS.pbkdf2.minIterations,
        KDF_BOUNDS.pbkdf2.maxIterations
      )
    ) {
      throw new BackupError(
        'invalidKdfParams',
        'Tham số PBKDF2 vượt quá giới hạn an toàn cho phép.'
      );
    }

    return {
      algorithm: 'pbkdf2-sha256',
      memoryKb: typeof paramsObj.memoryKb === 'number' ? paramsObj.memoryKb : 0,
      iterations: paramsObj.iterations,
      parallelism: typeof paramsObj.parallelism === 'number' ? paramsObj.parallelism : 1,
      keyLength: KDF_BOUNDS.keyLength,
    };
  }

  throw new BackupError(
    'invalidKdfParams',
    'Thuật toán dẫn xuất khóa (KDF) không được hỗ trợ.'
  );
}

async function deriveBackupKey(
  password: string,
  saltHex: string,
  params: CryptoService.KdfParameters
): Promise<string> {
  const cryptoMod: CryptoModuleWithOptionalDeriveKey = CryptoService;
  try {
    if (typeof cryptoMod.deriveKey === 'function') {
      return await cryptoMod.deriveKey(password, saltHex, params);
    }
    return await cryptoMod.deriveKeyArgon2id(password, saltHex, params);
  } catch (error) {
    if (error instanceof Error && error.message === 'UNSUPPORTED_KDF_ON_WEB') {
      throw new BackupError('unsupportedKdf', 'Restore this Argon2id backup in the Android or iOS app.');
    }
    throw error;
  }
}

export async function createEncryptedBackup(password: string): Promise<string> {
  if (!password.trim()) {
    throw new BackupError(
      'passwordRequired',
      'Mật khẩu bảo vệ sao lưu không được để trống.'
    );
  }

  const db = getDatabase();

  const [
    appSettings,
    accounts,
    categoryGroups,
    categories,
    transactions,
    budgets,
    budgetAllocations,
    recurringRules,
    automationOccurrences,
    financialGoals,
    goalContributions,
    funds,
  ] = await enqueueDbWrite(() => Promise.all([
    db.getAllAsync<AppSettingRow>('SELECT * FROM app_settings;'),
    db.getAllAsync<AccountRow>('SELECT * FROM accounts;'),
    db.getAllAsync<CategoryGroupRow>('SELECT * FROM category_groups;'),
    db.getAllAsync<CategoryRow>('SELECT * FROM categories;'),
    db.getAllAsync<TransactionRow>('SELECT * FROM transactions;'),
    db.getAllAsync<BudgetRow>('SELECT * FROM budgets;'),
    db.getAllAsync<BudgetAllocationRow>('SELECT * FROM budget_allocations;'),
    db.getAllAsync<RecurringRuleRow>('SELECT * FROM recurring_rules;'),
    db.getAllAsync<AutomationOccurrenceRow>('SELECT * FROM automation_occurrences;'),
    db.getAllAsync<FinancialGoalRow>('SELECT * FROM financial_goals;'),
    db.getAllAsync<GoalContributionRow>('SELECT * FROM goal_contributions;'),
    db.getAllAsync<FundRow>('SELECT * FROM funds;'),
  ]));

  const payload: BackupPayload = {
    app_settings: appSettings,
    accounts,
    category_groups: categoryGroups,
    categories,
    transactions,
    budgets,
    budget_allocations: budgetAllocations,
    recurring_rules: recurringRules,
    automation_occurrences: automationOccurrences,
    financial_goals: financialGoals,
    goal_contributions: goalContributions,
    funds,
  };

  const payloadStr = JSON.stringify(payload);

  const saltHex = CryptoService.generateRandomHex(32);
  const kekHex = await deriveBackupKey(password, saltHex, CryptoService.DEFAULT_KDF_PARAMS);

  const { ciphertextHex, nonceHex, authTagHex } = await CryptoService.encryptAesGcm(
    payloadStr,
    kekHex
  );

  const envelope: BackupEnvelope = {
    version: 1,
    schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    kdf: CryptoService.DEFAULT_KDF_PARAMS.algorithm,
    kdfParams: CryptoService.DEFAULT_KDF_PARAMS,
    saltHex,
    nonceHex,
    authTagHex,
    ciphertextHex,
  };

  return JSON.stringify(envelope, null, 2);
}

export async function restoreFromEncryptedBackup(
  backupJsonStr: string,
  password: string
): Promise<RestoreResult> {
  if (!password.trim()) {
    throw new BackupError(
      'restorePasswordRequired',
      'Vui lòng nhập mật khẩu gốc để giải mã bản sao lưu.'
    );
  }

  let parsedEnvelope: unknown;
  try {
    parsedEnvelope = JSON.parse(backupJsonStr);
  } catch {
    throw new BackupError(
      'invalidFormat',
      'Tệp sao lưu không đúng định dạng hoặc bị hỏng.'
    );
  }

  if (!parsedEnvelope || typeof parsedEnvelope !== 'object' || Array.isArray(parsedEnvelope)) {
    throw new BackupError(
      'invalidFormat',
      'Tệp sao lưu không đúng định dạng hoặc bị hỏng.'
    );
  }

  const envelope = parsedEnvelope as Partial<BackupEnvelope>;

  if (envelope.version !== 1) {
    throw new BackupError(
      'unsupportedVersion',
      `Phiên bản bản sao lưu (${envelope.version}) không được hỗ trợ.`
    );
  }

  if (
    envelope.schemaVersion !== undefined &&
    !isIntegerInRange(
      envelope.schemaVersion,
      MIN_SUPPORTED_SCHEMA_VERSION,
      MAX_SUPPORTED_SCHEMA_VERSION
    )
  ) {
    throw new BackupError(
      'unsupportedVersion',
      `Phiên bản dữ liệu sao lưu (${envelope.schemaVersion}) không được hỗ trợ.`
    );
  }

  if (
    typeof envelope.saltHex !== 'string' ||
    !envelope.saltHex ||
    typeof envelope.nonceHex !== 'string' ||
    !envelope.nonceHex ||
    typeof envelope.authTagHex !== 'string' ||
    !envelope.authTagHex ||
    typeof envelope.ciphertextHex !== 'string' ||
    !envelope.ciphertextHex
  ) {
    throw new BackupError(
      'invalidAuthData',
      'Dữ liệu xác thực bản sao lưu không hợp lệ hoặc bị thiếu.'
    );
  }

  const validatedKdfParams = resolveValidatedKdfParams(envelope.kdfParams, envelope.kdf);
  const requestedDatabase = getDatabase();
  const kekHex = await deriveBackupKey(password, envelope.saltHex, validatedKdfParams);

  let payloadStr: string;
  try {
    payloadStr = await CryptoService.decryptAesGcm(
      envelope.ciphertextHex,
      kekHex,
      envelope.nonceHex,
      envelope.authTagHex
    );
  } catch {
    throw new BackupError(
      'decryptFailed',
      'Mật khẩu không đúng hoặc bản sao lưu đã bị sửa đổi/hư hại.'
    );
  }

  let parsedPayload: unknown;
  try {
    parsedPayload = JSON.parse(payloadStr);
  } catch {
    throw new BackupError(
      'corruptedPayload',
      'Dữ liệu tài chính sau giải mã bị hỏng.'
    );
  }

  if (!parsedPayload || typeof parsedPayload !== 'object' || Array.isArray(parsedPayload)) {
    throw new BackupError(
      'corruptedPayload',
      'Dữ liệu tài chính sau giải mã bị hỏng.'
    );
  }

  const requiredTables = ['app_settings', 'accounts', 'category_groups', 'categories',
    'transactions', 'budgets', 'budget_allocations', 'recurring_rules', 'automation_occurrences'] as const;
  const optionalTables = ['financial_goals', 'goal_contributions', 'funds'] as const;
  const rawPayload = parsedPayload as Record<string, unknown>;
  for (const table of [...requiredTables, ...optionalTables]) {
    const rows = rawPayload[table];
    if (rows === undefined && optionalTables.some((name) => name === table)) continue;
    if (!Array.isArray(rows) || rows.some((row: unknown) => !row || typeof row !== 'object' || Array.isArray(row))) {
      throw new BackupError('corruptedPayload', 'The backup contains missing or invalid financial tables.');
    }
  }
  const stringFields: Record<keyof BackupPayload, string[]> = {
    app_settings: ['key', 'value'],
    accounts: ['id', 'name', 'type', 'currency'],
    category_groups: ['id', 'name', 'type'],
    categories: ['id', 'group_id', 'name'],
    transactions: ['id', 'type', 'currency', 'account_id', 'date', 'status'],
    budgets: ['id', 'name', 'period_type', 'start_date', 'currency'],
    budget_allocations: ['id', 'budget_id', 'category_id', 'rule_type'],
    recurring_rules: ['id', 'name', 'type', 'currency', 'account_id', 'frequency', 'start_date', 'behavior'],
    automation_occurrences: ['id', 'recurring_rule_id', 'scheduled_date', 'status'],
    financial_goals: ['id', 'name', 'type', 'status'],
    goal_contributions: ['id', 'goal_id', 'date'],
    funds: ['id', 'name', 'currency'],
  };
  const moneyFields: Partial<Record<keyof BackupPayload, string[]>> = {
    accounts: ['balance'], transactions: ['amount'], recurring_rules: ['amount'],
    financial_goals: ['target_amount', 'current_amount'], goal_contributions: ['amount'], funds: ['balance'],
  };
  for (const table of [...requiredTables, ...optionalTables]) {
    const seen = new Set<string>();
    for (const row of (rawPayload[table] ?? []) as Record<string, unknown>[]) {
      const identity = row[table === 'app_settings' ? 'key' : 'id'];
      if (stringFields[table].some((field) => typeof row[field] !== 'string') ||
          typeof identity !== 'string' || !identity || seen.has(identity) ||
          moneyFields[table]?.some((field) => !Number.isSafeInteger(row[field]))) {
        throw new BackupError('corruptedPayload', 'The backup contains invalid financial records.');
      }
      seen.add(identity);
    }
  }
  const payload = parsedPayload as BackupPayload;
  const db = getDatabase();
  if (db !== requestedDatabase) throw new Error('Database session changed during backup restore.');

  await enqueueDbWrite(() => db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM goal_contributions;');
    await db.runAsync('DELETE FROM financial_goals;');
    await db.runAsync('DELETE FROM audit_logs;');
    await db.runAsync('DELETE FROM automation_occurrences;');
    await db.runAsync('DELETE FROM transactions;');
    await db.runAsync('DELETE FROM budget_allocations;');
    await db.runAsync('DELETE FROM budgets;');
    await db.runAsync('DELETE FROM recurring_rules;');
    await db.runAsync('DELETE FROM categories;');
    await db.runAsync('DELETE FROM category_groups;');
    await db.runAsync('DELETE FROM funds;');
    await db.runAsync('DELETE FROM accounts;');
    await db.runAsync('DELETE FROM app_settings;');

    for (const s of payload.app_settings || []) {
      await db.runAsync(
        'INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?);',
        [s.key, s.value, s.updated_at]
      );
    }
    for (const a of payload.accounts || []) {
      await db.runAsync(
        `INSERT INTO accounts (id, name, type, currency, balance, icon, color, sort_order, is_archived, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          a.id,
          a.name,
          a.type,
          a.currency,
          a.balance,
          a.icon,
          a.color,
          a.sort_order,
          a.is_archived,
          a.created_at,
          a.updated_at,
        ]
      );
    }
    for (const f of payload.funds || []) {
      await db.runAsync(
        `INSERT INTO funds (id, name, description, icon, color, target_amount, balance, currency, sort_order, is_deleted, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          f.id,
          f.name,
          f.description,
          f.icon,
          f.color,
          f.target_amount,
          f.balance,
          f.currency,
          f.sort_order,
          f.is_deleted,
          f.created_at,
          f.updated_at,
        ]
      );
    }
    for (const cg of payload.category_groups || []) {
      const isArchived = (cg as CategoryGroupWithOptionalArchived).is_archived ?? 0;
      await db.runAsync(
        `INSERT INTO category_groups (id, name, icon, color, sort_order, type, is_system, is_archived, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          cg.id,
          cg.name,
          cg.icon,
          cg.color,
          cg.sort_order,
          cg.type,
          cg.is_system,
          isArchived,
          cg.created_at,
        ]
      );
    }
    for (const c of payload.categories || []) {
      await db.runAsync(
        `INSERT INTO categories (id, group_id, name, icon, color, sort_order, is_archived, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [c.id, c.group_id, c.name, c.icon, c.color, c.sort_order, c.is_archived, c.created_at]
      );
    }
    for (const r of payload.recurring_rules || []) {
      await db.runAsync(
        `INSERT INTO recurring_rules (id, name, type, amount, currency, account_id, to_account_id, category_id, frequency, interval, day_of_month, day_of_week, month_end_behavior, start_date, end_date, behavior, is_active, last_processed_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          r.id,
          r.name,
          r.type,
          r.amount,
          r.currency,
          r.account_id,
          r.to_account_id,
          r.category_id,
          r.frequency,
          r.interval,
          r.day_of_month,
          r.day_of_week,
          r.month_end_behavior,
          r.start_date,
          r.end_date,
          r.behavior,
          r.is_active,
          r.last_processed_date,
          r.created_at,
          r.updated_at,
        ]
      );
    }
    // transactions.occurrence_id has a foreign key to this table on native SQLite.
    for (const o of payload.automation_occurrences || []) {
      await db.runAsync(
        `INSERT INTO automation_occurrences (id, recurring_rule_id, scheduled_date, transaction_id, status, processed_at)
         VALUES (?, ?, ?, ?, ?, ?);`,
        [o.id, o.recurring_rule_id, o.scheduled_date, o.transaction_id, o.status, o.processed_at]
      );
    }
    for (const b of payload.budgets || []) {
      await db.runAsync(
        `INSERT INTO budgets (id, name, period_type, start_date, currency, total_budget, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          b.id,
          b.name,
          b.period_type,
          b.start_date,
          b.currency,
          b.total_budget ?? null,
          b.is_active,
          b.created_at,
          b.updated_at,
        ]
      );
    }
    for (const ba of payload.budget_allocations || []) {
      await db.runAsync(
        `INSERT INTO budget_allocations (id, budget_id, category_id, rule_type, amount, percentage, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [ba.id, ba.budget_id, ba.category_id, ba.rule_type, ba.amount, ba.percentage, ba.sort_order]
      );
    }
    for (const tx of payload.transactions || []) {
      await db.runAsync(
        `INSERT INTO transactions (id, type, amount, currency, account_id, to_account_id, fund_id, to_fund_id, category_id, recurring_rule_id, occurrence_id, note, date, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          tx.id,
          tx.type,
          tx.amount,
          tx.currency,
          tx.account_id,
          tx.to_account_id,
          tx.fund_id ?? null,
          tx.to_fund_id ?? null,
          tx.category_id,
          tx.recurring_rule_id,
          tx.occurrence_id,
          tx.note,
          tx.date,
          tx.status,
          tx.created_at,
          tx.updated_at,
        ]
      );
    }
    for (const goal of payload.financial_goals || []) {
      await db.runAsync(
        'INSERT INTO financial_goals (id, name, type, icon, color, target_amount, current_amount, target_date, linked_category_id, linked_account_id, notes, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
        [
          goal.id,
          goal.name,
          goal.type,
          goal.icon,
          goal.color,
          goal.target_amount,
          goal.current_amount,
          goal.target_date,
          goal.linked_category_id,
          goal.linked_account_id,
          goal.notes,
          goal.status,
          goal.created_at,
          goal.updated_at,
        ]
      );
    }
    for (const contribution of payload.goal_contributions || []) {
      await db.runAsync(
        'INSERT INTO goal_contributions (id, goal_id, amount, transaction_id, note, date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?);',
        [
          contribution.id,
          contribution.goal_id,
          contribution.amount,
          contribution.transaction_id,
          contribution.note,
          contribution.date,
          contribution.created_at,
        ]
      );
    }
  }));

  return {
    success: true,
    accountsRestored: (payload.accounts || []).length,
    transactionsRestored: (payload.transactions || []).length,
    budgetsRestored: (payload.budgets || []).length,
    recurringRulesRestored: (payload.recurring_rules || []).length,
  };
}
