import { setCurrentLanguage } from '@/i18n/language-state';
import {
  checkSpendingLimit,
  createBudget,
  getActiveBudget,
  getBudgetWithAllocations,
  getMonthlySnapshot,
  setCategorySpendingLimit,
} from '../budget-queries';

interface MockBudget {
  id: string;
  name: string;
  period_type: string;
  start_date: string;
  currency: string;
  total_budget: number | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface MockAllocation {
  id: string;
  budget_id: string;
  category_id: string;
  rule_type: string;
  amount: number | null;
  percentage: number | null;
  sort_order: number;
}

interface MockCategory {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  group_name: string | null;
}

interface MockTransaction {
  id: string;
  category_id: string | null;
  type: string;
  amount: number;
  currency?: string;
  status?: string;
  date: string;
  category_name?: string | null;
  category_icon?: string | null;
  category_color?: string | null;
  group_name?: string | null;
}

jest.mock('@/database/database', () => {
  const budgetsMap = new Map<string, MockBudget>();
  const allocationsMap = new Map<string, MockAllocation>();
  const categoriesMap = new Map<string, MockCategory>([
    [
      'cat_food',
      { id: 'cat_food', name: 'Food & Dining', icon: 'restaurant', color: '#FF7043', group_name: 'Daily' },
    ],
    [
      'cat_rent',
      { id: 'cat_rent', name: 'Rent', icon: 'home', color: '#5C6BC0', group_name: 'Housing' },
    ],
    [
      'cat_fun',
      { id: 'cat_fun', name: 'Entertainment', icon: 'movie', color: '#AB47BC', group_name: 'Lifestyle' },
    ],
  ]);
  const transactionsMap = new Map<string, MockTransaction>();

  const db = {
    execAsync: jest.fn().mockResolvedValue(undefined),
    getAllAsync: jest.fn().mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM budget_allocations')) {
        const budgetId = params?.[0];
        return Array.from(allocationsMap.values())
          .filter((a) => a.budget_id === budgetId)
          .map((a) => {
            const c = categoriesMap.get(a.category_id);
            return {
              ...a,
              category_name: c?.name || 'Unknown',
              category_icon: c?.icon || null,
              category_color: c?.color || null,
            };
          });
      }
      if (sql.includes('FROM transactions')) {
        return Array.from(transactionsMap.values());
      }
      if (sql.includes('FROM categories')) {
        const ids = new Set(params ?? []);
        return Array.from(categoriesMap.values()).filter((c) => ids.has(c.id));
      }
      if (sql.includes('FROM budgets')) {
        return Array.from(budgetsMap.values());
      }
      if (sql.includes('FROM app_settings')) {
        return [];
      }
      return [];
    }),
    getFirstAsync: jest.fn().mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM budgets')) {
        if (sql.includes('WHERE id = ?')) {
          return budgetsMap.get(String(params?.[0])) || null;
        }
        if (sql.includes('is_active = 1')) {
          const active = Array.from(budgetsMap.values()).find((b) => b.is_active === 1);
          return active || null;
        }
        return Array.from(budgetsMap.values())[0] || null;
      }
      if (sql.includes('FROM budget_allocations')) {
        const budgetId = params?.[0];
        const categoryId = params?.[1];
        return (
          Array.from(allocationsMap.values()).find(
            (a) => a.budget_id === budgetId && a.category_id === categoryId
          ) || null
        );
      }
      if (sql.includes('SUM(amount) as total_spent FROM transactions')) {
        const catId = params?.[0];
        let total = 0;
        for (const tx of transactionsMap.values()) {
          if (tx.category_id === catId && tx.type === 'expense') {
            total += tx.amount;
          }
        }
        return { total_spent: total };
      }
      return null;
    }),
    runAsync: jest.fn().mockImplementation(async (sql: string, params?: unknown[]) => {
      if (sql.includes('UPDATE budgets SET is_active = 0')) {
        for (const b of budgetsMap.values()) {
          b.is_active = 0;
        }
        return { changes: budgetsMap.size, lastInsertRowId: 0 };
      }
      if (sql.includes('INSERT INTO budgets')) {
        const [id, name, period_type, start_date, currency, total_budget, created_at, updated_at] =
          (params || []) as [
            string,
            string,
            string,
            string,
            string,
            number | null,
            string,
            string,
          ];
        budgetsMap.set(id, {
          id,
          name,
          period_type,
          start_date,
          currency,
          total_budget: total_budget ?? null,
          is_active: 1,
          created_at,
          updated_at,
        });
        return { changes: 1, lastInsertRowId: 1 };
      }
      if (sql.includes('UPDATE budgets SET total_budget = ?')) {
        const [total, , budgetId] = (params || []) as [number | null, string, string];
        const b = budgetsMap.get(budgetId);
        if (b) b.total_budget = total;
        return { changes: 1, lastInsertRowId: 0 };
      }
      if (sql.includes('INSERT INTO budget_allocations')) {
        const [id, budget_id, category_id, amount] = (params || []) as [
          string,
          string,
          string,
          number | null,
        ];
        allocationsMap.set(id, {
          id,
          budget_id,
          category_id,
          rule_type: 'limit',
          amount,
          percentage: null,
          sort_order: 0,
        });
        return { changes: 1, lastInsertRowId: 1 };
      }
      if (sql.includes('UPDATE budget_allocations SET amount = ?')) {
        const [amount, id] = (params || []) as [number | null, string];
        const a = allocationsMap.get(id);
        if (a) a.amount = amount;
        return { changes: 1, lastInsertRowId: 0 };
      }
      if (sql.includes('DELETE FROM budget_allocations')) {
        const budgetId = params?.[0];
        const categoryId = params?.[1];
        if (categoryId) {
          for (const [k, v] of allocationsMap.entries()) {
            if (v.budget_id === budgetId && v.category_id === categoryId) {
              allocationsMap.delete(k);
            }
          }
        } else {
          for (const [k, v] of allocationsMap.entries()) {
            if (v.budget_id === budgetId) allocationsMap.delete(k);
          }
        }
        return { changes: 1, lastInsertRowId: 0 };
      }
      return { changes: 0, lastInsertRowId: 0 };
    }),
    withTransactionAsync: jest.fn().mockImplementation(async (cb: () => Promise<void>) => {
      await cb();
    }),
    __clear: () => {
      budgetsMap.clear();
      allocationsMap.clear();
      transactionsMap.clear();
    },
    __seedTransaction: (tx: MockTransaction) => {
      transactionsMap.set(tx.id, tx);
    },
  };

  return {
    getDatabase: () => db,
    withWriteTransaction: (task: (transaction: typeof db) => Promise<void>) => db.withTransactionAsync(() => task(db)),
  };
});

