import { closeDatabase, getDatabase } from '@/database/database.web';
import {
  getMonthlySnapshot,
  GOAL_COMPLETION_CATEGORY_ID,
  UNCATEGORIZED_EXPENSE_ID,
  UNCATEGORIZED_INCOME_ID,
} from '@/features/budgets/budget-queries';
import { getCalendarMonthData } from '../calendar-data';
import { getCategoryTransactions, groupTransactionsByCategory } from '../category-transactions';

jest.mock('@/database/database', () => jest.requireActual('@/database/database.web'));
jest.mock('@/shared/uuid', () => ({ generateUUID: () => 'budget' }));

async function addTransaction(
  id: string,
  type: string,
  amount: number,
  categoryId: string | null,
  date: string,
  currency = 'VND'
) {
  await getDatabase().runAsync(
    `INSERT INTO transactions (id, type, amount, currency, category_id, date, status) VALUES (?, ?, ?, ?, ?, ?, 'confirmed');`,
    [id, type, amount, currency, categoryId, date]
  );
}

beforeEach(async () => {
  await closeDatabase();
  const db = getDatabase();
  await db.runAsync(`INSERT INTO category_groups (id, name, type) VALUES (?, ?, ?);`, ['g', 'Daily', 'expense']);
  await db.runAsync(`INSERT INTO categories (id, group_id, name, icon, color) VALUES (?, ?, ?, ?, ?);`, ['food', 'g', 'Food', 'restaurant', '#FF7043']);
  await addTransaction('a', 'expense', 100, 'food', '2026-12-01T08:00:00');
  await addTransaction('b', 'expense', 250, 'food', '2026-12-31T23:10:00');
  await addTransaction('c', 'expense', 40, null, '2026-12-10T08:00:00');
  await addTransaction('d', 'income', 900, null, '2026-12-05T08:00:00');
  await addTransaction('goal-completion:x', 'expense', 500, null, '2026-12-06T08:00:00');
  await addTransaction('other-month', 'expense', 999, 'food', '2026-11-30T23:59:00');
  await addTransaction('other-currency', 'expense', 999, 'food', '2026-12-02T08:00:00', 'USD');
  await addTransaction('fund', 'fund_deposit', 999, null, '2026-12-02T08:00:00');
});

it('lists only the transactions of the chosen category and month, newest first', async () => {
  const group = await getCategoryTransactions(2026, 12, 'VND', 'expense', 'food');
  expect(group?.transactions.map((transaction) => transaction.id)).toEqual(['b', 'a']);
  expect(group?.totalAmount).toBe(350);
});

it('separates uncategorized income, uncategorized expense and completed goals', async () => {
  const ids = async (type: 'income' | 'expense', categoryId: string) =>
    (await getCategoryTransactions(2026, 12, 'VND', type, categoryId))?.transactions.map((item) => item.id);
  expect(await ids('expense', UNCATEGORIZED_EXPENSE_ID)).toEqual(['c']);
  expect(await ids('income', UNCATEGORIZED_INCOME_ID)).toEqual(['d']);
  expect(await ids('expense', GOAL_COMPLETION_CATEGORY_ID)).toEqual(['goal-completion:x']);
});

it('returns null when the category has nothing that month', async () => {
  expect(await getCategoryTransactions(2026, 10, 'VND', 'expense', 'food')).toBeNull();
});

it('matches the totals and counts of the monthly snapshot', async () => {
  const groups = groupTransactionsByCategory(await getCalendarMonthData(2026, 12, 'VND'));
  const snapshot = await getMonthlySnapshot(2026, 12, 'VND');
  const summarize = (type: string) =>
    groups.filter((group) => group.type === type).map((group) => [group.categoryId, group.totalAmount, group.transactions.length]);
  expect(summarize('expense')).toEqual(snapshot.expenseCategories.map((c) => [c.categoryId, c.totalAmount, c.transactionCount]));
  expect(summarize('income')).toEqual(snapshot.incomeCategories.map((c) => [c.categoryId, c.totalAmount, c.transactionCount]));
});
