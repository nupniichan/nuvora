import { closeDatabase, getDatabase } from '@/database/database.web';
import { createBudget, getActiveBudget, getOrCreateActiveBudget, setCategorySpendingLimit } from '../budget-queries';

jest.mock('@/database/database', () => jest.requireActual('@/database/database.web'));
jest.mock('@/shared/uuid', () => {
  let id = 0;
  return { generateUUID: () => `budget-write-${++id}` };
});

const budgetData = { name: 'Budget', period_type: 'monthly' as const, start_date: '2026-09-01', currency: 'VND' };

beforeEach(async () => { await closeDatabase(); });
afterEach(() => { jest.restoreAllMocks(); });

test('concurrent initialization creates one active budget', async () => {
  const [first, second] = await Promise.all([
    getOrCreateActiveBudget(2026, 9, 'VND'), getOrCreateActiveBudget(2026, 9, 'VND'),
  ]);
  expect(first.id).toBe(second.id);
  expect(await getDatabase().getAllAsync('SELECT * FROM budgets;')).toHaveLength(1);
});

test('concurrent replacements leave exactly one active budget', async () => {
  const [, second] = await Promise.all([createBudget(budgetData), createBudget({ ...budgetData, name: 'Second' })]);
  expect(await getDatabase().getAllAsync('SELECT * FROM budgets WHERE is_active = 1;'))
    .toEqual([second]);
});

test('failed replacement preserves the previous active budget', async () => {
  const first = await createBudget(budgetData);
  const db = getDatabase();
  const original = db.withExclusiveTransactionAsync.bind(db);
  jest.spyOn(db, 'withExclusiveTransactionAsync').mockImplementationOnce((callback) => original(async (txn) => {
    const run = txn.runAsync.bind(txn);
    jest.spyOn(txn, 'runAsync').mockImplementation(async (sql, params) => {
      if (sql.includes('INSERT INTO budgets')) throw new Error('disk full');
      return run(sql, params);
    });
    await callback(txn);
  }));
  await expect(createBudget({ ...budgetData, name: 'Replacement' })).rejects.toThrow('disk full');
  expect(await getActiveBudget()).toEqual(first);
  expect(await db.getAllAsync('SELECT * FROM budgets;')).toHaveLength(1);
});

test('concurrent category limit updates retain one allocation', async () => {
  const budget = await createBudget(budgetData);
  await Promise.all([
    setCategorySpendingLimit(budget.id, 'food', 200),
    setCategorySpendingLimit(budget.id, 'food', 500),
  ]);
  const rows = await getDatabase().getAllAsync('SELECT * FROM budget_allocations;');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ category_id: 'food', amount: 500 });
});

test.each([0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
  'rejects invalid budget and allocation money (%s) without mutating existing data', async (amount) => {
    const budget = await createBudget(budgetData);
    await expect(createBudget({ ...budgetData, total_budget: amount })).rejects.toThrow('INVALID_AMOUNT');
    await expect(setCategorySpendingLimit(budget.id, 'food', amount)).rejects.toThrow('INVALID_AMOUNT');
    expect(await getActiveBudget()).toEqual(budget);
    expect(await getDatabase().getAllAsync('SELECT * FROM budget_allocations;')).toHaveLength(0);
  }
);
