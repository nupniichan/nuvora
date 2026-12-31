import { getDatabase, withWriteTransaction } from '@/database/database';
import { enqueueDbWrite } from '@/database/write-queue';
import {
  BudgetAllocationRow,
  BudgetPeriodType,
  BudgetRow,
  TransactionStatus,
  TransactionType,
} from '@/database/types';
import { getCurrentLanguage } from '@/i18n/language-state';
import { generateUUID } from '@/shared/uuid';
import { getMonthlyLimit } from './monthly-limits';

export const GOAL_COMPLETION_CATEGORY_ID = 'goal_completion';
export const UNCATEGORIZED_INCOME_ID = 'uncategorized_income';
export const UNCATEGORIZED_EXPENSE_ID = 'uncategorized_expense';

const CATEGORY_BATCH_SIZE = 500;

interface MonthlyTxRow {
  id: string;
  type: TransactionType;
  amount: number;
  category_id: string | null;
  currency: string;
  status: TransactionStatus;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  group_name: string | null;
}

interface CategoryLookupRow {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  group_name: string | null;
}

export interface CategoryIncomeSummary {
  categoryId: string;
  categoryName: string;
  categoryIcon: string | null;
  categoryColor: string | null;
  groupName: string;
  totalAmount: number;
  transactionCount: number;
}

export interface CategoryExpenseSummary {
  categoryId: string;
  categoryName: string;
  categoryIcon: string | null;
  categoryColor: string | null;
  groupName: string;
  totalAmount: number;
  transactionCount: number;
  spendingLimit: number | null;
  remainingAmount: number | null;
  percentUsed: number | null;
  isOverLimit: boolean;
}

export interface MonthlySnapshot {
  year: number;
  month: number;
  periodStart: string;
  periodEnd: string;
  currency: string;
  budget: BudgetRow | null;
  monthlyLimit: number | null;

  totalIncome: number;
  totalExpense: number;
  netBalance: number;

  incomeCategories: CategoryIncomeSummary[];
  expenseCategories: CategoryExpenseSummary[];

  uncategorizedIncome: number;
  uncategorizedExpense: number;

  totalSpendingLimit: number;
  overLimitCount: number;
}

export interface BudgetWithAllocations extends BudgetRow {
  allocations: (BudgetAllocationRow & {
    category_name: string;
    category_icon: string | null;
    category_color: string | null;
  })[];
}

export async function getActiveBudget(): Promise<BudgetRow | null> {
  const db = getDatabase();
  const row = await db.getFirstAsync<BudgetRow>(
    `SELECT * FROM budgets WHERE is_active = 1 ORDER BY created_at DESC LIMIT 1;`
  );
  return row ?? null;
}

export async function getOrCreateActiveBudget(
  year: number,
  month: number,
  currency: string = 'VND'
): Promise<BudgetRow> {
  const monthStr = String(month).padStart(2, '0');
  const startDate = `${year}-${monthStr}-01`;
  const name =
    getCurrentLanguage() === 'en'
      ? `Monthly Budget ${month}/${year}`
      : `Ngân sách Tháng ${month}/${year}`;

  return enqueueDbWrite(async () => {
    let budget: BudgetRow | null = null;
    await withWriteTransaction(async (db) => {
      budget = await db.getFirstAsync<BudgetRow>(
        'SELECT * FROM budgets WHERE is_active = 1 ORDER BY created_at DESC LIMIT 1;'
      );
      if (!budget) budget = await createBudgetInTransaction(db, {
        name, period_type: 'monthly', start_date: startDate, currency,
      });
    });
    if (!budget) throw new Error('BUDGET_NOT_FOUND');
    return budget;
  });
}

interface CreateBudgetData {
  name: string;
  period_type: BudgetPeriodType;
  start_date: string;
  currency: string;
  total_budget?: number | null;
}

export function createBudget(data: CreateBudgetData): Promise<BudgetRow> {
  return enqueueDbWrite(async () => {
    let budget: BudgetRow | null = null;
    await withWriteTransaction(async (db) => {
      budget = await createBudgetInTransaction(db, data);
    });
    if (!budget) throw new Error('BUDGET_NOT_FOUND');
    return budget;
  });
}

