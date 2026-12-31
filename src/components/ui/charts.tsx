import { MaterialIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { AnimatedChevron, CollapsibleSection } from '@/components/ui/collapsible-section';
import { DonutRing } from '@/components/ui/donut-ring';
import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';
import { createChartsStyles } from './charts.styles';

export interface CategoryBreakdownItem {
  id: string;
  name: string;
  amount: number;
  color?: string | null;
  icon?: string | null;
  percentage?: number;
}

export interface CategoryBreakdownChartProps {
  title?: string;
  totalAmount: number;
  currency: string;
  items: CategoryBreakdownItem[];
  emptyMessage?: string;
  onSelectCategory: (item: CategoryBreakdownItem) => void;
  expandedCategoryId?: string | null;
  renderExpandedContent?: (item: CategoryBreakdownItem) => ReactNode;
}

export function CategoryBreakdownChart({
  title,
  totalAmount,
  currency,
  items,
  emptyMessage,
  onSelectCategory,
  expandedCategoryId,
  renderExpandedContent,
}: CategoryBreakdownChartProps) {
  const theme = useTheme();
  const styles = useThemedStyles(createChartsStyles);
  const { t } = useTranslation();
  const isExpandable = Boolean(renderExpandedContent);
  const resolvedTitle = title ?? t('charts.allocation');
  const resolvedEmptyMessage = emptyMessage ?? t('charts.noDistribution');
  const safeTotal = totalAmount > 0 ? totalAmount : items.reduce((s, i) => s + (i.amount || 0), 0);

  const activeItems = items
    .filter((i) => i.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const selectedId = expandedCategoryId ?? null;
  const selectedItem = selectedId
    ? activeItems.find((i) => i.id === selectedId) ?? null
    : null;

  if (activeItems.length === 0 || safeTotal <= 0) {
    return (
      <Card style={styles.chartCard}>
        <Text style={styles.chartTitle}>{resolvedTitle}</Text>
        <View style={styles.emptyChartContainer}>
          <View style={styles.emptyChartIcon}>
            <MaterialIcons name="pie-chart-outline" size={36} color={Colors.primaryStrong} />
          </View>
          <Text style={styles.emptyChartText}>{resolvedEmptyMessage}</Text>
        </View>
      </Card>
    );
  }

  return (
    <Card style={styles.chartCard}>
      <View style={styles.chartHeaderRow}>
        <Text style={styles.chartTitle}>{resolvedTitle}</Text>
        <Text style={styles.chartTotalValue}>{formatMoney(safeTotal, currency)}</Text>
      </View>

      <DonutRing
        items={activeItems}
        totalAmount={safeTotal}
        selectedItem={selectedItem}
        categoriesLabel={t('charts.categories')}
        trackColor={theme.backgroundElement}
        onSelectItem={(selected) => {
          const match = activeItems.find((item) => item.id === selected.id);
          if (match) onSelectCategory(match);
        }}
      />

      <View style={styles.breakdownList}>
        {activeItems.map((item) => {
          const pct = Math.round((item.amount / safeTotal) * 100);
          const itemColor = item.color || Colors.primaryDark;
          const isHighlighted = selectedId === item.id;
          const isExpanded = isExpandable && isHighlighted;

          return (
            <View
              key={item.id}
              style={[
                styles.breakdownItem,
                isHighlighted && styles.breakdownItemExpanded,
                isHighlighted && { borderColor: itemColor },
              ]}
            >
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={isExpandable ? { expanded: isExpanded } : undefined}
                accessibilityLabel={`${item.name}, ${formatMoney(item.amount, currency)}, ${pct}%`}
                accessibilityHint={t('categoryDetail.openHint')}
                activeOpacity={0.75}
                onPress={() => onSelectCategory(item)}
                style={styles.breakdownRow}
              >
                <View style={styles.breakdownLeft}>
                  <View style={[styles.legendDot, { backgroundColor: itemColor }]}>
                    {item.icon ? (
                      <MaterialIcons
                        name={resolveMaterialIcon(item.icon, 'category')}
                        size={12}
                        color={Colors.light.surface}
                      />
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.legendName,
                      isHighlighted && styles.legendNameHighlighted,
                    ]}
                    numberOfLines={1}
                  >
                    {item.name}
                  </Text>
                </View>

                <View style={styles.breakdownRight}>
                  <Text style={styles.legendAmount}>{formatMoney(item.amount, currency)}</Text>
                  <View style={styles.pctBadge}>
                    <Text style={styles.pctText}>{pct}%</Text>
                  </View>
                  {isExpandable ? (
                    <AnimatedChevron
                      expanded={isExpanded}
                      size={18}
                      color={theme.textSecondary}
                    />
                  ) : (
                    <MaterialIcons
                      name="chevron-right"
                      size={18}
                      color={theme.textSecondary}
                    />
                  )}
                </View>
              </TouchableOpacity>

              {isExpandable && (
                <CollapsibleSection isOpen={isExpanded} style={styles.expandedContent}>
                  {renderExpandedContent?.(item)}
                </CollapsibleSection>
              )}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

export interface CashflowComparisonChartProps {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  currency: string;
}

export function CashflowComparisonChart({
  totalIncome,
  totalExpense,
  netBalance,
  currency,
}: CashflowComparisonChartProps) {
  const theme = useTheme();
  const styles = useThemedStyles(createChartsStyles);
  const { t } = useTranslation();
  const maxVal = Math.max(totalIncome, totalExpense, 1);
  const incomePct = Math.min(100, Math.round((totalIncome / maxVal) * 100));
  const expensePct = Math.min(100, Math.round((totalExpense / maxVal) * 100));
  const savingsRate =
    totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : 0;

  return (
    <Card style={styles.chartCard}>
      <View style={styles.chartHeaderRow}>
        <Text style={styles.chartTitle}>{t('charts.cashflow')}</Text>
        <View
          style={[
            styles.savingsBadge,
            { backgroundColor: savingsRate >= 0 ? theme.backgroundElement : Colors.expenseLight },
          ]}
        >
          <MaterialIcons
            name={savingsRate >= 0 ? 'savings' : 'trending-down'}
            size={14}
            color={savingsRate >= 0 ? Colors.income : Colors.expense}
          />
          <Text
            style={[
              styles.savingsRateText,
              { color: savingsRate >= 0 ? Colors.income : Colors.expense },
            ]}
          >
            {t(savingsRate >= 0 ? 'charts.savings' : 'charts.negative', { percent: Math.abs(savingsRate) })}
          </Text>
        </View>
      </View>

      <View style={styles.cashflowBarGroup}>
        <View style={styles.cashflowBarLabelRow}>
          <Text style={styles.cashflowBarLabel}>{t('charts.income')}</Text>
          <Text style={[styles.cashflowBarValue, { color: Colors.income }]}>
            +{formatMoney(totalIncome, currency)}
          </Text>
        </View>
        <View style={styles.barTrack}>
          <View
            style={[
              styles.barFill,
              { width: `${incomePct}%`, backgroundColor: Colors.income },
            ]}
          />
        </View>
      </View>

      <View style={styles.cashflowBarGroup}>
        <View style={styles.cashflowBarLabelRow}>
          <Text style={styles.cashflowBarLabel}>{t('charts.expense')}</Text>
          <Text style={[styles.cashflowBarValue, { color: Colors.expense }]}>
            -{formatMoney(totalExpense, currency)}
          </Text>
        </View>
        <View style={styles.barTrack}>
          <View
            style={[
              styles.barFill,
              { width: `${expensePct}%`, backgroundColor: Colors.expense },
            ]}
          />
        </View>
      </View>

      <View style={styles.cashflowFooter}>
        <Text style={styles.netLabel}>{t('charts.net')}:</Text>
        <Text
          style={[
            styles.netValue,
            { color: netBalance >= 0 ? Colors.income : Colors.expense },
          ]}
        >
          {netBalance >= 0 ? '+' : ''}
          {formatMoney(netBalance, currency)}
        </Text>
      </View>
    </Card>
  );
}
