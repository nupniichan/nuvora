import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { FundRow, TransactionRow } from '@/database/types';
import { getAllAccounts, getDefaultAccount } from '@/features/accounts/account-queries';
import { getMonthlySnapshot, MonthlySnapshot } from '@/features/budgets/budget-queries';
import { getAllFunds } from '@/features/funds/fund-queries';
import { FinancialGoalWithProgress, getAllGoals } from '@/features/goals/financial-goals';
import { BalanceComparison } from '@/features/insights/balance-comparison';
import { getBalanceComparisons } from '@/features/insights/balance-comparison-query';
import { CalendarTransaction, getCalendarMonthData } from '@/features/insights/calendar-data';
import { groupTransactionsByCategory } from '@/features/insights/category-transactions';
import { getSpendingHistory, SpendingHistory } from '@/features/insights/insight-data';
import { calculateDueOccurrences } from '@/features/recurring/recurring-engine';
import {
  getAllRecurringRules,
  getPendingOccurrences,
  PendingOccurrenceWithRule,
  processRecurringCatchUp,
} from '@/features/recurring/recurring-queries';
import { getTransactions } from '@/features/transactions/transaction-queries';
import {
  BackupReminderStatus,
  checkBackupReminderStatus,
  dismissBackupReminder,
} from '@/services/backup/backup-reminder';
import { formatDateISO } from '@/shared/date-utils';
import { logger } from '@/shared/logger';

export interface DashboardAssetSummary {
  totalAssets: number;
  walletBalance: number;
  fundsBalance: number;
  currency: string;
}

export interface UpcomingForecastItem {
  ruleId: string;
  ruleName: string;
  type: string;
  amount: number;
  currency: string;
  date: string;
}

export interface DashboardState {
  balanceComparisons: BalanceComparison[];
  balanceLoadError: boolean;
  recentTransactions: TransactionRow[];
  snapshot: MonthlySnapshot | null;
  history: SpendingHistory | null;
  activeGoals: FinancialGoalWithProgress[];
  pendingOccurrences: PendingOccurrenceWithRule[];
  upcomingForecast: UpcomingForecastItem[];
  backupReminderStatus: BackupReminderStatus | null;
  funds: FundRow[];
  assetSummary: DashboardAssetSummary | null;
  expenseTransactionsByCategory: Record<string, CalendarTransaction[]>;
}

const INITIAL_DASHBOARD_STATE: DashboardState = {
  balanceComparisons: [],
  balanceLoadError: false,
  recentTransactions: [],
  snapshot: null,
  history: null,
  activeGoals: [],
  pendingOccurrences: [],
  upcomingForecast: [],
  backupReminderStatus: null,
  funds: [],
  assetSummary: null,
  expenseTransactionsByCategory: {},
};

export function useDashboardData() {
  const [dashboardState, setDashboardState] = useState<DashboardState>(INITIAL_DASHBOARD_STATE);
  const [refreshing, setRefreshing] = useState(false);
  const requestIdRef = useRef(0);

  const loadData = useCallback(async () => {
    const request = ++requestIdRef.current;
    try {
      await processRecurringCatchUp();
      if (request !== requestIdRef.current) return;

      const defaultAccount = await getDefaultAccount();
      if (!defaultAccount || request !== requestIdRef.current) {
        return;
      }

      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;

      const [
        comparisonResult,
        allFunds,
        transactions,
        monthlySnapshot,
        spendingHistory,
        calendarDayData,
        pendingOccurrences,
        rules,
        backupReminderStatus,
      ] = await Promise.all([
        getAllAccounts().then((accounts) => getBalanceComparisons(accounts, now))
          .then((comparisons) => ({ comparisons, failed: false }))
          .catch((error: unknown) => {
            logger.error('Failed to load balance comparisons', error);
            return { comparisons: [] as BalanceComparison[], failed: true };
          }),
        getAllFunds(false),
        getTransactions({ limit: 5 }),
        getMonthlySnapshot(year, month, defaultAccount.currency),
        getSpendingHistory(year, month, defaultAccount.currency),
        getCalendarMonthData(year, month, defaultAccount.currency),
        getPendingOccurrences(),
        getAllRecurringRules(),
        checkBackupReminderStatus().catch((error: unknown) => {
          logger.warn('Failed to check backup reminder status', error);
          return null;
        }),
      ]);
      if (request !== requestIdRef.current) return;

      const fundsBalance = allFunds.reduce((sum, fund) =>
        fund.currency === defaultAccount.currency ? sum + (Number(fund.balance) || 0) : sum, 0);
      const walletBalance = Number(defaultAccount.balance) || 0;
      const assetSummary: DashboardAssetSummary = {
        totalAssets: walletBalance + fundsBalance,
        walletBalance,
        fundsBalance,
        currency: defaultAccount.currency || 'VND',
      };

      const balanceComparisons = comparisonResult.comparisons;
      const balanceLoadError = comparisonResult.failed;

      const defaultCurrencyBalance =
        balanceComparisons.find((comparison) => comparison.currency === defaultAccount.currency)
          ?.balance ?? walletBalance;

      const activeGoals = await getAllGoals('active', {
        accountId: defaultAccount.id,
        currency: defaultAccount.currency,
        balance: defaultCurrencyBalance,
      });
      if (request !== requestIdRef.current) return;

      const expenseTransactionsByCategory: Record<string, CalendarTransaction[]> = {};
      for (const group of groupTransactionsByCategory(calendarDayData)) {
        if (group.type === 'expense') {
          expenseTransactionsByCategory[group.categoryId] = group.transactions;
        }
      }

      const today = formatDateISO(now);
      const nextWeek = new Date(now);
      nextWeek.setDate(nextWeek.getDate() + 7);
      const toDate = formatDateISO(nextWeek);
      const forecast: UpcomingForecastItem[] = [];

      for (const rule of rules) {
        if (!rule.is_active) continue;
        const due = calculateDueOccurrences(rule, today, toDate);
        for (const date of due) {
          forecast.push({
            ruleId: rule.id,
            ruleName: rule.name,
            type: rule.type,
            amount: rule.amount,
            currency: rule.currency,
            date,
          });
        }
      }
      forecast.sort((a, b) => a.date.localeCompare(b.date));

      setDashboardState({
        balanceComparisons,
        balanceLoadError,
        recentTransactions: transactions,
        snapshot: monthlySnapshot,
        history: spendingHistory,
        activeGoals,
        pendingOccurrences,
        upcomingForecast: forecast.slice(0, 3),
        backupReminderStatus,
        funds: allFunds,
        assetSummary,
        expenseTransactionsByCategory,
      });
    } catch (error: unknown) {
      if (request !== requestIdRef.current) return;
      logger.error('Failed to load dashboard data', error);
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

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  const dismissReminder = useCallback(async () => {
    try {
      await dismissBackupReminder();
      setDashboardState((prev) => ({
        ...prev,
        backupReminderStatus: null,
      }));
    } catch (error: unknown) {
      logger.error('Failed to dismiss backup reminder', error);
    }
  }, []);

  return {
    ...dashboardState,
    refreshing,
    loadData,
    onRefresh,
    dismissReminder,
  };
}