async function createBudgetInTransaction(
  db: ReturnType<typeof getDatabase>, data: CreateBudgetData
): Promise<BudgetRow> {
  if (data.total_budget != null &&
    (!Number.isSafeInteger(data.total_budget) || data.total_budget < 0)) {
    throw new Error('INVALID_AMOUNT');
  }
  const now = new Date().toISOString();
  const id = generateUUID();

  await db.runAsync(`UPDATE budgets SET is_active = 0;`);

  await db.runAsync(
    `INSERT INTO budgets (id, name, period_type, start_date, currency, total_budget, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?);`,
    [
      id,
      data.name,
      data.period_type,
      data.start_date,
      data.currency,
      data.total_budget ?? null,
      now,
      now,
    ]
  );

  const created = await db.getFirstAsync<BudgetRow>(`SELECT * FROM budgets WHERE id = ?;`, [id]);
  if (!created) throw new Error('BUDGET_NOT_FOUND');
  return created;
}

export async function setCategorySpendingLimit(
  budgetId: string,
  categoryId: string,
  limitAmount: number | null
): Promise<void> {
  if (limitAmount !== null && !Number.isSafeInteger(limitAmount)) {
    throw new Error('INVALID_AMOUNT');
  }
  return enqueueDbWrite(async () => {
    await withWriteTransaction(async (db) => {

      if (limitAmount === null || limitAmount <= 0) {
        await db.runAsync(
          `DELETE FROM budget_allocations WHERE budget_id = ? AND category_id = ?;`,
          [budgetId, categoryId]
        );
        return;
      }

      const existing = await db.getFirstAsync<BudgetAllocationRow>(
        `SELECT * FROM budget_allocations WHERE budget_id = ? AND category_id = ?;`,
        [budgetId, categoryId]
      );

      if (existing) {
        await db.runAsync(
          `UPDATE budget_allocations SET amount = ?, rule_type = 'limit' WHERE id = ?;`,
          [limitAmount, existing.id]
        );
      } else {
        const id = generateUUID();
        await db.runAsync(
          `INSERT INTO budget_allocations (id, budget_id, category_id, rule_type, amount, percentage, sort_order)
           VALUES (?, ?, ?, 'limit', ?, NULL, 0);`,
          [id, budgetId, categoryId, limitAmount]
        );
      }
    });
  });
}

export async function getBudgetWithAllocations(
  budgetId: string
): Promise<BudgetWithAllocations | null> {
  const db = getDatabase();
  const budget = await db.getFirstAsync<BudgetRow>(`SELECT * FROM budgets WHERE id = ?;`, [
    budgetId,
  ]);
  if (!budget) return null;

  const allocations = await db.getAllAsync<
    BudgetAllocationRow & {
      category_name: string;
      category_icon: string | null;
      category_color: string | null;
    }
  >(
    `SELECT ba.*, c.name as category_name, c.icon as category_icon, c.color as category_color
     FROM budget_allocations ba
     JOIN categories c ON c.id = ba.category_id
     WHERE ba.budget_id = ?
     ORDER BY ba.sort_order ASC, c.name ASC;`,
    [budgetId]
  );

  return {
    ...budget,
    allocations,
  };
}

