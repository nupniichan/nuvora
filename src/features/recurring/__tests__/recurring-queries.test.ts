import { closeDatabase, getDatabase } from '@/database/database.web';
import { getDefaultAccount, getAccountById } from '@/features/accounts/account-queries';
import { getTransactions } from '@/features/transactions/transaction-queries';
import {
  confirmOccurrence,
  createRecurringRule,
  deleteRecurringRule,
  getAllRecurringRules,
  getPendingOccurrences,
  processRecurringCatchUp,
  setRecurringRuleActive,
} from '../recurring-queries';

jest.mock('@/database/database', () => jest.requireActual('@/database/database.web'));
jest.mock('@/shared/uuid', () => {
  let nextId = 0;
  return { generateUUID: () => String(++nextId) };
});

beforeEach(async () => { await closeDatabase(); });

it.each([0, -1, 0.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])('rejects invalid recurring money (%s)', async (amount) => {
  const account = await getDefaultAccount();
  await expect(createRecurringRule({
    name: 'Invalid', type: 'income', amount, currency: account.currency,
    accountId: account.id, frequency: 'daily', startDate: '2026-09-08',
  })).rejects.toThrow('INVALID_AMOUNT');
  expect(await getAllRecurringRules()).toHaveLength(0);
});

it('ignores legacy transfer rules while continuing normal recurring entries', async () => {
  const account = await getDefaultAccount();
  const db = getDatabase();
  for (const behavior of ['confirm', 'auto_post']) {
    await db.runAsync('INSERT INTO recurring_rules (id, type, account_id, amount, currency, frequency, start_date, behavior, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1);',
      [behavior, 'transfer', account.id, 10000, 'VND', 'daily', '2026-09-08', behavior]);
  }
  await db.runAsync('INSERT INTO automation_occurrences (id, recurring_rule_id, status, scheduled_date) VALUES (?, ?, ?, ?);', ['legacy-pending', 'confirm', 'pending', '2026-09-08']);
  await confirmOccurrence('legacy-pending');
  expect(await getTransactions()).toHaveLength(0);
  await createRecurringRule({ name: 'Salary', type: 'income', amount: 50000, currency: account.currency, accountId: account.id, frequency: 'daily', startDate: '2026-09-08', behavior: 'auto_post' });
  expect(await processRecurringCatchUp('2026-09-08')).toEqual({ processed: 1, created: 0 });
  expect(await getTransactions()).toHaveLength(1);
  expect((await getAccountById(account.id))?.balance).toBe(50000);
});

it('rejects new recurring transfers', async () => {
  const account = await getDefaultAccount();
  await expect(createRecurringRule({

    type: 'transfer', name: 'Removed', amount: 10000, currency: 'VND', accountId: account.id, frequency: 'daily', startDate: '2026-09-08',
  })).rejects.toThrow('Transfers are no longer supported');
});

describe('managing recurring rules', () => {
  async function createDailyRule(behavior: 'confirm' | 'auto_post') {
    const account = await getDefaultAccount();
    return createRecurringRule({ name: 'Rent', type: 'income', amount: 1000, currency: account.currency, accountId: account.id, frequency: 'daily', startDate: '2026-09-08', behavior });
  }

  it('stops recording while paused and does not back-fill the gap when resumed', async () => {
    const rule = await createDailyRule('auto_post');
    await processRecurringCatchUp('2026-09-08');
    await setRecurringRuleActive(rule.id, false);
    expect(await processRecurringCatchUp('2026-09-12')).toEqual({ processed: 0, created: 0 });

    await setRecurringRuleActive(rule.id, true, '2026-09-15');
    expect(await processRecurringCatchUp('2026-09-15')).toEqual({ processed: 1, created: 0 });
    expect((await getTransactions()).map((item) => item.date.slice(0, 10)).sort()).toEqual(['2026-09-08', '2026-09-15']);
  });

  it('does not record the same day twice when paused and resumed on that day', async () => {
    const rule = await createDailyRule('auto_post');
    await processRecurringCatchUp('2026-09-08');
    await setRecurringRuleActive(rule.id, false);
    await setRecurringRuleActive(rule.id, true, '2026-09-08');
    await processRecurringCatchUp('2026-09-08');
    expect(await getTransactions()).toHaveLength(1);
  });

  it('deletes only the chosen rule and its pending entries, keeping recorded transactions', async () => {
    const recorded = await createDailyRule('auto_post');
    const pending = await createDailyRule('confirm');
    const kept = await createDailyRule('confirm');
    await processRecurringCatchUp('2026-09-08');
    const account = await getDefaultAccount();

    await deleteRecurringRule(recorded.id);
    await deleteRecurringRule(pending.id);

    expect((await getAllRecurringRules()).map((rule) => rule.id)).toEqual([kept.id]);
    expect((await getPendingOccurrences()).map((item) => item.recurring_rule_id)).toEqual([kept.id]);
    const [transaction] = await getTransactions();
    expect(transaction).toMatchObject({ amount: 1000, recurring_rule_id: null, occurrence_id: null });
    expect((await getAccountById(account.id))?.balance).toBe(1000);
  });
});
