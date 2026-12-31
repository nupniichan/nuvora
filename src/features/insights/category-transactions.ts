import { EntryType } from '@/database/types';
import {
  GOAL_COMPLETION_CATEGORY_ID,
  UNCATEGORIZED_EXPENSE_ID,
  UNCATEGORIZED_INCOME_ID,
} from '@/features/budgets/budget-queries';
import { isGoalCompletionTransaction } from '@/features/transactions/transaction-queries';
import { CalendarDayData, CalendarTransaction, getCalendarMonthData } from './calendar-data';

export interface CategoryTransactionGroup {
  categoryId: string;
  type: EntryType;
  name: string | null;
  icon: string | null;
  color: string | null;
  totalAmount: number;
  transactions: CalendarTransaction[];
}

/** Matches the icons and colors the monthly snapshot gives these built-in groups. */
const SUMMARY_APPEARANCE: Record<string, { icon: string; color: string } | undefined> = {
  [GOAL_COMPLETION_CATEGORY_ID]: { icon: 'flag', color: '#6464A8' },
  [UNCATEGORIZED_INCOME_ID]: { icon: 'help-outline', color: '#78909C' },
  [UNCATEGORIZED_EXPENSE_ID]: { icon: 'help-outline', color: '#78909C' },
};

/** Uses the same category ids as the monthly snapshot, so both views always agree. */
function getSummaryCategoryId(transaction: CalendarTransaction): string {
  if (isGoalCompletionTransaction(transaction.id)) return GOAL_COMPLETION_CATEGORY_ID;
  if (transaction.categoryId) return transaction.categoryId;
  return transaction.type === 'income' ? UNCATEGORIZED_INCOME_ID : UNCATEGORIZED_EXPENSE_ID;
}

export function groupTransactionsByCategory(
  days: ReadonlyMap<string, CalendarDayData>
): CategoryTransactionGroup[] {
  const groups = new Map<string, CategoryTransactionGroup>();

  for (const day of days.values()) {
    for (const transaction of day.transactions) {
      const categoryId = getSummaryCategoryId(transaction);
      const key = `${transaction.type}:${categoryId}`;
      let group = groups.get(key);
      if (!group) {
        const fallback = SUMMARY_APPEARANCE[categoryId];
        group = {
          categoryId,
          type: transaction.type,
          name: transaction.categoryName,
          icon: fallback?.icon ?? transaction.categoryIcon,
          color: fallback?.color ?? transaction.categoryColor,
          totalAmount: 0,
          transactions: [],
        };
        groups.set(key, group);
      }
      group.totalAmount += transaction.amount;
      group.transactions.push(transaction);
    }
  }

  const result = Array.from(groups.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  for (const group of result) {
    group.transactions.sort((a, b) => b.date.localeCompare(a.date));
  }
  return result;
}

export async function getCategoryTransactions(
  year: number,
  month: number,
  currency: string,
  type: EntryType,
  categoryId: string
): Promise<CategoryTransactionGroup | null> {
  const groups = groupTransactionsByCategory(await getCalendarMonthData(year, month, currency));
  return groups.find((group) => group.type === type && group.categoryId === categoryId) ?? null;
}

export function getCategoryLabel(
  t: (key: string) => string,
  categoryId: string,
  name: string | null
): string {
  if (categoryId === GOAL_COMPLETION_CATEGORY_ID) return t('charts.goalCompletion');
  if (categoryId === UNCATEGORIZED_INCOME_ID || categoryId === UNCATEGORIZED_EXPENSE_ID) {
    return t('categoryDetail.uncategorized');
  }
  return name ?? t('categoryDetail.uncategorized');
}