export async function getMonthlySnapshot(
  year: number,
  month: number,
  overrideCurrency?: string
): Promise<MonthlySnapshot> {
  const db = getDatabase();
  const isEn = getCurrentLanguage() === 'en';
  const labels = {
    otherIncome: isEn ? 'Other Income' : 'Khoản thu khác',
    incomeGroup: isEn ? 'Income' : 'Thu nhập',
    otherExpense: isEn ? 'Other Expense' : 'Khoản chi khác',
    expenseGroup: isEn ? 'Expense' : 'Chi tiêu',
    uncategorized: isEn ? 'Uncategorized' : 'Chưa phân loại',
  };

  const monthStr = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  const periodStart = `${year}-${monthStr}-01`;
  const periodEnd = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

  const budget = await getOrCreateActiveBudget(year, month, overrideCurrency || 'VND');
  const currency = overrideCurrency || budget.currency || 'VND';

  const [limits, txRows, monthlyLimitResult] = await Promise.all([
    db.getAllAsync<BudgetAllocationRow>(
      `SELECT * FROM budget_allocations WHERE budget_id = ?;`,
      [budget.id]
    ),
    db.getAllAsync<MonthlyTxRow>(
      `SELECT t.id, t.type, t.amount, t.category_id, t.currency, t.status,
              c.name as category_name, c.icon as category_icon, c.color as category_color,
              cg.name as group_name
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN category_groups cg ON cg.id = c.group_id
       WHERE t.date >= ? AND t.date <= ?;`,
      [periodStart, `${periodEnd}T23:59:59`]
    ),
    getMonthlyLimit(year, month, currency),
  ]);

  const limitMap = new Map<string, number>();
  for (const l of limits) {
    if (l.amount && l.amount > 0) {
      limitMap.set(l.category_id, l.amount);
    }
  }

  const relevantTxRows = txRows.filter(
    (row) => row.currency === currency && row.status === 'confirmed'
  );

  const missingCategoryIds = new Set<string>();
  const txExpenseCategoryIds = new Set<string>();

  for (const row of relevantTxRows) {
    if (row.category_id && !row.category_name) {
      missingCategoryIds.add(row.category_id);
    }
    if (
      row.type === 'expense' &&
      row.category_id &&
      !String(row.id).startsWith('goal-completion:')
    ) {
      txExpenseCategoryIds.add(row.category_id);
    }
  }

  for (const catId of limitMap.keys()) {
    if (!txExpenseCategoryIds.has(catId)) {
      missingCategoryIds.add(catId);
    }
  }

  const categoryLookup = new Map<string, CategoryLookupRow>();
  if (missingCategoryIds.size > 0) {
    const ids = Array.from(missingCategoryIds);
    for (let i = 0; i < ids.length; i += CATEGORY_BATCH_SIZE) {
      const batch = ids.slice(i, i + CATEGORY_BATCH_SIZE);
      const placeholders = batch.map(() => '?').join(', ');
      const fetchedCategories = await db.getAllAsync<CategoryLookupRow>(
        `SELECT c.id, c.name, c.icon, c.color, cg.name as group_name
         FROM categories c
         LEFT JOIN category_groups cg ON cg.id = c.group_id
         WHERE c.id IN (${placeholders});`,
        batch
      );
      for (const cat of fetchedCategories) {
        categoryLookup.set(cat.id, cat);
      }
    }
  }

  let totalIncome = 0;
  let totalExpense = 0;
  let uncategorizedIncome = 0;
  let uncategorizedExpense = 0;
  let uncategorizedIncomeCount = 0;
  let uncategorizedExpenseCount = 0;

  const incomeMap = new Map<string, CategoryIncomeSummary>();
  const expenseMap = new Map<
    string,
    {
      total: number;
      count: number;
      name: string;
      icon: string | null;
      color: string | null;
      group: string;
    }
  >();

  for (const row of relevantTxRows) {
    const amount = Number(row.amount) || 0;

    let catName = row.category_name;
    let catIcon = row.category_icon;
    let catColor = row.category_color;
    let grpName = row.group_name;

    if (row.category_id && !catName) {
      const lookedUp = categoryLookup.get(row.category_id);
      if (lookedUp) {
        catName = lookedUp.name;
        catIcon = lookedUp.icon;
        catColor = lookedUp.color;
        grpName = lookedUp.group_name;
      }
    }

    if (row.type === 'income') {
      totalIncome += amount;
      if (!row.category_id) {
        uncategorizedIncome += amount;
        uncategorizedIncomeCount += 1;
      } else {
        const cur = incomeMap.get(row.category_id) || {
          categoryId: row.category_id,
          categoryName: catName || labels.otherIncome,
          categoryIcon: catIcon || 'payments',
          categoryColor: catColor || '#4CAF7D',
          groupName: grpName || labels.incomeGroup,
          totalAmount: 0,
          transactionCount: 0,
        };
        cur.totalAmount += amount;
        cur.transactionCount += 1;
        incomeMap.set(row.category_id, cur);
      }
    } else if (row.type === 'expense') {
      totalExpense += amount;
      if (String(row.id).startsWith('goal-completion:')) {
        const cur = expenseMap.get(GOAL_COMPLETION_CATEGORY_ID) || {
          total: 0,
          count: 0,
          name: GOAL_COMPLETION_CATEGORY_ID,
          icon: 'flag',
          color: '#6464A8',
          group: GOAL_COMPLETION_CATEGORY_ID,
        };
        cur.total += amount;
        cur.count += 1;
        expenseMap.set(GOAL_COMPLETION_CATEGORY_ID, cur);
      } else if (!row.category_id) {
        uncategorizedExpense += amount;
        uncategorizedExpenseCount += 1;
      } else {
        const cur = expenseMap.get(row.category_id) || {
          total: 0,
          count: 0,
          name: catName || labels.otherExpense,
          icon: catIcon || 'category',
          color: catColor || '#EF5350',
          group: grpName || labels.expenseGroup,
        };
        cur.total += amount;
        cur.count += 1;
        expenseMap.set(row.category_id, cur);
      }
    }
  }

  for (const catId of limitMap.keys()) {
    if (!expenseMap.has(catId)) {
      const cat = categoryLookup.get(catId);
      if (cat) {
        expenseMap.set(catId, {
          total: 0,
          count: 0,
          name: cat.name,
          icon: cat.icon,
          color: cat.color,
          group: cat.group_name || labels.expenseGroup,
        });
      }
    }
  }

  const incomeCategories = Array.from(incomeMap.values()).sort(
    (a, b) => b.totalAmount - a.totalAmount
  );

  if (uncategorizedIncome > 0) {
    incomeCategories.push({
      categoryId: UNCATEGORIZED_INCOME_ID,
      categoryName: labels.uncategorized,
      categoryIcon: 'help-outline',
      categoryColor: '#78909C',
      groupName: labels.otherIncome,
      totalAmount: uncategorizedIncome,
      transactionCount: uncategorizedIncomeCount,
    });
  }

  let totalSpendingLimit = 0;
  let overLimitCount = 0;

  const expenseCategories: CategoryExpenseSummary[] = Array.from(expenseMap.entries()).map(
    ([catId, data]) => {
      const limit = limitMap.get(catId) ?? null;
      let percentUsed: number | null = null;
      let remainingAmount: number | null = null;
      let isOverLimit = false;

      if (limit !== null && limit > 0) {
        totalSpendingLimit += limit;
        percentUsed = Math.round((data.total / limit) * 100);
        remainingAmount = limit - data.total;
        isOverLimit = data.total > limit;
        if (isOverLimit) overLimitCount++;
      }

      return {
        categoryId: catId,
        categoryName: data.name,
        categoryIcon: data.icon,
        categoryColor: data.color,
        groupName: data.group,
        totalAmount: data.total,
        transactionCount: data.count,
        spendingLimit: limit,
        remainingAmount,
        percentUsed,
        isOverLimit,
      };
    }
  );

  if (uncategorizedExpense > 0) {
    expenseCategories.push({
      categoryId: UNCATEGORIZED_EXPENSE_ID,
      categoryName: labels.uncategorized,
      categoryIcon: 'help-outline',
      categoryColor: '#78909C',
      groupName: labels.otherExpense,
      totalAmount: uncategorizedExpense,
      transactionCount: uncategorizedExpenseCount,
      spendingLimit: null,
      remainingAmount: null,
      percentUsed: null,
      isOverLimit: false,
    });
  }

  expenseCategories.sort((a, b) => {
    if (a.isOverLimit && !b.isOverLimit) return -1;
    if (!a.isOverLimit && b.isOverLimit) return 1;
    return b.totalAmount - a.totalAmount;
  });

  return {
    year,
    month,
    periodStart,
    periodEnd,
    currency,
    budget,
    monthlyLimit: monthlyLimitResult.limit,
    totalIncome,
    totalExpense,
    netBalance: totalIncome - totalExpense,
    incomeCategories,
    expenseCategories,
    uncategorizedIncome,
    uncategorizedExpense,
    totalSpendingLimit,
    overLimitCount,
  };
}

