import { TransactionRow } from '@/database/types';
import { CategoryWithGroup } from '@/features/categories/category-queries';
import {
  filterAndSortTransactions,
  groupTransactionsByMonth,
  normalizeSearchText,
  paginateTransactions,
} from '../transaction-list-utils';

function makeTx(overrides: Partial<TransactionRow> = {}): TransactionRow {
  return {
    id: 'tx-1',
    type: 'expense',
    amount: 50000,
    currency: 'VND',
    account_id: 'acc-1',
    to_account_id: null,
    fund_id: null,
    to_fund_id: null,
    category_id: 'cat-food',
    recurring_rule_id: null,
    occurrence_id: null,
    note: 'Cà phê sáng',
    date: '2026-12-10T08:00:00',
    status: 'confirmed',
    created_at: '2026-12-10T08:00:00.000Z',
    updated_at: '2026-12-10T08:00:00.000Z',
    ...overrides,
  };
}

function makeCategory(overrides: Partial<CategoryWithGroup> = {}): CategoryWithGroup {
  return {
    id: 'cat-food',
    group_id: 'grp-living',
    name: 'Ăn uống',
    icon: 'restaurant',
    color: '#FF7043',
    sort_order: 0,
    is_archived: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    group_name: 'Sinh hoạt',
    group_type: 'expense',
    ...overrides,
  };
}