describe('Budget Queries & Spending Limits', () => {
  beforeEach(() => {
    setCurrentLanguage('vi');
    const dbModule = jest.requireMock('@/database/database');
    dbModule.getDatabase().__clear();
    jest.clearAllMocks();
  });

  afterEach(() => {
    setCurrentLanguage('vi');
  });

  it('creates a budget and sets it active', async () => {
    const budget = await createBudget({
      name: 'Ngân sách Tháng 9/2026',
      period_type: 'monthly',
      start_date: '2026-09-01',
      currency: 'VND',
      total_budget: 15000000,
    });

    expect(budget.id).toBeDefined();
    expect(budget.name).toBe('Ngân sách Tháng 9/2026');
    expect(budget.total_budget).toBe(15000000);
    expect(budget.is_active).toBe(1);

    const active = await getActiveBudget();
    expect(active).not.toBeNull();
    expect(active?.id).toBe(budget.id);
  });

  it('sets and updates category spending limits', async () => {
    const budget = await createBudget({
      name: 'Test Limits',
      period_type: 'monthly',
      start_date: '2026-09-01',
      currency: 'VND',
    });

    await setCategorySpendingLimit(budget.id, 'cat_food', 2000000);
    await setCategorySpendingLimit(budget.id, 'cat_rent', 5000000);

    let full = await getBudgetWithAllocations(budget.id);
    expect(full?.allocations.length).toBe(2);

    const foodAlloc = full?.allocations.find((a) => a.category_id === 'cat_food');
    expect(foodAlloc?.amount).toBe(2000000);

    await setCategorySpendingLimit(budget.id, 'cat_food', 2500000);
    full = await getBudgetWithAllocations(budget.id);
    const updatedFood = full?.allocations.find((a) => a.category_id === 'cat_food');
    expect(updatedFood?.amount).toBe(2500000);

    await setCategorySpendingLimit(budget.id, 'cat_rent', null);
    full = await getBudgetWithAllocations(budget.id);
    expect(full?.allocations.length).toBe(1);
  });

  it('checks spending limit and detects overspending correctly', async () => {
    const dbModule = jest.requireMock('@/database/database');
    const mockDb = dbModule.getDatabase();

    const budget = await createBudget({
      name: 'Budget Test',
      period_type: 'monthly',
      start_date: '2026-09-01',
      currency: 'VND',
    });

    await setCategorySpendingLimit(budget.id, 'cat_food', 2000000);

    mockDb.__seedTransaction({
      id: 'tx1',
      category_id: 'cat_food',
      type: 'expense',
      amount: 1500000,
      date: '2026-09-05',
    });

    const check1 = await checkSpendingLimit('cat_food', 2026, 9, 300000);
    expect(check1.hasLimit).toBe(true);
    expect(check1.limit).toBe(2000000);
    expect(check1.spent).toBe(1500000);
    expect(check1.projectedTotal).toBe(1800000);
    expect(check1.isOverLimit).toBe(false);
    expect(check1.percentUsed).toBe(90);

    const check2 = await checkSpendingLimit('cat_food', 2026, 9, 800000);
    expect(check2.isOverLimit).toBe(true);
    expect(check2.projectedTotal).toBe(2300000);
    expect(check2.percentUsed).toBe(115);
  });

  it('batches missing category lookups in getMonthlySnapshot without N+1 queries and localizes labels', async () => {
    setCurrentLanguage('en');
    const dbModule = jest.requireMock('@/database/database');
    const mockDb = dbModule.getDatabase();

    const budget = await createBudget({
      name: 'Monthly Budget 9/2026',
      period_type: 'monthly',
      start_date: '2026-09-01',
      currency: 'VND',
    });

    await setCategorySpendingLimit(budget.id, 'cat_food', 2000000);
    await setCategorySpendingLimit(budget.id, 'cat_rent', 5000000);
    await setCategorySpendingLimit(budget.id, 'cat_fun', 1000000);

    mockDb.__seedTransaction({
      id: 'tx-food',
      category_id: 'cat_food',
      type: 'expense',
      amount: 1200000,
      currency: 'VND',
      status: 'confirmed',
      date: '2026-09-05',
      category_name: null,
      category_icon: null,
      category_color: null,
      group_name: null,
    });
    mockDb.__seedTransaction({
      id: 'tx-uncat',
      category_id: null,
      type: 'expense',
      amount: 300000,
      currency: 'VND',
      status: 'confirmed',
      date: '2026-09-06',
    });

    jest.clearAllMocks();

    const snapshot = await getMonthlySnapshot(2026, 9, 'VND');

    expect(snapshot.totalExpense).toBe(1500000);
    expect(snapshot.totalSpendingLimit).toBe(8000000);
    expect(snapshot.expenseCategories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          categoryId: 'cat_food',
          categoryName: 'Food & Dining',
          totalAmount: 1200000,
          spendingLimit: 2000000,
        }),
        expect.objectContaining({
          categoryId: 'cat_rent',
          categoryName: 'Rent',
          totalAmount: 0,
          spendingLimit: 5000000,
        }),
        expect.objectContaining({
          categoryId: 'cat_fun',
          categoryName: 'Entertainment',
          totalAmount: 0,
          spendingLimit: 1000000,
        }),
        expect.objectContaining({
          categoryId: 'uncategorized_expense',
          categoryName: 'Uncategorized',
          groupName: 'Other Expense',
          totalAmount: 300000,
        }),
      ])
    );

    const categoryBatchCalls = (mockDb.getAllAsync as jest.Mock).mock.calls.filter(
      ([sql]: [string]) => sql.includes('FROM categories') && sql.includes('IN (')
    );
    expect(categoryBatchCalls).toHaveLength(1);
    expect(categoryBatchCalls[0][1]).toEqual(
      expect.arrayContaining(['cat_food', 'cat_rent', 'cat_fun'])
    );

    const categorySingleCalls = (mockDb.getFirstAsync as jest.Mock).mock.calls.filter(
      ([sql]: [string]) => sql.includes('FROM categories')
    );
    expect(categorySingleCalls).toHaveLength(0);
  });
});