export async function checkSpendingLimit(
  categoryId: string,
  year: number,
  month: number,
  proposedAmount: number = 0
): Promise<{
  hasLimit: boolean;
  limit: number;
  spent: number;
  projectedTotal: number;
  remaining: number;
  isOverLimit: boolean;
  percentUsed: number;
}> {
  const db = getDatabase();
  const active = await getActiveBudget();
  if (!active) {
    return {
      hasLimit: false,
      limit: 0,
      spent: 0,
      projectedTotal: proposedAmount,
      remaining: 0,
      isOverLimit: false,
      percentUsed: 0,
    };
  }

  const alloc = await db.getFirstAsync<BudgetAllocationRow>(
    `SELECT * FROM budget_allocations WHERE budget_id = ? AND category_id = ?;`,
    [active.id, categoryId]
  );

  if (!alloc || !alloc.amount || alloc.amount <= 0) {
    return {
      hasLimit: false,
      limit: 0,
      spent: 0,
      projectedTotal: proposedAmount,
      remaining: 0,
      isOverLimit: false,
      percentUsed: 0,
    };
  }

  const limit = alloc.amount;
  const monthStr = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  const start = `${year}-${monthStr}-01`;
  const end = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

  const res = await db.getFirstAsync<{ total_spent: number }>(
    `SELECT SUM(amount) as total_spent FROM transactions
     WHERE type = 'expense' AND category_id = ? AND date >= ? AND date <= ?;`,
    [categoryId, start, `${end}T23:59:59`]
  );

  const spent = Number(res?.total_spent) || 0;
  const projectedTotal = spent + proposedAmount;
  const remaining = limit - spent;
  const isOverLimit = projectedTotal > limit;
  const percentUsed = Math.round((projectedTotal / limit) * 100);

  return {
    hasLimit: true,
    limit,
    spent,
    projectedTotal,
    remaining,
    isOverLimit,
    percentUsed,
  };
}
