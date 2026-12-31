export const MIGRATION_004_INDEXES_AND_SOFT_ARCHIVE = {
  version: 4,
  name: '004_indexes_and_soft_archive',
  up: [
    `ALTER TABLE category_groups ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_date_status_currency ON transactions(date, status, currency);`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_type_category_date ON transactions(type, category_id, date);`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_occurrence ON transactions(occurrence_id);`,
    `CREATE INDEX IF NOT EXISTS idx_budget_allocations_budget_category ON budget_allocations(budget_id, category_id);`,
    `CREATE INDEX IF NOT EXISTS idx_budgets_active_created ON budgets(is_active, created_at);`,
    `CREATE INDEX IF NOT EXISTS idx_category_groups_archived ON category_groups(is_archived);`,
  ],
};
