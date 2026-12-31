import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Keyboard, SectionList, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FundsManagerContent, FundsManagerHandle } from '@/components/finance/funds-manager-content';
import { GoalsManagerContent, GoalsManagerHandle } from '@/components/finance/goals-manager-content';
import { EmptyState } from '@/components/ui/empty-state';
import { useTransactionEditor } from '@/components/ui/transaction-edit-modal';
import { Colors } from '@/constants/theme';
import { TransactionRow } from '@/database/types';
import { CategoryWithGroup, getAllCategories } from '@/features/categories/category-queries';
import {
  filterAndSortTransactions,
  groupTransactionsByMonth,
  paginateTransactions,
  TRANSACTION_PAGE_SIZE,
  TransactionMonthFilter,
  TransactionMonthSection,
  TransactionSortOption,
  TransactionTypeFilter,
} from '@/features/transactions/transaction-list-utils';
import { getTransactions } from '@/features/transactions/transaction-queries';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { logger } from '@/shared/logger';
import { MaterialIconName } from '@/shared/material-icons';

import { TransactionCard, TransactionMonthHeader } from '../components/transaction-card';
import { TransactionsControls, TransactionsOpenPanel } from '../components/transactions-controls';
import { createTransactionsStyles } from '../transactions.styles';

type TransactionsTab = 'transactions' | 'funds' | 'goals';

