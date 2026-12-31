import * as SQLite from 'expo-sqlite';

import { logger } from '@/shared/logger';
import { MIGRATION_001_INITIAL } from './001_initial';
import { MIGRATION_002_GOALS_AND_LIMITS } from './002_goals_and_limits';
import { MIGRATION_003_FUNDS } from './003_funds';
import { MIGRATION_004_INDEXES_AND_SOFT_ARCHIVE } from './004_indexes_and_soft_archive';

export interface Migration {
  version: number;
  name: string;
  up: string[];
}

export const ALL_MIGRATIONS: Migration[] = [
  MIGRATION_001_INITIAL,
  MIGRATION_002_GOALS_AND_LIMITS,
  MIGRATION_003_FUNDS,
  MIGRATION_004_INDEXES_AND_SOFT_ARCHIVE,
];

export async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC;'
  );
  const appliedVersions = new Set(appliedRows.map((r) => r.version));

  for (const migration of ALL_MIGRATIONS) {
    if (!appliedVersions.has(migration.version)) {
      logger.info(`Applying migration ${migration.version}: ${migration.name}`);

      await db.withTransactionAsync(async () => {
        for (const sql of migration.up) {
          await db.execAsync(sql);
        }
        await db.runAsync(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
          [migration.version, migration.name, new Date().toISOString()]
        );
      });
    }
  }
}
