import { AccountRow, TransactionRow } from '@/database/types';
import { buildBalanceComparisons } from '../balance-comparison';
import { getBalanceComparisons } from '../balance-comparison-query';

interface SQLiteTestDatabase {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: (string | number | null)[]): void;
    all(...params: (string | number | null)[]): unknown[];
  };
  close(): void;
}
const { DatabaseSync } = jest.requireActual<{
  DatabaseSync: new (path: string) => SQLiteTestDatabase;
}>('node:sqlite');
let sqlite: SQLiteTestDatabase;
const mockGetAllAsync = jest.fn(async (sql: string, params: (string | number | null)[] = []) => sqlite.prepare(sql).all(...params));

jest.mock('@/database/database', () => ({
  getDatabase: () => ({ getAllAsync: (sql: string, params?: (string | number | null)[]) => mockGetAllAsync(sql, params) }),
}));
jest.mock('@/shared/uuid', () => ({ generateUUID: () => 'unused' }));

const account = (overrides: Partial<AccountRow> = {}): AccountRow => ({
  id: 'cash', name: 'Cash', type: 'cash', currency: 'VND', balance: 130000,
  icon: null, color: null, sort_order: 1, is_archived: 0,
  created_at: '2025-01-01T00:00:00.000Z', updated_at: '', ...overrides,
});
const tx = (overrides: Partial<TransactionRow> = {}): TransactionRow => ({
  id: 'tx', type: 'income', amount: 50000, currency: 'VND', account_id: 'cash',
  to_account_id: null, fund_id: null, to_fund_id: null, category_id: null,
  recurring_rule_id: null, occurrence_id: null, note: null, date: '2026-09-08',
  status: 'confirmed', created_at: '', updated_at: '', ...overrides,
});

