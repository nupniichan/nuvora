import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { CollapsibleSection } from '@/components/ui/collapsible-section';
import { Colors } from '@/constants/theme';
import { CategoryWithGroup } from '@/features/categories/category-queries';
import {
  TransactionMonthFilter,
  TransactionSortOption,
  TransactionTypeFilter,
} from '@/features/transactions/transaction-list-utils';
import { TransactionsStyles } from '../transactions.styles';

export type TransactionsOpenPanel = 'filter' | 'sort' | null;

export interface TransactionsControlsProps {
  searchQuery: string;
  typeFilter: TransactionTypeFilter;
  categoryFilter: string | null;
  monthFilter: TransactionMonthFilter;
  navYear: number;
  navMonth: number;
  sortBy: TransactionSortOption;
  openPanel: TransactionsOpenPanel;
  activeFilterCount: number;
  hasActiveCriteria: boolean;
  availableCategories: CategoryWithGroup[];
  theme: typeof Colors.light;
  styles: TransactionsStyles;
  t: (key: string, options?: any) => string;
  formatMonthLabel: (year: number, month: number) => string;
  onChangeSearch: (value: string) => void;
  onTogglePanel: (panel: 'filter' | 'sort') => void;
  onClearMonthFilter: () => void;
  onToggleMonthLabel: () => void;
  onShiftMonth: (offset: number) => void;
  onSelectTypeFilter: (type: TransactionTypeFilter) => void;
  onSelectCategoryFilter: (categoryId: string | null) => void;
  onSelectSort: (sort: TransactionSortOption) => void;
  onResetFilters: () => void;
}

