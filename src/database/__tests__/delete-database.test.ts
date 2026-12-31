import * as SQLite from 'expo-sqlite';

import { closeDatabase, deleteDatabase, getDatabase, initDatabase } from '../database';
import { runMigrations } from '../migrations';

const mockDb = {
  execAsync: jest.fn(),
  getFirstAsync: jest.fn(),
  getAllAsync: jest.fn(),
  runAsync: jest.fn(),
  withTransactionAsync: jest.fn(),
  closeAsync: jest.fn(),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
  deleteDatabaseAsync: jest.fn(),
}));
jest.mock('../migrations', () => ({ runMigrations: jest.fn() }));

const VALID_DEK = 'a'.repeat(64);

beforeEach(async () => {
  await closeDatabase();
  jest.clearAllMocks();
  mockDb.execAsync.mockResolvedValue(undefined);
  mockDb.getFirstAsync.mockResolvedValue({ cipher_version: '4.6.0' });
  mockDb.closeAsync.mockResolvedValue(undefined);
  jest.mocked(SQLite.openDatabaseAsync).mockResolvedValue(mockDb as unknown as SQLite.SQLiteDatabase);
  jest.mocked(runMigrations).mockResolvedValue(undefined);
});

test.each([
  { code: 'ERR_DATABASE_NOT_FOUND', message: "Database 'nuvora.db' not found" },
  { code: 'E_SQLITE_DELETE_DATABASE', message: 'Database /app/nuvora.db not found' },
])('deletion tolerates an already removed native database ($code)', async (error) => {
  jest.mocked(SQLite.deleteDatabaseAsync).mockRejectedValueOnce(error);
  await expect(deleteDatabase()).resolves.toBeUndefined();
});

test('deletion propagates native permission or open-connection failures', async () => {
  const error = {
    code: 'E_SQLITE_DELETE_DATABASE',
    message: 'Unable to delete database that is currently open',
  };
  jest.mocked(SQLite.deleteDatabaseAsync).mockRejectedValueOnce(error);
  await expect(deleteDatabase()).rejects.toEqual(error);
});

test.each(['', 'short', 'z'.repeat(64), `${'a'.repeat(63)}'`, "'; DROP TABLE accounts; --"])(
  'initDatabase rejects invalid encryption key (%s) before opening SQLite',
  async (invalidKey) => {
    await expect(initDatabase(invalidKey)).rejects.toThrow('Invalid or missing database encryption key.');
    expect(SQLite.openDatabaseAsync).not.toHaveBeenCalled();
  }
);

test('initDatabase configures SQLCipher key, verifies cipher_version, enables WAL and foreign_keys, and runs migrations', async () => {
  const db = await initDatabase(VALID_DEK);
  expect(db).toBe(mockDb);
  expect(SQLite.openDatabaseAsync).toHaveBeenCalledWith('nuvora.db');
  expect(mockDb.execAsync.mock.calls.map((call) => call[0])).toEqual([
    `PRAGMA key = '${VALID_DEK}';`,
    'PRAGMA journal_mode = WAL;',
    'PRAGMA foreign_keys = ON;',
  ]);
  expect(mockDb.getFirstAsync).toHaveBeenCalledWith('PRAGMA cipher_version;');
  expect(runMigrations).toHaveBeenCalledWith(mockDb);
});

test('initDatabase closes database and throws when SQLCipher is unavailable', async () => {
  mockDb.getFirstAsync.mockResolvedValueOnce(null);
  await expect(initDatabase(VALID_DEK)).rejects.toThrow('SQLCipher is not enabled in this native build.');
  expect(mockDb.closeAsync).toHaveBeenCalledTimes(1);
  expect(runMigrations).not.toHaveBeenCalled();
});

test('an existing connection does not bypass encryption key validation', async () => {
  await initDatabase(VALID_DEK);
  await expect(initDatabase('invalid')).rejects.toThrow('Invalid or missing');
  expect(SQLite.openDatabaseAsync).toHaveBeenCalledTimes(1);
});

test('a new unlock waits for a previous database close to finish', async () => {
  await initDatabase(VALID_DEK);
  let finishClose!: () => void;
  let startedClosing!: () => void;
  const closingStarted = new Promise<void>((resolve) => { startedClosing = resolve; });
  mockDb.closeAsync.mockImplementationOnce(() => {
    startedClosing();
    return new Promise<void>((resolve) => { finishClose = resolve; });
  });
  const closing = closeDatabase();
  const opening = initDatabase(VALID_DEK);
  await closingStarted;
  expect(() => getDatabase()).toThrow('not been initialized');
  expect(SQLite.openDatabaseAsync).toHaveBeenCalledTimes(1);
  finishClose();
  await closing;
  await opening;
  expect(SQLite.openDatabaseAsync).toHaveBeenCalledTimes(2);
  expect(getDatabase()).toBe(mockDb);
});

test('locking during migrations cancels initialization and closes the unexposed connection', async () => {
  let finishMigration!: () => void;
  let startedMigration!: () => void;
  const migrationStarted = new Promise<void>((resolve) => { startedMigration = resolve; });
  jest.mocked(runMigrations).mockImplementationOnce(() => {
    startedMigration();
    return new Promise<void>((resolve) => { finishMigration = resolve; });
  });
  const opening = initDatabase(VALID_DEK);
  const rejection = expect(opening).rejects.toThrow('canceled');
  await migrationStarted;
  const closing = closeDatabase();
  finishMigration();
  await rejection;
  await closing;
  expect(() => getDatabase()).toThrow('not been initialized');
  expect(mockDb.closeAsync).toHaveBeenCalledTimes(1);
});