export default function TransactionsScreen() {
  const theme = useTheme();
  const styles = useThemedStyles(createTransactionsStyles);
  const { t } = useTranslation();
  const { localeTag } = useLocale();
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const activeTab: TransactionsTab =
    tab === 'funds' || tab === 'goals' || tab === 'transactions' ? tab : 'transactions';

  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [categories, setCategories] = useState<CategoryWithGroup[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [typeFilter, setTypeFilter] = useState<TransactionTypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [monthFilter, setMonthFilter] = useState<TransactionMonthFilter>(null);
  const [navYear, setNavYear] = useState(() => new Date().getFullYear());
  const [navMonth, setNavMonth] = useState(() => new Date().getMonth() + 1);
  const [sortBy, setSortBy] = useState<TransactionSortOption>('date_desc');
  const [openPanel, setOpenPanel] = useState<TransactionsOpenPanel>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const fundsRef = useRef<FundsManagerHandle>(null);
  const goalsRef = useRef<GoalsManagerHandle>(null);
  const sectionListRef = useRef<SectionList<TransactionRow, TransactionMonthSection>>(null);
  const flatListRef = useRef<FlatList<TransactionRow>>(null);
  const requestIdRef = useRef(0);

  const loadData = useCallback(async () => {
    const request = ++requestIdRef.current;
    try {
      const [fetchedTransactions, fetchedCategories] = await Promise.all([
        getTransactions(),
        getAllCategories(),
      ]);
      if (request !== requestIdRef.current) return;
      setTransactions(fetchedTransactions);
      setCategories(fetchedCategories);
    } catch (error: unknown) {
      if (request !== requestIdRef.current) return;
      logger.error('Failed to load transactions', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      return () => {
        requestIdRef.current += 1;
      };
    }, [loadData])
  );

  const { openEditor, confirmDelete, editor } = useTransactionEditor(loadData);

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories]
  );

  const availableCategories = useMemo(() => {
    if (typeFilter === 'fund') return [];
    if (typeFilter === 'all') return categories;
    return categories.filter((category) => category.group_type === typeFilter);
  }, [categories, typeFilter]);

  const filteredTransactions = useMemo(
    () =>
      filterAndSortTransactions(transactions, categoriesById, {
        typeFilter,
        monthFilter,
        categoryId: categoryFilter,
        searchQuery: deferredSearchQuery,
        sortBy,
      }),
    [transactions, categoriesById, typeFilter, monthFilter, categoryFilter, deferredSearchQuery, sortBy]
  );

  const pagination = useMemo(
    () => paginateTransactions(filteredTransactions, currentPage, TRANSACTION_PAGE_SIZE),
    [filteredTransactions, currentPage]
  );

  const isDateSorted = sortBy === 'date_desc' || sortBy === 'date_asc';

  const monthSections = useMemo(
    () => (isDateSorted ? groupTransactionsByMonth(pagination.items) : []),
    [isDateSorted, pagination.items]
  );

  const activeFilterCount =
    (typeFilter !== 'all' ? 1 : 0) + (categoryFilter !== null ? 1 : 0);
  const hasActiveCriteria =
    activeFilterCount > 0 || monthFilter !== null || searchQuery.trim().length > 0;

  const scrollListToTop = useCallback(() => {
    if (isDateSorted) {
      if (monthSections.length > 0) {
        sectionListRef.current?.scrollToLocation({
          sectionIndex: 0,
          itemIndex: 0,
          viewOffset: 0,
          animated: true,
        });
      }
    } else {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
  }, [isDateSorted, monthSections.length]);

  const handleChangePage = useCallback(
    (nextPage: number) => {
      const clamped = Math.min(Math.max(1, nextPage), pagination.totalPages);
      if (clamped === pagination.page) return;
      setCurrentPage(clamped);
      scrollListToTop();
    },
    [pagination.page, pagination.totalPages, scrollListToTop]
  );

  const handleTogglePanel = useCallback((panel: 'filter' | 'sort') => {
    Keyboard.dismiss();
    setOpenPanel((prev) => (prev === panel ? null : panel));
  }, []);

  const handleSelectTab = (nextTab: TransactionsTab) => {
    router.setParams({ tab: nextTab });
    if (nextTab === 'transactions') {
      void loadData();
    } else {
      setOpenPanel(null);
    }
  };

  const handleChangeSearch = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleSelectTypeFilter = (nextType: TransactionTypeFilter) => {
    setTypeFilter(nextType);
    setCurrentPage(1);
    if (nextType === 'fund') {
      setCategoryFilter(null);
    } else if (nextType !== 'all' && categoryFilter) {
      const currentCategory = categoriesById.get(categoryFilter);
      if (currentCategory && currentCategory.group_type !== nextType) {
        setCategoryFilter(null);
      }
    }
  };

  const handleSelectCategoryFilter = (nextCategory: string | null) => {
    setCategoryFilter(nextCategory);
    setCurrentPage(1);
  };

  const handleClearMonthFilter = () => {
    setMonthFilter(null);
    setCurrentPage(1);
  };

  const handleToggleMonthLabel = () => {
    setMonthFilter((prev) => (prev ? null : { year: navYear, month: navMonth }));
    setCurrentPage(1);
  };

  const handleShiftMonth = (offset: number) => {
    const nextDate = new Date(navYear, navMonth - 1 + offset, 1);
    const nextYear = nextDate.getFullYear();
    const nextMonth = nextDate.getMonth() + 1;
    setNavYear(nextYear);
    setNavMonth(nextMonth);
    setMonthFilter({ year: nextYear, month: nextMonth });
    setCurrentPage(1);
  };

  const handleSelectSort = (nextSort: TransactionSortOption) => {
    setSortBy(nextSort);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setTypeFilter('all');
    setCategoryFilter(null);
    setMonthFilter(null);
    setSearchQuery('');
    setCurrentPage(1);
  };

  const formatMonthLabel = useCallback(
    (year: number, month: number) =>
      new Intl.DateTimeFormat(localeTag, { month: 'long', year: 'numeric' }).format(
        new Date(year, month - 1, 1)
      ),
    [localeTag]
  );

  const headerTitle =
    activeTab === 'funds'
      ? t('dashboard.myFunds')
      : activeTab === 'goals'
        ? t('dashboard.goals')
        : t('transactions.title');

  const headerActionLabel =
    activeTab === 'funds'
      ? t('funds.createFundNow')
      : activeTab === 'goals'
        ? t('budgets.createGoalNow')
        : t('transactions.addTransaction');

  const handleHeaderAction = () => {
    if (activeTab === 'funds') {
      fundsRef.current?.openCreate();
    } else if (activeTab === 'goals') {
      goalsRef.current?.openCreate();
    } else {
      router.push('/(modal)/add-transaction');
    }
  };

  const tabOptions: {
    key: TransactionsTab;
    icon: MaterialIconName;
    label: string;
  }[] = useMemo(
    () => [
      { key: 'transactions', icon: 'receipt-long', label: t('transactions.title') },
      { key: 'funds', icon: 'savings', label: t('funds.shortcut') },
      { key: 'goals', icon: 'outlined-flag', label: t('goals.shortcut') },
    ],
    [t]
  );

  const renderTransactionItem = useCallback(
    ({ item }: { item: TransactionRow }) => (
      <TransactionCard
        item={item}
        category={item.category_id ? categoriesById.get(item.category_id) : undefined}
        onEdit={openEditor}
        onDelete={confirmDelete}
      />
    ),
    [categoriesById, openEditor, confirmDelete]
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: TransactionMonthSection }) => (
      <TransactionMonthHeader
        isFirst={monthSections[0]?.monthKey === section.monthKey}
        label={formatMonthLabel(section.year, section.month)}
      />
    ),
    [monthSections, formatMonthLabel]
  );

  const paginationFooter = useMemo(() => {
    if (pagination.totalItems === 0 || pagination.totalPages <= 1) {
      return null;
    }

    return (
      <View style={styles.paginationContainer}>
        <View style={styles.paginationInfo}>
          <Text style={styles.paginationSummary} numberOfLines={1}>
            {t('transactions.paginationSummary', {
              start: pagination.startIndex,
              end: pagination.endIndex,
              total: pagination.totalItems,
            })}
          </Text>
          <Text style={styles.paginationPageText} numberOfLines={1}>
            {t('transactions.pageIndicator', {
              page: pagination.page,
              total: pagination.totalPages,
            })}
          </Text>
        </View>

        <View style={styles.paginationActions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('transactions.previousPage')}
            disabled={!pagination.hasPreviousPage}
            onPress={() => handleChangePage(pagination.page - 1)}
            style={[
              styles.paginationBtn,
              !pagination.hasPreviousPage && styles.paginationBtnDisabled,
            ]}
          >
            <MaterialIcons
              name="chevron-left"
              size={20}
              color={pagination.hasPreviousPage ? theme.text : theme.textSecondary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('transactions.nextPage')}
            disabled={!pagination.hasNextPage}
            onPress={() => handleChangePage(pagination.page + 1)}
            style={[
              styles.paginationBtn,
              !pagination.hasNextPage && styles.paginationBtnDisabled,
            ]}
          >
            <MaterialIcons
              name="chevron-right"
              size={20}
              color={pagination.hasNextPage ? theme.text : theme.textSecondary}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  }, [pagination, styles, theme.text, theme.textSecondary, t, handleChangePage]);

  const emptyComponent =
    transactions.length > 0 && hasActiveCriteria ? (
      <EmptyState
        icon="search-off"
        title={t('transactions.noMatchingTransactions')}
        description={t('transactions.noMatchingDescription')}
        actionLabel={t('transactions.resetFilters')}
        onAction={handleResetFilters}
      />
    ) : (
      <EmptyState
        icon="receipt-long"
        title={t('transactions.noTransactions')}
        description={t('dashboard.firstEntryDescription')}
        actionLabel={t('transactions.addTransaction')}
        onAction={() => router.push('/(modal)/add-transaction')}
      />
    );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.eyebrow}>NUVORA</Text>
            <Text style={styles.title}>{headerTitle}</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={headerActionLabel}
            style={styles.addButton}
            onPress={handleHeaderAction}
          >
            <MaterialIcons name="add" size={18} color={Colors.primaryStrong} />
            <Text style={styles.addButtonText} numberOfLines={1}>
              {headerActionLabel}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.segmentControl}>
          {tabOptions.map((item) => {
            const isSelected = activeTab === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                style={[styles.segmentBtn, isSelected && styles.segmentBtnActive]}
                onPress={() => handleSelectTab(item.key)}
              >
                <MaterialIcons
                  name={item.icon}
                  size={14}
                  color={isSelected ? Colors.primaryStrong : theme.textSecondary}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.segmentLabel, isSelected && styles.segmentLabelActive]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {activeTab === 'transactions' && (
          <TransactionsControls
            filters={{
              searchQuery,
              typeFilter,
              categoryFilter,
              monthFilter,
              navYear,
              navMonth,
              sortBy,
              openPanel,
              activeFilterCount,
              hasActiveCriteria,
            }}
            handlers={{
              onChangeSearch: handleChangeSearch,
              onTogglePanel: handleTogglePanel,
              onClearMonthFilter: handleClearMonthFilter,
              onToggleMonthLabel: handleToggleMonthLabel,
              onShiftMonth: handleShiftMonth,
              onSelectTypeFilter: handleSelectTypeFilter,
              onSelectCategoryFilter: handleSelectCategoryFilter,
              onSelectSort: handleSelectSort,
              onResetFilters: handleResetFilters,
            }}
            availableCategories={availableCategories}
            formatMonthLabel={formatMonthLabel}
          />
        )}
      </View>

      {activeTab === 'transactions' &&
        (isDateSorted ? (
          <SectionList
            ref={sectionListRef}
            sections={monthSections}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            stickySectionHeadersEnabled={false}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            onScrollToIndexFailed={() => {}}
            renderItem={renderTransactionItem}
            renderSectionHeader={renderSectionHeader}
            ListEmptyComponent={emptyComponent}
            ListFooterComponent={paginationFooter}
          />
        ) : (
          <FlatList
            ref={flatListRef}
            data={pagination.items}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            onScrollToIndexFailed={() => {}}
            renderItem={renderTransactionItem}
            ListEmptyComponent={emptyComponent}
            ListFooterComponent={paginationFooter}
          />
        ))}

      {activeTab === 'funds' && <FundsManagerContent ref={fundsRef} hideSectionCreateButton />}
      {activeTab === 'goals' && <GoalsManagerContent ref={goalsRef} hideTopCreateButton />}

      {editor}
    </SafeAreaView>
  );
}