describe('transaction-list-utils', () => {
  const categoriesById = new Map<string, CategoryWithGroup>([
    ['cat-food', makeCategory()],
    [
      'cat-salary',
      makeCategory({
        id: 'cat-salary',
        group_id: 'grp-income',
        name: 'Lương tháng',
        group_name: 'Thu nhập chính',
        group_type: 'income',
      }),
    ],
  ]);

  const sampleTransactions: TransactionRow[] = [
    makeTx({ id: 't1', type: 'expense', amount: 50000, date: '2026-12-10T08:00:00', note: 'Cà phê sáng', category_id: 'cat-food' }),
    makeTx({ id: 't2', type: 'income', amount: 15000000, date: '2026-12-01T09:00:00', note: 'Nhận lương', category_id: 'cat-salary' }),
    makeTx({ id: 't3', type: 'expense', amount: 200000, date: '2026-11-20T19:00:00', note: 'Ăn tối cuối tuần', category_id: 'cat-food' }),
    makeTx({ id: 't4', type: 'fund_deposit', amount: 1000000, date: '2026-11-25T10:00:00', note: 'Góp quỹ dự phòng', category_id: null, to_fund_id: 'fund-1' }),
    makeTx({ id: 't5', type: 'fund_transfer', amount: 300000, date: '2026-12-05T10:00:00', note: 'Chuyển quỹ du lịch', category_id: null, fund_id: 'fund-1', to_fund_id: 'fund-2' }),
  ];

  it('normalizes Vietnamese diacritics including đ', () => {
    expect(normalizeSearchText('  Ăn Uống Đặc Biệt  ')).toBe('an uong dac biet');
  });

  it('supports accent-insensitive search across note, category, group, and amount', () => {
    const byCategory = filterAndSortTransactions(sampleTransactions, categoriesById, {
      typeFilter: 'all',
      monthFilter: null,
      categoryId: null,
      searchQuery: 'an uong',
      sortBy: 'date_desc',
    });
    expect(byCategory.map((t) => t.id)).toEqual(['t1', 't3']);

    const byNote = filterAndSortTransactions(sampleTransactions, categoriesById, {
      typeFilter: 'all',
      monthFilter: null,
      categoryId: null,
      searchQuery: 'du phong',
      sortBy: 'date_desc',
    });
    expect(byNote.map((t) => t.id)).toEqual(['t4']);

    const byAmount = filterAndSortTransactions(sampleTransactions, categoriesById, {
      typeFilter: 'all',
      monthFilter: null,
      categoryId: null,
      searchQuery: '200000',
      sortBy: 'date_desc',
    });
    expect(byAmount.map((t) => t.id)).toEqual(['t3']);
  });

  it('filters by type including grouped fund transactions', () => {
    expect(
      filterAndSortTransactions(sampleTransactions, categoriesById, {
        typeFilter: 'expense',
        monthFilter: null,
        categoryId: null,
        searchQuery: '',
        sortBy: 'date_desc',
      }).map((t) => t.id)
    ).toEqual(['t1', 't3']);

    expect(
      filterAndSortTransactions(sampleTransactions, categoriesById, {
        typeFilter: 'income',
        monthFilter: null,
        categoryId: null,
        searchQuery: '',
        sortBy: 'date_desc',
      }).map((t) => t.id)
    ).toEqual(['t2']);

    expect(
      filterAndSortTransactions(sampleTransactions, categoriesById, {
        typeFilter: 'fund',
        monthFilter: null,
        categoryId: null,
        searchQuery: '',
        sortBy: 'date_desc',
      }).map((t) => t.id)
    ).toEqual(['t5', 't4']);
  });

  it('refreshes cached search text after transaction and category edits', () => {
    const tx = makeTx();
    const category = makeCategory();
    const categories = new Map([[category.id, category]]);
    const options = { typeFilter: 'all', monthFilter: null, categoryId: null,
      searchQuery: 'ca phe', sortBy: 'date_desc' } as const;
    expect(filterAndSortTransactions([tx], categories, options)).toEqual([tx]);
    tx.note = 'Mua sách';
    expect(filterAndSortTransactions([tx], categories, options)).toEqual([]);
    category.name = 'Cà phê';
    expect(filterAndSortTransactions([tx], categories, options)).toEqual([tx]);
    expect(filterAndSortTransactions([tx], categories, { ...options, searchQuery: 'mua sach' })).toEqual([tx]);
  });

  it('filters by month and category', () => {
    const result = filterAndSortTransactions(sampleTransactions, categoriesById, {
      typeFilter: 'all',
      monthFilter: { year: 2026, month: 11 },
      categoryId: 'cat-food',
      searchQuery: '',
      sortBy: 'date_desc',
    });
    expect(result.map((t) => t.id)).toEqual(['t3']);
  });

  it('sorts by date and amount in both directions', () => {
    const base = { typeFilter: 'all' as const, monthFilter: null, categoryId: null, searchQuery: '' };
    expect(filterAndSortTransactions(sampleTransactions, categoriesById, { ...base, sortBy: 'date_desc' }).map((t) => t.id)).toEqual(['t1', 't5', 't2', 't4', 't3']);
    expect(filterAndSortTransactions(sampleTransactions, categoriesById, { ...base, sortBy: 'date_asc' }).map((t) => t.id)).toEqual(['t3', 't4', 't2', 't5', 't1']);
    expect(filterAndSortTransactions(sampleTransactions, categoriesById, { ...base, sortBy: 'amount_desc' }).map((t) => t.id)).toEqual(['t2', 't4', 't5', 't3', 't1']);
    expect(filterAndSortTransactions(sampleTransactions, categoriesById, { ...base, sortBy: 'amount_asc' }).map((t) => t.id)).toEqual(['t1', 't3', 't5', 't4', 't2']);
  });

  it('groups transactions by month preserving order and accumulating income/expense totals', () => {
    const sorted = filterAndSortTransactions(sampleTransactions, categoriesById, {
      typeFilter: 'all',
      monthFilter: null,
      categoryId: null,
      searchQuery: '',
      sortBy: 'date_desc',
    });
    const sections = groupTransactionsByMonth(sorted);

    expect(sections).toHaveLength(2);
    expect(sections[0]).toMatchObject({
      monthKey: '2026-12',
      year: 2026,
      month: 12,
      totalIncome: 15000000,
      totalExpense: 50000,
      currency: 'VND',
    });
    expect(sections[0].data.map((t) => t.id)).toEqual(['t1', 't5', 't2']);

    expect(sections[1]).toMatchObject({
      monthKey: '2026-11',
      year: 2026,
      month: 11,
      totalIncome: 0,
      totalExpense: 200000,
      currency: 'VND',
    });
    expect(sections[1].data.map((t) => t.id)).toEqual(['t4', 't3']);
  });

  it('paginates transactions with clamped bounds and accurate indices', () => {
    const empty = paginateTransactions([], 2, 2);
    expect(empty).toEqual({
      items: [],
      page: 1,
      pageSize: 2,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      hasPreviousPage: false,
      hasNextPage: false,
    });

    const page1 = paginateTransactions(sampleTransactions, 1, 2);
    expect(page1.items.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(page1).toMatchObject({
      page: 1,
      totalItems: 5,
      totalPages: 3,
      startIndex: 1,
      endIndex: 2,
      hasPreviousPage: false,
      hasNextPage: true,
    });

    const page3 = paginateTransactions(sampleTransactions, 3, 2);
    expect(page3.items.map((t) => t.id)).toEqual(['t5']);
    expect(page3).toMatchObject({
      page: 3,
      totalItems: 5,
      totalPages: 3,
      startIndex: 5,
      endIndex: 5,
      hasPreviousPage: true,
      hasNextPage: false,
    });

    const clampedHigh = paginateTransactions(sampleTransactions, 99, 2);
    expect(clampedHigh.page).toBe(3);
    expect(clampedHigh.items.map((t) => t.id)).toEqual(['t5']);

    const clampedLow = paginateTransactions(sampleTransactions, 0, 2);
    expect(clampedLow.page).toBe(1);
    expect(clampedLow.items.map((t) => t.id)).toEqual(['t1', 't2']);
  });
});
