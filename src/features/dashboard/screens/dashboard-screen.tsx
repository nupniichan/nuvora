import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackupReminderCard } from '@/components/backup/backup-reminder-card';
import { Card } from '@/components/ui/card';
import { CategoryBreakdownChart } from '@/components/ui/charts';
import { DailyExpenseChart } from '@/components/ui/insight-charts';
import { MonthlyLimitCard } from '@/components/ui/monthly-limit-card';
import { useTransactionEditor } from '@/components/ui/transaction-edit-modal';
import { TransactionRows } from '@/components/ui/transaction-rows';
import { Colors } from '@/constants/theme';
import { withMonthlyLimitConfirmation } from '@/features/budgets/confirm-monthly-limit';
import { getCategoryLabel } from '@/features/insights/category-transactions';
import { confirmOccurrence, skipOccurrence } from '@/features/recurring/recurring-queries';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatDateDisplay } from '@/shared/date-utils';
import { alertMessage } from '@/shared/dialog';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';

import { DashboardQuickActions } from '../components/dashboard-quick-actions';
import { NetWorthCard } from '../components/net-worth-card';
import { PendingRecurringSection } from '../components/pending-recurring-section';
import { RecentTransactionsCard } from '../components/recent-transactions-card';
import { UpcomingForecastCard } from '../components/upcoming-forecast-card';
import { createDashboardStyles } from '../dashboard.styles';
import { useDashboardData } from '../hooks/use-dashboard-data';

