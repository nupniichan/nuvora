import { useTheme } from '@/hooks/use-theme';
import { createChartsStyles } from './charts.styles';
import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { formatMoney } from '@/shared/money';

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
  renderExpandedContent?: (item: CategoryBreakdownItem) => React.ReactNode;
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
  const styles = createChartsStyles(theme);
  const { t } = useTranslation();
  const isExpandable = Boolean(renderExpandedContent);
  const resolvedTitle = title ?? t('charts.allocation');
  const resolvedEmptyMessage = emptyMessage ?? t('charts.noDistribution');
  const safeTotal = totalAmount > 0 ? totalAmount : items.reduce((s, i) => s + (i.amount || 0), 0);

  const activeItems = items
    .filter((i) => i.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const circumference = 2 * Math.PI * 76;
  const segments = activeItems.reduce<{ item: CategoryBreakdownItem; length: number; offset: number }[]>((result, item) => {
    const previous = result[result.length - 1];
    return [...result, { item, length: item.amount / safeTotal * circumference, offset: previous ? previous.offset + previous.length : 0 }];
  }, []);

  if (activeItems.length === 0 || safeTotal <= 0) {
    return (
      <Card style={styles.chartCard}>
        <Text style={styles.chartTitle}>{resolvedTitle}</Text>
        <View style={styles.emptyChartContainer}>
          <View style={styles.emptyChartIcon}><MaterialIcons name="pie-chart-outline" size={36} color={Colors.primaryStrong} /></View>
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

      <View style={styles.donut} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={208} height={208} viewBox="0 0 208 208">
          <Circle cx={104} cy={104} r={76} fill="none" stroke={Colors.light.backgroundElement} strokeWidth={26} />
          <G transform="rotate(-90 104 104)">
            {segments.map(({ item, length, offset }) => {
              return <Circle key={item.id} cx={104} cy={104} r={76} fill="none" stroke={item.color || Colors.primaryDark} strokeWidth={26} strokeDasharray={[length, circumference]} strokeDashoffset={-offset} />;
            })}
          </G>
        </Svg>
        <View style={styles.donutCenter}>
          <Text style={styles.donutValue}>{activeItems.length}</Text>
          <Text style={styles.donutLabel} numberOfLines={2}>{t('charts.categories')}</Text>
        </View>
      </View>
      <Text style={styles.chartSubtitle}>{t('charts.tapCategory')}</Text>

      <View style={styles.breakdownList}>
        {activeItems.map((item) => {
          const pct = Math.round((item.amount / safeTotal) * 100);
          const itemColor = item.color || Colors.primaryDark;
          const isExpanded = isExpandable && expandedCategoryId === item.id;

          return (
            <View
              key={item.id}
              style={[styles.breakdownItem, isExpanded && styles.breakdownItemExpanded]}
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
                      <MaterialIcons name={item.icon as any} size={12} color="#FFFFFF" />
                    ) : null}
                  </View>
                  <Text style={styles.legendName} numberOfLines={1}>
                    {item.name}
                  </Text>
                </View>

                <View style={styles.breakdownRight}>
                  <Text style={styles.legendAmount}>{formatMoney(item.amount, currency)}</Text>
                  <View style={[styles.pctBadge, { backgroundColor: Colors.light.backgroundElement }]}>
                    <Text style={[styles.pctText, { color: Colors.light.textSecondary }]}>{pct}%</Text>
                  </View>
                  <MaterialIcons
                    name={isExpandable ? (isExpanded ? 'expand-less' : 'expand-more') : 'chevron-right'}
                    size={18}
                    color={theme.textSecondary}
                  />
                </View>
              </TouchableOpacity>

              {isExpanded && (
                <View style={styles.expandedContent}>
                  {renderExpandedContent?.(item)}
                </View>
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
  const styles = createChartsStyles(theme);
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
            { backgroundColor: savingsRate >= 0 ? Colors.light.backgroundElement : Colors.expenseLight },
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

export interface SpendingLimitGaugeProps {
  categoryName: string;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  spentAmount: number;
  limitAmount: number;
  currency: string;
}

export function SpendingLimitGauge({
  categoryName,
  categoryIcon,
  categoryColor,
  spentAmount,
  limitAmount,
  currency,
}: SpendingLimitGaugeProps) {
  const theme = useTheme();
  const styles = createChartsStyles(theme);
  const { t } = useTranslation();
  const percent = limitAmount > 0 ? Math.round((spentAmount / limitAmount) * 100) : 0;
  const isOverLimit = spentAmount > limitAmount;

  let statusColor: string = Colors.primaryDark;
  if (percent >= 100) {
    statusColor = Colors.expense;
  } else if (percent >= 80) {
    statusColor = Colors.warning;
  }

  const barWidth = Math.min(100, percent);

  return (
    <View style={styles.gaugeContainer}>
      <View style={styles.gaugeHeader}>
        <View style={styles.gaugeTitleRow}>
          <View
            style={[
              styles.gaugeIconBadge,
              { backgroundColor: Colors.light.backgroundElement },
            ]}
          >
            <MaterialIcons
              name={(categoryIcon as any) || 'category'}
              size={14}
              color={categoryColor || Colors.primaryDark}
            />
          </View>
          <Text style={styles.gaugeName} numberOfLines={1}>
            {categoryName}
          </Text>
        </View>

        <Text style={[styles.gaugePercent, { color: statusColor }]}>
          {percent}% {isOverLimit ? `(${t('charts.over')})` : ''}
        </Text>
      </View>

      <View style={styles.gaugeTrack}>
        <View
          style={[
            styles.gaugeFill,
            { width: `${barWidth}%`, backgroundColor: statusColor },
          ]}
        />
      </View>

      <View style={styles.gaugeFooter}>
        <Text style={styles.gaugeDetail}>
          {t('charts.spent')}: <Text style={styles.gaugeBold}>{formatMoney(spentAmount, currency)}</Text>
        </Text>
        <Text style={styles.gaugeDetail}>
          {t('charts.limit')}: <Text style={styles.gaugeBold}>{formatMoney(limitAmount, currency)}</Text>
        </Text>
      </View>
    </View>
  );
}
