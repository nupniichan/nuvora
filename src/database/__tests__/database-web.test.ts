import { closeDatabase, getDatabase } from '../database.web';

describe('web database category updates', () => {
  beforeEach(async () => {
    await closeDatabase();
  });

  it('archives one category using a literal assignment', async () => {
    const db = getDatabase();
    await db.runAsync(
      `INSERT INTO category_groups (id, name, type, sort_order)
       VALUES (?, ?, ?, ?);`,
      ['group-expense', 'Chi tiêu', 'expense', 1]
    );
    await db.runAsync(
      `INSERT INTO categories (id, group_id, name, sort_order, is_archived)
       VALUES (?, ?, ?, ?, 0);`,
      ['category-food', 'group-expense', 'Ăn uống', 1]
    );

    await db.runAsync('UPDATE categories SET is_archived = 1 WHERE id = ?;', [
      'category-food',
    ]);

    const activeCategories = await db.getAllAsync(
      `SELECT c.*, cg.name as group_name, cg.type as group_type
       FROM categories c
       JOIN category_groups cg ON cg.id = c.group_id
       WHERE c.is_archived = 0;`
    );
    expect(activeCategories).toHaveLength(0);
  });

  it('archives every category in a soft-archived group while preserving historical records', async () => {
    const db = getDatabase();
    await db.runAsync(
      `INSERT INTO category_groups (id, name, type, sort_order)
       VALUES (?, ?, ?, ?);`,
      ['group-expense', 'Chi tiêu', 'expense', 1]
    );
    await db.runAsync(
      `INSERT INTO categories (id, group_id, name, sort_order, is_archived)
       VALUES (?, ?, ?, ?, 0);`,
      ['category-food', 'group-expense', 'Ăn uống', 1]
    );
    await db.runAsync(
      `INSERT INTO categories (id, group_id, name, sort_order, is_archived)
       VALUES (?, ?, ?, ?, 0);`,
      ['category-home', 'group-expense', 'Nhà cửa', 2]
    );

    await db.withTransactionAsync(async () => {
      await db.runAsync('UPDATE categories SET is_archived = 1 WHERE group_id = ?;', [
        'group-expense',
      ]);
      await db.runAsync('UPDATE category_groups SET is_archived = 1 WHERE id = ?;', [
        'group-expense',
      ]);
    });

    const activeGroups = await db.getAllAsync(
      `SELECT * FROM category_groups WHERE is_archived = 0;`
    );
    expect(activeGroups).toHaveLength(0);

    const activeCategories = await db.getAllAsync(
      `SELECT c.*, cg.name as group_name, cg.type as group_type
       FROM categories c
       JOIN category_groups cg ON cg.id = c.group_id
       WHERE c.is_archived = 0 AND cg.is_archived = 0;`
    );
    expect(activeCategories).toHaveLength(0);

    const archivedCategories = await db.getAllAsync(
      `SELECT c.*, cg.name as group_name
       FROM categories c
       LEFT JOIN category_groups cg ON cg.id = c.group_id
       WHERE c.id IN (?, ?);`,
      ['category-food', 'category-home']
    );
    expect(archivedCategories).toHaveLength(2);
  });

  it('filters joined categories by their group type only once', async () => {
    const db = getDatabase();
    await db.runAsync(
      `INSERT INTO category_groups (id, name, type, sort_order)
       VALUES (?, ?, ?, ?);`,
      ['group-expense', 'Chi tiêu', 'expense', 1]
    );
    await db.runAsync(
      `INSERT INTO category_groups (id, name, type, sort_order)
       VALUES (?, ?, ?, ?);`,
      ['group-income', 'Thu nhập', 'income', 2]
    );
    await db.runAsync(
      `INSERT INTO categories (id, group_id, name, sort_order, is_archived)
       VALUES (?, ?, ?, ?, 0);`,
      ['category-food', 'group-expense', 'Ăn uống', 1]
    );
    await db.runAsync(
      `INSERT INTO categories (id, group_id, name, sort_order, is_archived)
       VALUES (?, ?, ?, ?, 0);`,
      ['category-salary', 'group-income', 'Lương', 1]
    );

    const incomeCategories = await db.getAllAsync(
      `SELECT c.*, cg.name as group_name, cg.type as group_type
       FROM categories c
       JOIN category_groups cg ON cg.id = c.group_id
       WHERE c.is_archived = 0 AND cg.type = ?;`,
      ['income']
    );

    expect(incomeCategories).toHaveLength(1);
    expect(incomeCategories[0]).toMatchObject({
      id: 'category-salary',
      group_type: 'income',
    });
  });

  it('supports IN clauses, LEFT JOIN category_groups, strict date >, and parameterized LIMIT ?', async () => {
    const db = getDatabase();
    await db.runAsync(
      `INSERT INTO category_groups (id, name, type, sort_order) VALUES (?, ?, ?, ?);`,
      ['g1', 'Daily', 'expense', 1]
    );
    await db.runAsync(
      `INSERT INTO categories (id, group_id, name, sort_order, is_archived) VALUES (?, ?, ?, ?, 0);`,
      ['cat-1', 'g1', 'Food', 1]
    );
    await db.runAsync(
      `INSERT INTO categories (id, group_id, name, sort_order, is_archived) VALUES (?, ?, ?, ?, 0);`,
      ['cat-orphan', 'missing-group', 'Orphan', 2]
    );

    const matchedCats = await db.getAllAsync(
      `SELECT c.id, c.name, cg.name as group_name
       FROM categories c
       LEFT JOIN category_groups cg ON cg.id = c.group_id
       WHERE c.id IN (?, ?);`,
      ['cat-1', 'cat-orphan']
    );
    expect(matchedCats).toHaveLength(2);
    expect(matchedCats.find((c) => c.id === 'cat-1')?.group_name).toBe('Daily');
    expect(matchedCats.find((c) => c.id === 'cat-orphan')?.group_name).toBeNull();

    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, currency, date, status, created_at) VALUES (?, ?, ?, ?, ?, 'confirmed', ?);`,
      ['tx-past', 'income', 100, 'VND', '2026-09-07T12:00:00', '2026-09-07T12:00:00Z']
    );
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, currency, date, status, created_at) VALUES (?, ?, ?, ?, ?, 'confirmed', ?);`,
      ['tx-today', 'income', 200, 'VND', '2026-09-08T12:00:00', '2026-09-08T12:00:00Z']
    );
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, currency, date, status, created_at) VALUES (?, ?, ?, ?, ?, 'confirmed', ?);`,
      ['tx-future-1', 'income', 300, 'VND', '2026-09-09T12:00:00', '2026-09-09T12:00:00Z']
    );
    await db.runAsync(
      `INSERT INTO transactions (id, type, amount, currency, date, status, created_at) VALUES (?, ?, ?, ?, ?, 'confirmed', ?);`,
      ['tx-future-2', 'income', 400, 'VND', '2026-09-10T12:00:00', '2026-09-10T12:00:00Z']
    );

    const futureOnly = await db.getAllAsync(
      `SELECT * FROM transactions WHERE status = 'confirmed' AND date > ? ORDER BY date DESC, created_at DESC LIMIT ?;`,
      ['2026-09-08T23:59:59', 1]
    );
    expect(futureOnly).toHaveLength(1);
    expect(futureOnly[0].id).toBe('tx-future-2');
  });
});
