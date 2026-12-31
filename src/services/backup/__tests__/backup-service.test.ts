import * as backupReminder from '../backup-reminder';
import {
  BackupError,
  createEncryptedBackup,
  restoreFromEncryptedBackup,
} from '../backup-service';
import * as cryptoService from '@/services/security/crypto';

jest.mock('@/services/security/crypto', () => {
  const crypto = jest.requireActual('crypto');
  const { Buffer } = jest.requireActual('buffer');
  return {
    DEFAULT_KDF_PARAMS: {
      algorithm: 'argon2id',
      memoryKb: 65536,
      iterations: 3,
      parallelism: 1,
      keyLength: 32,
    },
    generateRandomHex: (byteCount = 32) => crypto.randomBytes(byteCount).toString('hex'),
    deriveKeyArgon2id: jest.fn(async (password: string, saltHex: string) => {
      return crypto
        .pbkdf2Sync(password, Buffer.from(saltHex, 'hex'), 1000, 32, 'sha256')
        .toString('hex');
    }),
    encryptAesGcm: jest.fn(async (plaintext: string, keyHex: string) => {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
      let encrypted = cipher.update(plaintext, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      const tag = cipher.getAuthTag().toString('hex');
      return {
        ciphertextHex: encrypted,
        nonceHex: iv.toString('hex'),
        authTagHex: tag,
      };
    }),
    decryptAesGcm: jest.fn(
      async (ciphertextHex: string, keyHex: string, nonceHex: string, authTagHex: string) => {
        const decipher = crypto.createDecipheriv(
          'aes-256-gcm',
          Buffer.from(keyHex, 'hex'),
          Buffer.from(nonceHex, 'hex')
        );
        decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
        let decrypted = decipher.update(ciphertextHex, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
      }
    ),
  };
});

type MockRow = Record<string, unknown>;

function createInitialDbData(): Record<string, MockRow[]> {
  return {
    app_settings: [{ key: 'language', value: 'vi', updated_at: '2026-01-01' }],
    accounts: [
      {
        id: 'acc1',
        name: 'Tiền mặt',
        type: 'cash',
        currency: 'VND',
        balance: 500000,
        icon: 'account-balance-wallet',
        color: '#CCCCFF',
        sort_order: 1,
        is_archived: 0,
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      },
    ],
    category_groups: [
      {
        id: 'cg1',
        name: 'Chi tiêu',
        icon: 'shopping-cart',
        color: '#FF7043',
        sort_order: 1,
        type: 'expense',
        is_system: 1,
        is_archived: 1,
        created_at: '2026-01-01',
      },
    ],
    categories: [],
    transactions: [
      {
        id: 'tx1',
        type: 'expense',
        amount: 50000,
        currency: 'VND',
        account_id: 'acc1',
        to_account_id: null,
        fund_id: null,
        to_fund_id: null,
        category_id: null,
        recurring_rule_id: null,
        occurrence_id: null,
        note: 'Cà phê',
        date: '2026-01-01',
        status: 'confirmed',
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      },
    ],
    budgets: [
      {
        id: 'budget1',
        name: 'Ngân sách tháng 1',
        period_type: 'monthly',
        start_date: '2026-01-01',
        currency: 'VND',
        total_budget: 12000000,
        is_active: 1,
        created_at: '2026-01-01',
        updated_at: '2026-01-01',
      },
    ],
    budget_allocations: [],
    recurring_rules: [],
    automation_occurrences: [],
    financial_goals: [],
    goal_contributions: [],
    funds: [],
  };
}

let dbData: Record<string, MockRow[]> = createInitialDbData();

jest.mock('@/database/database', () => {
  const db = {
    getAllAsync: jest.fn().mockImplementation(async (sql: string) => {
      for (const table of Object.keys(dbData)) {
        if (sql.includes(`FROM ${table}`)) {
          return dbData[table];
        }
      }
      return [];
    }),
    runAsync: jest.fn().mockImplementation(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('DELETE FROM')) {
        for (const table of Object.keys(dbData)) {
          if (sql.includes(`FROM ${table}`)) {
            dbData[table] = [];
          }
        }
      } else if (sql.includes('INSERT INTO accounts')) {
        dbData.accounts.push({
          id: params[0],
          name: params[1],
          type: params[2],
          currency: params[3],
          balance: params[4],
          icon: params[5],
          color: params[6],
          sort_order: params[7],
          is_archived: params[8],
          created_at: params[9],
          updated_at: params[10],
        });
      } else if (sql.includes('INSERT INTO category_groups')) {
        dbData.category_groups.push({
          id: params[0],
          name: params[1],
          icon: params[2],
          color: params[3],
          sort_order: params[4],
          type: params[5],
          is_system: params[6],
          is_archived: params[7],
          created_at: params[8],
        });
      } else if (sql.includes('INSERT INTO budgets')) {
        dbData.budgets.push({
          id: params[0],
          name: params[1],
          period_type: params[2],
          start_date: params[3],
          currency: params[4],
          total_budget: params[5],
          is_active: params[6],
          created_at: params[7],
          updated_at: params[8],
        });
      } else if (sql.includes('INSERT INTO transactions')) {
        dbData.transactions.push({
          id: params[0],
          type: params[1],
          amount: params[2],
          currency: params[3],
          account_id: params[4],
          to_account_id: params[5],
          fund_id: params[6],
          to_fund_id: params[7],
          category_id: params[8],
          recurring_rule_id: params[9],
          occurrence_id: params[10],
          note: params[11],
          date: params[12],
          status: params[13],
          created_at: params[14],
          updated_at: params[15],
        });
      }
    }),
    withTransactionAsync: jest.fn().mockImplementation(async (cb: () => Promise<void>) => {
      await cb();
    }),
  };

  return {
    getDatabase: () => db,
  };
});

