import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/card';
import { CashflowComparisonChart, CategoryBreakdownChart } from '@/components/ui/charts';
import { FinancialCalendar } from '@/components/ui/financial-calendar';
import { DailyExpenseChart, MonthlyCashflowChart } from '@/components/ui/insight-charts';
import { MonthlyLimitCard } from '@/components/ui/monthly-limit-card';
import { useTransactionEditor } from '@/components/ui/transaction-edit-modal';
import { TransactionRows } from '@/components/ui/transaction-rows';
import { Colors } from '@/constants/theme';
import { getDefaultAccount } from '@/features/accounts/account-queries';
import { getMonthlySnapshot, MonthlySnapshot } from '@/features/budgets/budget-queries';
import { CalendarTransaction, getCalendarMonthData } from '@/features/insights/calendar-data';
import {
  getCategoryLabel,
  groupTransactionsByCategory,
} from '@/features/insights/category-transactions';
import { getSpendingHistory, SpendingHistory } from '@/features/insights/insight-data';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatDateDisplay } from '@/shared/date-utils';
import { logger } from '@/shared/logger';
import { formatMoney } from '@/shared/money';

import { createBudgetsStyles } from '../budgets.styles';
import { StatisticsCategorySections } from '../components/statistics-category-sections';

export default function BudgetsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createBudgetsStyles);
  const { locale, localeTag } = useLocale();
  const router = useRouter();

  const [currentYear, setCurrentYear] = useState(() => new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState(() => new Date().getMonth() + 1);
  const monthScope = `${currentYear}-${currentMonth}`;
  const breakdownPrefix = `${monthScope}:breakdown:`;

  // Kept apart from the snapshot, which is cleared on every reload.
  const [currency, setCurrency] = useState('VND');
  const [snapshot, setSnapshot] = useState<MonthlySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<SpendingHistory | null>(null);
  const [transactionsByCategory, setTransactionsByCategory] = useState<
    Record<string, CalendarTransaction[]>
  >({});
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [activeView, setActiveView] = useState<'overview' | 'calendar'>('overview');
  const requestId = useRef(0);

  const toggleExpanded = (key: string) => setExpandedKey((prev) => (prev === key ? null : key));

  const loadData = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    setSnapshot(null);
    setHistory(null);
    setTransactionsByCategory({});
    try {
      const account = await getDefaultAccount();
      const snap = await getMonthlySnapshot(currentYear, currentMonth, account.currency);
      const [spendingHistory, calendarDayData] = await Promise.all([
        getSpendingHistory(currentYear, currentMonth, snap.currency),
        getCalendarMonthData(currentYear, currentMonth, snap.currency),
      ]);
      if (request !== requestId.current) return;
      const txMap: Record<string, CalendarTransaction[]> = {};
      for (const group of groupTransactionsByCategory(calendarDayData)) {
        txMap[`${group.type}:${group.categoryId}`] = group.transactions;
      }
      setCurrency(snap.currency);
      setSnapshot(snap);
      setHistory(spendingHistory);
      setTransactionsByCategory(txMap);
    } catch (error: unknown) {
      if (request !== requestId.current) return;
      logger.error('Failed to load budget statistics', error);
      setLoadError(true);
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [currentYear, currentMonth]);

  const { openEditor, editor } = useTransactionEditor(loadData);

  const renderCategoryTransactions = (
    type: 'income' | 'expense',
    categoryId: string,
    fallbackTitle: string
  ) => {
    const transactions = transactionsByCategory[`${type}:${categoryId}`] ?? [];
    if (transactions.length === 0) {
      return <Text style={styles.expandedEmptyText}>{t('categoryDetail.empty')}</Text>;
    }
    return (
      <TransactionRows
        transactions={transactions}
        fallbackTitle={fallbackTitle}
        getSubtitle={(tx) => formatDateDisplay(tx.date, locale)}
        onPress={openEditor}
      />
    );
  };

  useFocusEffect(
    useCallback(() => {
      void loadData();
      return () => {
        requestId.current += 1;
      };
    }, [loadData])
  );

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentYear((y) => y - 1);
      setCurrentMonth(12);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentYear((y) => y + 1);
      setCurrentMonth(1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const totalIncome = snapshot?.totalIncome ?? 0;
  const totalExpense = snapshot?.totalExpense ?? 0;
  const netBalance = snapshot?.netBalance ?? 0;

  const spendVsIncomePercent =
    totalIncome > 0 ? Math.min(100, Math.round((totalExpense / totalIncome) * 100)) : 0;

  const expenseChartItems = (snapshot?.expenseCategories || []).map((cat) => ({
    id: cat.categoryId,
    name: getCategoryLabel(t, cat.categoryId, cat.categoryName),
    amount: cat.totalAmount,
    color: cat.categoryColor,
    icon: cat.categoryIcon,
  }));
  const monthLabel = new Intl.DateTimeFormat(localeTag, {
    month: 'long',
    year: 'numeric',
  }).format(new Date(currentYear, currentMonth - 1, 1));

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.eyebrow}>NUVORA</Text>
            <Text style={styles.title}>{t('budgets.pageTitle')}</Text>
          </View>
        </View>

        <View style={styles.segmentControl}>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: activeView === 'overview' }}
            style={[styles.segmentBtn, activeView === 'overview' && styles.segmentBtnActive]}
            onPress={() => setActiveView('overview')}
          >
            <MaterialIcons
              name="bar-chart"
              size={14}
              color={activeView === 'overview' ? Colors.primaryStrong : theme.textSecondary}
            />
            <Text
              style={[styles.segmentLabel, activeView === 'overview' && styles.segmentLabelActive]}
            >
              {t('calendar.viewOverview')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="tab"
            accessibilityState={{ selected: activeView === 'calendar' }}
            style={[styles.segmentBtn, activeView === 'calendar' && styles.segmentBtnActive]}
            onPress={() => setActiveView('calendar')}
          >
            <MaterialIcons
              name="calendar-month"
              size={14}
              color={activeView === 'calendar' ? Colors.primaryStrong : theme.textSecondary}
            />
            <Text
              style={[styles.segmentLabel, activeView === 'calendar' && styles.segmentLabelActive]}
            >
              {t('calendar.viewCalendar')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.monthNav}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('charts.previousMonth')}
            hitSlop={6}
            onPress={handlePrevMonth}
            style={styles.navArrowBtn}
          >
            <MaterialIcons name="chevron-left" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={styles.monthNavTitle}>{monthLabel}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('charts.nextMonth')}
            hitSlop={6}
            onPress={handleNextMonth}
            style={styles.navArrowBtn}
          >
            <MaterialIcons name="chevron-right" size={24} color={theme.text} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {activeView === 'calendar' && (
          <FinancialCalendar
            year={currentYear}
            month={currentMonth}
            currency={currency}
            onSelectMonth={setCurrentMonth}
            onDataChanged={loadData}
          />
        )}

        {activeView === 'overview' && (
          <>
            {loading ? <ActivityIndicator color={Colors.primaryStrong} /> : null}
            {loadError && (
              <TouchableOpacity accessibilityRole="button" onPress={loadData}>
                <Text style={styles.emptyCategoryText}>
                  {t('charts.loadError')} · {t('common.retry')}
                </Text>
              </TouchableOpacity>
            )}
            {!loading && !loadError && (
              <>
                {snapshot && <MonthlyLimitCard snapshot={snapshot} />}
                <Card style={styles.overviewCard}>
                  <View style={styles.overviewHeader}>
                    <Text style={styles.overviewTitle}>{t('budgets.overview')}</Text>
                    {snapshot && snapshot.overLimitCount > 0 && (
                      <View style={styles.overLimitBadge}>
                        <MaterialIcons name="warning" size={13} color={Colors.expense} />
                        <Text style={styles.overLimitBadgeText}>
                          {t('budgets.overLimitCount', { count: snapshot.overLimitCount })}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.metricsRow}>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>{t('budgets.totalIncome')}</Text>
                      <Text style={[styles.metricValue, { color: Colors.income }]}>
                        +{formatMoney(totalIncome, currency)}
                      </Text>
                    </View>
                    <View style={styles.metricDivider} />
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>{t('budgets.totalExpense')}</Text>
                      <Text style={[styles.metricValue, { color: Colors.expense }]}>
                        -{formatMoney(totalExpense, currency)}
                      </Text>
                    </View>
                    <View style={styles.metricDivider} />
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>{t('budgets.netBalance')}</Text>
                      <Text
                        style={[
                          styles.metricValue,
                          { color: netBalance >= 0 ? Colors.primaryDark : Colors.expense },
                        ]}
                      >
                        {netBalance >= 0 ? '+' : ''}
                        {formatMoney(netBalance, currency)}
                      </Text>
                    </View>
                  </View>

                  {totalIncome > 0 && (
                    <View style={styles.overviewProgressSection}>
                      <View style={styles.progressHeaderRow}>
                        <Text style={styles.progressLabel}>{t('budgets.spendIncomeRatio')}</Text>
                        <Text style={styles.progressPercent}>{spendVsIncomePercent}%</Text>
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressBarFill,
                            {
                              width: `${spendVsIncomePercent}%`,
                              backgroundColor:
                                spendVsIncomePercent > 90
                                  ? Colors.expense
                                  : spendVsIncomePercent > 70
                                    ? Colors.warning
                                    : Colors.primaryDark,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  )}
                </Card>

                <CashflowComparisonChart
                  totalIncome={totalIncome}
                  totalExpense={totalExpense}
                  netBalance={netBalance}
                  currency={currency}
                />

                {history && (
                  <>
                    <MonthlyCashflowChart
                      key={`months-${currentYear}-${currentMonth}`}
                      months={history.months}
                      currency={history.currency}
                    />
                    <DailyExpenseChart
                      key={`days-${currentYear}-${currentMonth}`}
                      days={history.days}
                      currency={history.currency}
                    />
                  </>
                )}

                <CategoryBreakdownChart
                  title={t('budgets.breakdownTitle')}
                  totalAmount={totalExpense}
                  currency={currency}
                  items={expenseChartItems}
                  emptyMessage={t('budgets.noExpenseThisMonth')}
                  expandedCategoryId={
                    expandedKey?.startsWith(breakdownPrefix)
                      ? expandedKey.slice(breakdownPrefix.length)
                      : null
                  }
                  onSelectCategory={(category) =>
                    toggleExpanded(`${breakdownPrefix}${category.id}`)
                  }
                  renderExpandedContent={(category) =>
                    renderCategoryTransactions('expense', category.id, category.name)
                  }
                />

                <View style={styles.quickBar}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={[styles.quickBtn, styles.primaryQuickBtn]}
                    onPress={() => router.push('/(modal)/add-transaction')}
                  >
                    <MaterialIcons name="add" size={18} color={Colors.light.text} />
                    <Text style={[styles.quickBtnText, styles.primaryQuickBtnText]}>
                      {t('budgets.newEntry')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.quickBtn}
                    onPress={() =>
                      router.push({
                        pathname: '/(modal)/manage-budget',
                        params: { year: currentYear, month: currentMonth },
                      })
                    }
                  >
                    <MaterialIcons name="tune" size={18} color={Colors.primaryDark} />
                    <Text style={styles.quickBtnText}>{t('budgets.manageLimits')}</Text>
                  </TouchableOpacity>
                </View>

                <StatisticsCategorySections
                  snapshot={snapshot}
                  totalIncome={totalIncome}
                  totalExpense={totalExpense}
                  currency={currency}
                  monthScope={monthScope}
                  expandedKey={expandedKey}
                  onToggleExpanded={toggleExpanded}
                  renderCategoryTransactions={renderCategoryTransactions}
                />
              </>
            )}
          </>
        )}
      </ScrollView>
      {editor}
    </SafeAreaView>
  );
}