export function TransactionsControls({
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
  availableCategories,
  theme,
  styles,
  t,
  formatMonthLabel,
  onChangeSearch,
  onTogglePanel,
  onClearMonthFilter,
  onToggleMonthLabel,
  onShiftMonth,
  onSelectTypeFilter,
  onSelectCategoryFilter,
  onSelectSort,
  onResetFilters,
}: TransactionsControlsProps) {
  const filterActive = openPanel === 'filter' || activeFilterCount > 0;
  const sortActive = openPanel === 'sort' || sortBy !== 'date_desc';

  const typeFilterOptions: { key: TransactionTypeFilter; label: string }[] = [
    { key: 'all', label: t('common.all') },
    { key: 'expense', label: t('transactions.expense') },
    { key: 'income', label: t('transactions.income') },
    { key: 'fund', label: t('transactions.filterFunds') },
  ];

  const sortOptions: {
    key: TransactionSortOption;
    icon: React.ComponentProps<typeof MaterialIcons>['name'];
    label: string;
  }[] = [
    { key: 'date_desc', icon: 'south', label: t('transactions.sortNewest') },
    { key: 'date_asc', icon: 'north', label: t('transactions.sortOldest') },
    { key: 'amount_desc', icon: 'trending-up', label: t('transactions.sortAmountHigh') },
    { key: 'amount_asc', icon: 'trending-down', label: t('transactions.sortAmountLow') },
  ];

  return (
    <>
      <View style={styles.toolbarRow}>
        <View style={styles.searchBox}>
          <MaterialIcons name="search" size={18} color={theme.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={onChangeSearch}
            placeholder={t('transactions.searchPlaceholder')}
            placeholderTextColor={theme.textSecondary}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('common.removeSelection')}
              onPress={() => onChangeSearch('')}
              style={styles.clearSearchBtn}
            >
              <MaterialIcons name="close" size={16} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded: openPanel === 'filter' }}
          onPress={() => onTogglePanel('filter')}
          style={[styles.toolBtn, filterActive && styles.toolBtnActive]}
        >
          <MaterialIcons
            name="filter-list"
            size={16}
            color={filterActive ? Colors.primaryStrong : theme.textSecondary}
          />
          <Text style={[styles.toolBtnText, filterActive && styles.toolBtnTextActive]}>
            {t('transactions.filter')}
          </Text>
          {activeFilterCount > 0 && (
            <View style={styles.filterCountBadge}>
              <Text style={styles.filterCountText}>{activeFilterCount}</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded: openPanel === 'sort' }}
          onPress={() => onTogglePanel('sort')}
          style={[styles.toolBtn, sortActive && styles.toolBtnActive]}
        >
          <MaterialIcons
            name="sort"
            size={16}
            color={sortActive ? Colors.primaryStrong : theme.textSecondary}
          />
          <Text style={[styles.toolBtnText, sortActive && styles.toolBtnTextActive]}>
            {t('transactions.sort')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.monthBar}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ selected: monthFilter === null }}
          onPress={onClearMonthFilter}
          style={[
            styles.allMonthsPill,
            monthFilter === null && styles.allMonthsPillActive,
          ]}
        >
          <Text
            style={[
              styles.allMonthsText,
              monthFilter === null && styles.allMonthsTextActive,
            ]}
          >
            {t('transactions.allMonths')}
          </Text>
        </TouchableOpacity>

        <View
          style={[
            styles.monthNavigator,
            monthFilter !== null && styles.monthNavigatorActive,
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('charts.previousMonth')}
            onPress={() => onShiftMonth(-1)}
            style={styles.monthArrowBtn}
          >
            <MaterialIcons
              name="chevron-left"
              size={20}
              color={monthFilter !== null ? Colors.primaryStrong : theme.textSecondary}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onToggleMonthLabel}
            style={styles.monthLabelBtn}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.monthLabelText,
                monthFilter !== null && styles.monthLabelTextActive,
              ]}
            >
              {formatMonthLabel(
                monthFilter?.year ?? navYear,
                monthFilter?.month ?? navMonth
              )}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('charts.nextMonth')}
            onPress={() => onShiftMonth(1)}
            style={styles.monthArrowBtn}
          >
            <MaterialIcons
              name="chevron-right"
              size={20}
              color={monthFilter !== null ? Colors.primaryStrong : theme.textSecondary}
            />
          </TouchableOpacity>
        </View>
      </View>

      <CollapsibleSection isOpen={openPanel === 'filter'}>
        <View style={styles.panelContent}>
          <View style={styles.panelHeaderRow}>
            <Text style={styles.panelLabel}>{t('transactions.filterType')}</Text>
            {hasActiveCriteria && (
              <TouchableOpacity accessibilityRole="button" onPress={onResetFilters}>
                <Text style={styles.resetText}>{t('transactions.resetFilters')}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.chipWrapRow}>
            {typeFilterOptions.map((option) => {
              const isSelected = typeFilter === option.key;
              return (
                <TouchableOpacity
                  key={option.key}
                  style={[styles.filterChip, isSelected && styles.activeFilterChip]}
                  onPress={() => onSelectTypeFilter(option.key)}
                >
                  <Text
                    style={[styles.filterText, isSelected && styles.activeFilterText]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {typeFilter !== 'fund' && availableCategories.length > 0 && (
            <>
              <Text style={styles.panelLabel}>{t('transactions.filterCategory')}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipScrollRow}
                keyboardShouldPersistTaps="handled"
              >
                <TouchableOpacity
                  style={[
                    styles.filterChip,
                    categoryFilter === null && styles.activeFilterChip,
                  ]}
                  onPress={() => onSelectCategoryFilter(null)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      categoryFilter === null && styles.activeFilterText,
                    ]}
                  >
                    {t('common.all')}
                  </Text>
                </TouchableOpacity>
                {availableCategories.map((category) => {
                  const isSelected = categoryFilter === category.id;
                  return (
                    <TouchableOpacity
                      key={category.id}
                      style={[styles.filterChip, isSelected && styles.activeFilterChip]}
                      onPress={() => onSelectCategoryFilter(isSelected ? null : category.id)}
                    >
                      {category.icon ? (
                        <MaterialIcons
                          name={category.icon as any}
                          size={13}
                          color={
                            isSelected
                              ? Colors.primaryStrong
                              : category.color || theme.textSecondary
                          }
                        />
                      ) : null}
                      <Text
                        style={[
                          styles.filterText,
                          isSelected && styles.activeFilterText,
                        ]}
                      >
                        {category.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          )}
        </View>
      </CollapsibleSection>

      <CollapsibleSection isOpen={openPanel === 'sort'}>
        <View style={styles.panelContent}>
          <Text style={styles.panelLabel}>{t('transactions.sort')}</Text>
          <View style={styles.chipWrapRow}>
            {sortOptions.map((option) => {
              const isSelected = sortBy === option.key;
              return (
                <TouchableOpacity
                  key={option.key}
                  style={[styles.filterChip, isSelected && styles.activeFilterChip]}
                  onPress={() => onSelectSort(option.key)}
                >
                  <MaterialIcons
                    name={option.icon}
                    size={14}
                    color={isSelected ? Colors.primaryStrong : theme.textSecondary}
                  />
                  <Text
                    style={[styles.filterText, isSelected && styles.activeFilterText]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </CollapsibleSection>
    </>
  );
}