export default function DashboardScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createDashboardStyles);
  const { locale, localeTag } = useLocale();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < 380;

  const {
    balanceComparisons,
    balanceLoadError,
    recentTransactions,
    snapshot,
    history,
    activeGoals,
    pendingOccurrences,
    upcomingForecast,
    backupReminderStatus,
    funds,
    assetSummary,
    expenseTransactionsByCategory,
    refreshing,
    loadData,
    onRefresh,
    dismissReminder,
  } = useDashboardData();

  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>(null);
  const { openEditor, editor } = useTransactionEditor(loadData);

  const handleConfirmOccurrence = async (occurrenceId: string) => {
    try {
      const saved = await withMonthlyLimitConfirmation(
        (monthlyLimitApproval) => confirmOccurrence(occurrenceId, monthlyLimitApproval),
        t
      );
      if (!saved) return;
      await loadData();
    } catch (e: unknown) {
      alertMessage(t('common.error'), e instanceof Error ? e.message : t('common.error'));
    }
  };

  const handleSkipOccurrence = async (occurrenceId: string) => {
    try {
      await skipOccurrence(occurrenceId);
      await loadData();
    } catch (e: unknown) {
      alertMessage(t('common.error'), e instanceof Error ? e.message : t('common.error'));
    }
  };

  const handleBackupPress = () => {
    router.push('/(modal)/backup-restore');
  };

  const monthLabel = new Intl.DateTimeFormat(localeTag, {
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primaryDark}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.brandInfo}>
            <Text style={styles.greeting}>Nuvora</Text>
            <Text style={styles.headerSubtitle}>{t('dashboard.greeting')}</Text>
          </View>
          <TouchableOpacity
            style={styles.profileBadge}
            accessibilityRole="button"
            accessibilityLabel={t('settings.title')}
            onPress={() => router.push('/(main)/more')}
          >
            <MaterialIcons name="settings" size={20} color={theme.text} />
          </TouchableOpacity>
        </View>

        {backupReminderStatus?.isDue && (
          <BackupReminderCard
            status={backupReminderStatus}
            onBackupPress={handleBackupPress}
            onDismissPress={dismissReminder}
          />
        )}

        <NetWorthCard
          balanceComparisons={balanceComparisons}
          balanceLoadError={balanceLoadError}
          assetSummary={assetSummary}
          compact={compact}
        />

        <DashboardQuickActions compact={compact} />

        <PendingRecurringSection
          occurrences={pendingOccurrences}
          onConfirm={handleConfirmOccurrence}
          onSkip={handleSkipOccurrence}
        />

        {snapshot && <MonthlyLimitCard snapshot={snapshot} />}

        {snapshot && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeading}>
                <Text style={styles.sectionTitle}>{t('dashboard.thisMonth')}</Text>
                <Text style={styles.sectionSubtitle}>{monthLabel}</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push('/(main)/budgets')}
              >
                <Text style={styles.seeAll}>{t('dashboard.details')} →</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.flowCards, compact && styles.compactFlowCards]}>
              {(
                [
                  {
                    label: t('transactions.income'),
                    amount: snapshot.totalIncome,
                    icon: 'south-west',
                    color: Colors.income,
                    sign: '+',
                  },
                  {
                    label: t('transactions.expense'),
                    amount: snapshot.totalExpense,
                    icon: 'north-east',
                    color: Colors.expense,
                    sign: '-',
                  },
                ] as const
              ).map((metric) => (
                <Card
                  key={metric.label}
                  style={[styles.flowCard, compact && styles.compactFlowCard]}
                >
                  <View style={styles.flowHeading}>
                    <View style={styles.flowIcon}>
                      <MaterialIcons name={metric.icon} size={18} color={theme.textSecondary} />
                    </View>
                    <Text style={styles.flowLabel}>{metric.label}</Text>
                  </View>
                  <Text
                    style={[
                      styles.flowAmount,
                      compact && styles.compactFlowAmount,
                      { color: metric.color },
                    ]}
                  >
                    {metric.sign}
                    {formatMoney(metric.amount, snapshot.currency)}
                  </Text>
                </Card>
              ))}
            </View>

            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.9}
              onPress={() => router.push('/(main)/budgets')}
            >
              <Card style={styles.budgetCard}>
                <View style={styles.budgetRow}>
                  <Text style={styles.budgetName}>
                    {t(snapshot.netBalance >= 0 ? 'dashboard.surplus' : 'dashboard.deficit', {
                      amount: formatMoney(Math.abs(snapshot.netBalance), snapshot.currency),
                    })}
                  </Text>
                  {snapshot.overLimitCount > 0 ? (
                    <View style={styles.overLimitBadgeSmall}>
                      <MaterialIcons name="warning" size={12} color={Colors.expense} />
                      <Text style={styles.overLimitBadgeSmallText}>
                        {t('dashboard.overCount', { count: snapshot.overLimitCount })}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.budgetPct, styles.incomeText]}>
                      {t('dashboard.balanced')}
                    </Text>
                  )}
                </View>
              </Card>
            </TouchableOpacity>

            {history && (
              <DailyExpenseChart
                key={`${snapshot.year}-${snapshot.month}`}
                days={history.days}
                currency={history.currency}
              />
            )}

            {snapshot.totalExpense > 0 && (
              <CategoryBreakdownChart
                title={t('dashboard.monthlyBreakdown')}
                totalAmount={snapshot.totalExpense}
                currency={snapshot.currency}
                items={(snapshot.expenseCategories || []).map((category) => ({
                  id: category.categoryId,
                  name: getCategoryLabel(t, category.categoryId, category.categoryName),
                  amount: category.totalAmount,
                  color: category.categoryColor,
                  icon: category.categoryIcon,
                }))}
                onSelectCategory={(category) =>
                  setExpandedCategoryId((prev) => (prev === category.id ? null : category.id))
                }
                expandedCategoryId={expandedCategoryId}
                renderExpandedContent={(category) => {
                  const transactions = expenseTransactionsByCategory[category.id] ?? [];
                  if (transactions.length === 0) {
                    return (
                      <Text style={styles.expandedEmptyText}>{t('categoryDetail.empty')}</Text>
                    );
                  }
                  return (
                    <TransactionRows
                      transactions={transactions}
                      fallbackTitle={category.name}
                      getSubtitle={(tx) => formatDateDisplay(tx.date, locale)}
                      onPress={openEditor}
                    />
                  );
                }}
              />
            )}
          </View>
        )}

        {/* Funds Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>{t('dashboard.myFunds')}</Text>
              <Text style={styles.sectionSubtitle}>
                {t('funds.fundsCount', { count: funds.length })}
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() =>
                router.navigate({ pathname: '/(main)/transactions', params: { tab: 'funds' } })
              }
            >
              <Text style={styles.seeAll}>{t('dashboard.details')} →</Text>
            </TouchableOpacity>
          </View>

          {funds.length === 0 ? (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.85}
              onPress={() =>
                router.navigate({ pathname: '/(main)/transactions', params: { tab: 'funds' } })
              }
            >
              <Card variant="flat" style={styles.fundPrompt}>
                <View style={styles.fundPromptIcon}>
                  <MaterialIcons name="savings" size={28} color={Colors.primaryStrong} />
                </View>
                <View style={styles.fundDashInfo}>
                  <Text style={styles.fundPromptTitle}>{t('funds.emptyTitle')}</Text>
                  <Text style={styles.fundPromptDescription}>{t('funds.emptyDescription')}</Text>
                </View>
                <MaterialIcons name="arrow-forward" size={20} color={Colors.primaryStrong} />
              </Card>
            </TouchableOpacity>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.fundsScroll}
            >
              {funds.map((fund) => {
                const hasTarget = fund.target_amount !== null && fund.target_amount > 0;
                const pct = hasTarget
                  ? Math.min(100, Math.floor((fund.balance / fund.target_amount!) * 100))
                  : null;
                return (
                  <TouchableOpacity
                    key={fund.id}
                    accessibilityRole="button"
                    activeOpacity={0.85}
                    onPress={() =>
                      router.navigate({
                        pathname: '/(main)/transactions',
                        params: { tab: 'funds' },
                      })
                    }
                  >
                    <Card style={styles.dashFundCard}>
                      <View style={styles.dashFundTop}>
                        <View
                          style={[
                            styles.dashFundIconBadge,
                            { backgroundColor: fund.color || Colors.primaryDark },
                          ]}
                        >
                          <MaterialIcons
                            name={resolveMaterialIcon(fund.icon, 'savings')}
                            size={18}
                            color="#FFF"
                          />
                        </View>
                        <Text style={styles.dashFundName} numberOfLines={1}>
                          {fund.name}
                        </Text>
                      </View>
                      <Text style={styles.dashFundBalance}>
                        {formatMoney(fund.balance, fund.currency, localeTag)}
                      </Text>
                      {pct !== null ? (
                        <View style={styles.dashFundProgress}>
                          <View style={styles.dashFundBarBg}>
                            <View
                              style={[
                                styles.dashFundBarFill,
                                {
                                  width: `${pct}%`,
                                  backgroundColor:
                                    pct >= 100 ? Colors.income : fund.color || Colors.primaryDark,
                                },
                              ]}
                            />
                          </View>
                          <Text style={styles.dashFundPct}>{pct}%</Text>
                        </View>
                      ) : (
                        <Text style={styles.dashFundNoTarget}>{t('funds.noTarget')}</Text>
                      )}
                    </Card>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {activeGoals.length === 0 ? (
          <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.85}
            onPress={() =>
              router.navigate({ pathname: '/(main)/transactions', params: { tab: 'goals' } })
            }
          >
            <Card variant="flat" style={styles.goalPrompt}>
              <View style={styles.goalPromptIcon}>
                <MaterialIcons name="savings" size={28} color={Colors.primaryStrong} />
              </View>
              <View style={styles.goalDashInfo}>
                <Text style={styles.goalPromptTitle}>{t('dashboard.goalPromptTitle')}</Text>
                <Text style={styles.goalPromptDescription}>
                  {t('dashboard.goalPromptDescription')}
                </Text>
              </View>
              <MaterialIcons name="arrow-forward" size={20} color={Colors.primaryStrong} />
            </Card>
          </TouchableOpacity>
        ) : (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t('dashboard.goals')}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() =>
                  router.navigate({ pathname: '/(main)/transactions', params: { tab: 'goals' } })
                }
              >
                <Text style={styles.seeAll}>{t('dashboard.seeAll')} →</Text>
              </TouchableOpacity>
            </View>

            {activeGoals.map((goal) => (
              <TouchableOpacity
                key={goal.id}
                accessibilityRole="button"
                activeOpacity={0.8}
                onPress={() =>
                  router.navigate({ pathname: '/(main)/transactions', params: { tab: 'goals' } })
                }
              >
                <Card style={styles.goalDashCard}>
                  <View style={styles.goalDashRow}>
                    <View
                      style={[
                        styles.goalDashIcon,
                        { backgroundColor: theme.backgroundElement },
                      ]}
                    >
                      <MaterialIcons
                        name={resolveMaterialIcon(goal.icon, 'flag')}
                        size={16}
                        color={goal.color || Colors.primaryDark}
                      />
                    </View>
                    <View style={styles.goalDashInfo}>
                      <Text style={styles.goalDashName}>{goal.name}</Text>
                      <Text style={styles.goalDashAmounts}>
                        {formatMoney(goal.current_amount, goal.currency)} /{' '}
                        {formatMoney(goal.target_amount, goal.currency)}
                      </Text>
                    </View>
                    <Text style={styles.goalDashPct}>{goal.percentage}%</Text>
                  </View>
                  <View style={styles.progressBarTrack}>
                    <View
                      style={[
                        styles.progressBarFill,
                        {
                          width: `${Math.max(0, Math.min(100, goal.percentage))}%`,
                          backgroundColor: Colors.primaryDark,
                        },
                      ]}
                    />
                  </View>
                </Card>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <UpcomingForecastCard items={upcomingForecast} />

        <RecentTransactionsCard
          transactions={recentTransactions}
          onEditTransaction={openEditor}
        />
      </ScrollView>
      {editor}
    </SafeAreaView>
  );
}