describe('Encrypted Backup & Recovery Service', () => {
  const MASTER_PASSWORD = 'super-secret-password-123!';
  let recordCompletedSpy: jest.SpyInstance;

  beforeEach(() => {
    dbData = createInitialDbData();
    jest.clearAllMocks();
    recordCompletedSpy = jest
      .spyOn(backupReminder, 'recordBackupCompleted')
      .mockResolvedValue(undefined);
  });

  afterEach(() => {
    recordCompletedSpy.mockRestore();
  });

  it('creates an encrypted backup envelope without leaking plaintext', async () => {
    const backupJson = await createEncryptedBackup(MASTER_PASSWORD);
    expect(backupJson).toBeDefined();

    const envelope = JSON.parse(backupJson);
    expect(envelope.version).toBe(1);
    expect(envelope.schemaVersion).toBe(4);
    expect(envelope.saltHex).toHaveLength(64);
    expect(envelope.nonceHex).toHaveLength(24);
    expect(envelope.authTagHex).toHaveLength(32);
    expect(envelope.ciphertextHex).toBeDefined();

    expect(backupJson).not.toContain('Tiền mặt');
    expect(backupJson).not.toContain('Cà phê');
    expect(recordCompletedSpy).not.toHaveBeenCalled();
  });

  it('restores successfully with the correct master password and preserves budgets.total_budget', async () => {
    const backupJson = await createEncryptedBackup(MASTER_PASSWORD);
    const result = await restoreFromEncryptedBackup(backupJson, MASTER_PASSWORD);

    expect(result.success).toBe(true);
    expect(result.accountsRestored).toBe(1);
    expect(result.transactionsRestored).toBe(1);
    expect(result.budgetsRestored).toBe(1);
    expect(dbData.budgets).toHaveLength(1);
    expect(dbData.budgets[0].total_budget).toBe(12000000);
    expect(dbData.category_groups[0].is_archived).toBe(1);
  });

  it('fails safely and rejects wrong password without corrupting database', async () => {
    const backupJson = await createEncryptedBackup(MASTER_PASSWORD);

    await expect(
      restoreFromEncryptedBackup(backupJson, 'wrong-password-456')
    ).rejects.toMatchObject({
      code: 'decryptFailed',
      message: 'Mật khẩu không đúng hoặc bản sao lưu đã bị sửa đổi/hư hại.',
    });
  });

  it('fails safely when ciphertext is tampered with', async () => {
    const backupJson = await createEncryptedBackup(MASTER_PASSWORD);
    const envelope = JSON.parse(backupJson);

    const firstByte = Number.parseInt(envelope.ciphertextHex.slice(0, 2), 16) ^ 0xff;
    envelope.ciphertextHex =
      firstByte.toString(16).padStart(2, '0') + envelope.ciphertextHex.slice(2);
    const tamperedJson = JSON.stringify(envelope);

    await expect(
      restoreFromEncryptedBackup(tamperedJson, MASTER_PASSWORD)
    ).rejects.toBeInstanceOf(BackupError);
  });

  it('rejects out-of-range kdfParams with BackupError invalidKdfParams before invoking KDF', async () => {
    const backupJson = await createEncryptedBackup(MASTER_PASSWORD);
    const envelope = JSON.parse(backupJson);

    const deriveMock = cryptoService.deriveKeyArgon2id as jest.Mock;
    deriveMock.mockClear();

    envelope.kdfParams = {
      algorithm: 'argon2id',
      memoryKb: 999_999_999,
      iterations: 3,
      parallelism: 1,
      keyLength: 32,
    };

    await expect(
      restoreFromEncryptedBackup(JSON.stringify(envelope), MASTER_PASSWORD)
    ).rejects.toMatchObject({
      code: 'invalidKdfParams',
    });
    expect(deriveMock).not.toHaveBeenCalled();

    envelope.kdf = 'pbkdf2-sha256';
    envelope.kdfParams = {
      algorithm: 'pbkdf2-sha256',
      iterations: 5_000_000,
      keyLength: 32,
    };

    await expect(
      restoreFromEncryptedBackup(JSON.stringify(envelope), MASTER_PASSWORD)
    ).rejects.toMatchObject({
      code: 'invalidKdfParams',
    });
    expect(deriveMock).not.toHaveBeenCalled();
  });

  it('never records a saved backup merely when generating or failing to generate JSON', async () => {
    await expect(createEncryptedBackup('')).rejects.toMatchObject({
      code: 'passwordRequired',
    });
    expect(recordCompletedSpy).not.toHaveBeenCalled();

    const encryptMock = cryptoService.encryptAesGcm as jest.Mock;
    encryptMock.mockRejectedValueOnce(new Error('encrypt failed'));

    await expect(createEncryptedBackup(MASTER_PASSWORD)).rejects.toThrow('encrypt failed');
    expect(recordCompletedSpy).not.toHaveBeenCalled();

    await createEncryptedBackup(MASTER_PASSWORD);
    expect(recordCompletedSpy).not.toHaveBeenCalled();
  });

  it('rejects a decrypted payload missing required tables without clearing existing data', async () => {
    const envelope = JSON.parse(await createEncryptedBackup(MASTER_PASSWORD));
    const salt = envelope.saltHex;
    const key = await cryptoService.deriveKeyArgon2id(MASTER_PASSWORD, salt, envelope.kdfParams);
    Object.assign(envelope, await cryptoService.encryptAesGcm('{}', key));
    const snapshot = JSON.stringify(dbData);
    await expect(restoreFromEncryptedBackup(JSON.stringify(envelope), MASTER_PASSWORD))
      .rejects.toMatchObject({ code: 'corruptedPayload' });
    expect(JSON.stringify(dbData)).toBe(snapshot);
  });

  it('rejects malformed table rows before starting a destructive restore', async () => {
    const envelope = JSON.parse(await createEncryptedBackup(MASTER_PASSWORD));
    const key = await cryptoService.deriveKeyArgon2id(MASTER_PASSWORD, envelope.saltHex, envelope.kdfParams);
    const payload = { ...createInitialDbData(), accounts: [null] };
    Object.assign(envelope, await cryptoService.encryptAesGcm(JSON.stringify(payload), key));
    const snapshot = JSON.stringify(dbData);
    await expect(restoreFromEncryptedBackup(JSON.stringify(envelope), MASTER_PASSWORD))
      .rejects.toMatchObject({ code: 'corruptedPayload' });
    expect(JSON.stringify(dbData)).toBe(snapshot);
  });

  it.each([{}, { ...createInitialDbData().accounts[0], balance: 1.25 }])(
    'rejects invalid financial records even on adapters without native constraints', async (account) => {
      const envelope = JSON.parse(await createEncryptedBackup(MASTER_PASSWORD));
      const key = await cryptoService.deriveKeyArgon2id(MASTER_PASSWORD, envelope.saltHex, envelope.kdfParams);
      const payload = { ...createInitialDbData(), accounts: [account] };
      Object.assign(envelope, await cryptoService.encryptAesGcm(JSON.stringify(payload), key));
      const snapshot = JSON.stringify(dbData);
      await expect(restoreFromEncryptedBackup(JSON.stringify(envelope), MASTER_PASSWORD))
        .rejects.toMatchObject({ code: 'corruptedPayload' });
      expect(JSON.stringify(dbData)).toBe(snapshot);
    }
  );

  it('rejects unsupported schemaVersion cleanly', async () => {
    const backupJson = await createEncryptedBackup(MASTER_PASSWORD);
    const envelope = JSON.parse(backupJson);
    envelope.schemaVersion = 99;

    await expect(
      restoreFromEncryptedBackup(JSON.stringify(envelope), MASTER_PASSWORD)
    ).rejects.toMatchObject({
      code: 'unsupportedVersion',
    });
  });
});
