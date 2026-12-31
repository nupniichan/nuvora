import * as SQLite from 'expo-sqlite';

import { runMigrations } from './migrations';

const DEK_HEX_PATTERN = /^[0-9a-f]{64}$/i;

let dbInstance: SQLite.SQLiteDatabase | null = null;
let lifecycleQueue: Promise<void> = Promise.resolve();
let generation = 0;

function enqueueLifecycle<T>(task: () => Promise<T>): Promise<T> {
  const operation = lifecycleQueue.then(task);
  lifecycleQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function initDatabase(dekKeyHex: string): Promise<SQLite.SQLiteDatabase> {
  if (typeof dekKeyHex !== 'string' || !DEK_HEX_PATTERN.test(dekKeyHex)) {
    throw new Error('Invalid or missing database encryption key.');
  }

  const requestedGeneration = generation;
  return enqueueLifecycle(async () => {
    if (requestedGeneration !== generation) throw new Error('Database initialization was canceled.');
    if (dbInstance) return dbInstance;
    const db = await SQLite.openDatabaseAsync('nuvora.db');

    try {
      // Keep the established passphrase format so existing encrypted databases open.
      await db.execAsync(`PRAGMA key = '${dekKeyHex}';`);
      const cipherVersion = await db.getFirstAsync<{ cipher_version: string }>(
        'PRAGMA cipher_version;'
      );
      if (!cipherVersion?.cipher_version) {
        throw new Error('SQLCipher is not enabled in this native build.');
      }

      await db.execAsync('PRAGMA journal_mode = WAL;');
      await db.execAsync('PRAGMA foreign_keys = ON;');

      await runMigrations(db);
      if (requestedGeneration !== generation) throw new Error('Database initialization was canceled.');
    } catch (error) {
      await db.closeAsync().catch(() => undefined);
      throw error;
    }

    dbInstance = db;
    return dbInstance;
  });
}

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    throw new Error('Database has not been initialized. Call initDatabase first.');
  }
  return dbInstance;
}

export async function withWriteTransaction(
  task: (txn: SQLite.SQLiteDatabase) => Promise<void>
): Promise<void> {
  const db = getDatabase();
  await db.withTransactionAsync(() => task(db));
}

export const withGoalTransaction = withWriteTransaction;

export async function closeDatabase(): Promise<void> {
  generation += 1;
  const db = dbInstance;
  dbInstance = null;
  await enqueueLifecycle(async () => {
    if (db) await db.closeAsync();
  });
}

export async function deleteDatabase(): Promise<void> {
  await closeDatabase();
  try {
    await SQLite.deleteDatabaseAsync('nuvora.db');
  } catch (error) {
    const failure = error as { code?: string; message?: string };
    const missing =
      failure?.code === 'ERR_DATABASE_NOT_FOUND' ||
      (failure?.code === 'E_SQLITE_DELETE_DATABASE' &&
        /Database .+ not found/.test(failure.message ?? ''));
    if (!missing) throw error;
  }
}
