import { TransactionRow } from '@/database/types';
import { CategoryWithGroup } from '@/features/categories/category-queries';

export type TransactionTypeFilter = 'all' | 'expense' | 'income' | 'fund';
export type TransactionSortOption = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
export type TransactionMonthFilter = { year: number; month: number } | null;

export interface TransactionMonthSection {
  monthKey: string;
  year: number;
  month: number;
  totalIncome: number;
  totalExpense: number;
  currency: string;
  data: TransactionRow[];
}

export interface FilterAndSortOptions {
  typeFilter: TransactionTypeFilter;
  monthFilter: TransactionMonthFilter;
  categoryId: string | null;
  searchQuery: string;
  sortBy: TransactionSortOption;
}

const FUND_TYPES = new Set<TransactionRow['type']>([
  'fund_deposit',
  'fund_withdrawal',
  'fund_transfer',
]);
const searchCache = new WeakMap<TransactionRow, { source: string; normalized: string }>();

export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function compareByDateDesc(a: TransactionRow, b: TransactionRow): number {
  const dateCmp = b.date.localeCompare(a.date);
  if (dateCmp !== 0) return dateCmp;
  return b.created_at.localeCompare(a.created_at);
}

export function filterAndSortTransactions(
  transactions: readonly TransactionRow[],
  categoriesById: ReadonlyMap<string, CategoryWithGroup>,
  options: FilterAndSortOptions
): TransactionRow[] {
  const { typeFilter, monthFilter, categoryId, searchQuery, sortBy } = options;
  const normalizedQuery = normalizeSearchText(searchQuery);
  const monthPrefix = monthFilter
    ? `${monthFilter.year}-${String(monthFilter.month).padStart(2, '0')}`
    : null;

  const filtered = transactions.filter((tx) => {
    if (typeFilter === 'expense' && tx.type !== 'expense') return false;
    if (typeFilter === 'income' && tx.type !== 'income') return false;
    if (typeFilter === 'fund' && !FUND_TYPES.has(tx.type)) return false;

    if (monthPrefix && tx.date.slice(0, 7) !== monthPrefix) return false;
    if (categoryId && tx.category_id !== categoryId) return false;

    if (normalizedQuery) {
      const category = tx.category_id ? categoriesById.get(tx.category_id) : undefined;
      const source = [
        tx.note ?? '',
        category?.name ?? '',
        category?.group_name ?? '',
        String(tx.amount),
      ]
        .map((value) => value.trim())
        .join(' ');
      let cached = searchCache.get(tx);
      if (!cached || cached.source !== source) {
        cached = { source, normalized: normalizeSearchText(source) };
        searchCache.set(tx, cached);
      }
      const haystack = cached.normalized;
      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'date_asc': {
        const dateCmp = a.date.localeCompare(b.date);
        if (dateCmp !== 0) return dateCmp;
        return a.created_at.localeCompare(b.created_at);
      }
      case 'amount_desc': {
        const amountCmp = b.amount - a.amount;
        if (amountCmp !== 0) return amountCmp;
        return compareByDateDesc(a, b);
      }
      case 'amount_asc': {
        const amountCmp = a.amount - b.amount;
        if (amountCmp !== 0) return amountCmp;
        return compareByDateDesc(a, b);
      }
      case 'date_desc':
      default:
        return compareByDateDesc(a, b);
    }
  });
}

export function groupTransactionsByMonth(
  transactions: readonly TransactionRow[]
): TransactionMonthSection[] {
  const sections: TransactionMonthSection[] = [];
  const byKey = new Map<string, TransactionMonthSection>();

  for (const tx of transactions) {
    const monthKey = tx.date.slice(0, 7);
    const year = Number(monthKey.slice(0, 4));
    const month = Number(monthKey.slice(5, 7));
    if (!Number.isFinite(year) || !Number.isFinite(month)) continue;

    let section = byKey.get(monthKey);
    if (!section) {
      section = {
        monthKey,
        year,
        month,
        totalIncome: 0,
        totalExpense: 0,
        currency: tx.currency,
        data: [],
      };
      byKey.set(monthKey, section);
      sections.push(section);
    }

    section.data.push(tx);
    if (tx.type === 'income') {
      section.totalIncome += tx.amount;
    } else if (tx.type === 'expense') {
      section.totalExpense += tx.amount;
    }
  }

  return sections;
}

export const TRANSACTION_PAGE_SIZE = 20;

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export function paginateTransactions<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number = TRANSACTION_PAGE_SIZE
): PaginatedResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);

  if (totalItems === 0) {
    return {
      items: [],
      page: 1,
      pageSize: safePageSize,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      hasPreviousPage: false,
      hasNextPage: false,
    };
  }

  const offset = (page - 1) * safePageSize;
  const pageItems = items.slice(offset, offset + safePageSize);
  return {
    items: pageItems,
    page,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex: offset + 1,
    endIndex: offset + pageItems.length,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}