beforeEach(() => {
  sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE transactions (
    id TEXT, type TEXT, amount NUMERIC, currency TEXT, account_id TEXT,
    to_account_id TEXT, fund_id TEXT, to_fund_id TEXT, category_id TEXT,
    recurring_rule_id TEXT, occurrence_id TEXT, note TEXT, date TEXT,
    status TEXT, created_at TEXT, updated_at TEXT
  );`);
  mockGetAllAsync.mockClear();
});
afterEach(() => { sqlite.close(); });

function seed(transactions: TransactionRow[]) {
  const statement = sqlite.prepare('INSERT INTO transactions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);');
  transactions.forEach((row, index) => statement.run(
    String(index), row.type, row.amount, row.currency, row.account_id,
    row.to_account_id, row.fund_id ?? null, row.to_fund_id ?? null, row.category_id,
    row.recurring_rule_id, row.occurrence_id, row.note, row.date, row.status,
    row.created_at, row.updated_at,
  ));
}

test('aggregates imported history, future entries, transfers and fund effects across currencies', async () => {
  const accounts = [
    account({ created_at: '2026-09-05T12:00:00Z' }),
    account({ id: 'bank', balance: -5000 }),
    account({ id: 'usd', currency: 'USD', balance: 2400 }),
    account({ id: 'archived', balance: 99999999, is_archived: 1 }),
  ];
  const transactions = [
    tx({ date: '2024-12-31', amount: 10000 }),
    tx({ date: '2026-08-31T23:59:59', amount: 20000 }),
    tx({ type: 'expense', date: '2026-09-02', amount: 7000 }),
    tx({ date: '2026-10-01', amount: 45000 }),
    tx({ date: '2026-09-08T23:59:59.000Z', amount: 1000 }),
    tx({ type: 'transfer', to_account_id: 'bank', amount: 12000 }),
    tx({ type: 'transfer', to_account_id: 'cash', date: '2024-01-01', amount: 10000 }),
    tx({ type: 'fund_deposit', to_fund_id: 'fund', amount: 3000 }),
    tx({ type: 'fund_withdrawal', fund_id: 'fund', amount: 1500 }),
    tx({ type: 'fund_transfer', fund_id: 'fund', to_fund_id: 'other', amount: 500 }),
    tx({ type: 'income', fund_id: 'fund', amount: 70000 }),
    tx({ type: 'expense', fund_id: 'fund', amount: 80000 }),
    tx({ account_id: 'usd', currency: 'USD', amount: 400, date: '2026-01-01' }),
    tx({ account_id: 'archived', amount: 100000 }),
    tx({ status: 'planned', amount: 999999 }),
  ];
  seed(transactions);
  const asOf = new Date(2026, 8, 8);
  expect(await getBalanceComparisons(accounts, asOf)).toEqual(buildBalanceComparisons(accounts, transactions, asOf));
  expect(mockGetAllAsync).toHaveBeenCalledTimes(1);
  expect(mockGetAllAsync.mock.calls[0][0]).toContain('GROUP BY account_id');
});

test('compares January 2027 against the complete December 2026 closing balance', async () => {
  const accounts = [account({ created_at: '2027-01-01T00:00:00Z', balance: 160000 })];
  seed([
    tx({ date: '2026-12-31T23:59:59.999Z', amount: 100000 }),
    tx({ date: '2027-01-01', amount: 10000 }),
    tx({ date: '2027-01-01T23:59:59.999Z', amount: 20000 }),
    tx({ date: '2027-01-02', amount: 30000 }),
  ]);
  const [result] = await getBalanceComparisons(accounts, new Date(2027, 0, 1));
  expect(result.balance).toBe(130000);
  expect(result.month).toEqual({ date: '2026-12-31', previousBalance: 100000, amount: 30000, percent: 30 });
  expect(result.year).toEqual(result.month);
  expect(mockGetAllAsync).toHaveBeenCalledTimes(1);
});

test.each([new Date(2026, 0, 1), new Date(2024, 2, 1), new Date(2026, 11, 31)])(
  'matches the pure oracle for seeded mixed financial histories at %s', async (asOf) => {
    const accounts = [account(), account({ id: 'bank', balance: 0 }), account({ id: 'new', created_at: '2026-09-01T00:00:00Z' })];
    const types: TransactionRow['type'][] = ['income', 'expense', 'transfer', 'fund_deposit', 'fund_withdrawal', 'fund_transfer'];
    const transactions = Array.from({ length: 400 }, (_, i) => tx({
      type: types[i % types.length], amount: 11 + i * 137,
      account_id: accounts[i % accounts.length].id, to_account_id: i % 2 ? 'bank' : 'cash',
      fund_id: i % 7 === 0 ? 'fund' : null, status: i % 11 === 0 ? 'planned' : 'confirmed',
      date: `${2023 + i % 5}-${String(1 + (i * 7) % 12).padStart(2, '0')}-${String(1 + (i * 3) % 28).padStart(2, '0')}T12:00:00`,
    }));
    seed(transactions);
    expect(await getBalanceComparisons(accounts, asOf)).toEqual(buildBalanceComparisons(accounts, transactions, asOf));
    expect(mockGetAllAsync).toHaveBeenCalledTimes(1);
  }
);

test('matches calendar validity including leap days and JavaScript years below 100', async () => {
  const accounts = [account({ created_at: 'invalid' })];
  const transactions = [
    tx({ date: '2026-02-30' }), tx({ date: '2024-02-29' }), tx({ date: '2025-02-29' }),
    tx({ date: '0000-02-29' }), tx({ date: '0004-02-29' }),
    tx({ date: '2026-13-01' }), tx({ date: '2026-00-01' }), tx({ date: '2026-01-00' }),
    tx({ date: '2026-09-01Tany legacy time suffix' }),
    tx({ amount: 1.5 }), tx({ amount: -20 }), tx({ amount: 0 }),
  ];
  seed(transactions);
  const asOf = new Date(2026, 8, 8);
  expect(await getBalanceComparisons(accounts, asOf)).toEqual(buildBalanceComparisons(accounts, transactions, asOf));
  expect(mockGetAllAsync).toHaveBeenCalledTimes(1);
});

test('preserves unusual legacy date parsing through the oracle fallback', async () => {
  const accounts = [account()];
  const transactions = [tx({ date: '2026-09-08.5' }), tx({ date: '2026-09-08-extraT12' }), tx({ date: 'invalid' }), tx({ date: '2026-09-08\0suffix' })];
  seed(transactions);
  const asOf = new Date(2026, 8, 8);
  // Fallback reads are ordered the same way as the existing transaction repository.
  const ordered = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  expect(await getBalanceComparisons(accounts, asOf)).toEqual(buildBalanceComparisons(accounts, ordered, asOf));
  expect(mockGetAllAsync).toHaveBeenCalledTimes(2);
});

test('uses the ordered oracle for extreme amounts where regrouping could change rounding', async () => {
  const accounts = [account({ balance: Number.MAX_SAFE_INTEGER - 10 })];
  const transactions = [tx({ amount: Number.MAX_SAFE_INTEGER, date: '2026-09-07' }), tx({ type: 'expense', amount: Number.MAX_SAFE_INTEGER, date: '2026-09-08' })];
  seed(transactions);
  const asOf = new Date(2026, 8, 8);
  expect(await getBalanceComparisons(accounts, asOf)).toEqual(buildBalanceComparisons(accounts, [...transactions].reverse(), asOf));
  expect(mockGetAllAsync).toHaveBeenCalledTimes(2);
});

test('preserves the oracle result if the SQLite integer aggregate overflows', async () => {
  const accounts = [account()];
  const transactions = Array.from({ length: 1100 }, () => tx({ amount: Number.MAX_SAFE_INTEGER }));
  seed(transactions);
  const asOf = new Date(2026, 8, 8);
  expect(await getBalanceComparisons(accounts, asOf)).toEqual(buildBalanceComparisons(accounts, transactions, asOf));
  expect(mockGetAllAsync).toHaveBeenCalledTimes(2);
});

test('does not query when every account is archived or has an invalid balance', async () => {
  expect(await getBalanceComparisons([account({ is_archived: 1 }), account({ balance: 1.5 })])).toEqual([]);
  expect(mockGetAllAsync).not.toHaveBeenCalled();
});
