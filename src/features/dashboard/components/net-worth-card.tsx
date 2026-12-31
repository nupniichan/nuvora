import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { BalanceCardScenery } from '@/components/scenery';
import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import {
  BalanceComparison,
  BalanceComparisonPeriod,
} from '@/features/insights/balance-comparison';
import { useLocale } from '@/hooks/use-locale';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatMoney } from '@/shared/money';

import { createDashboardStyles } from '../dashboard.styles';
import { DashboardAssetSummary } from '../hooks/use-dashboard-data';

export interface NetWorthCardProps {
  balanceComparisons: BalanceComparison[];
  balanceLoadError: boolean;
  assetSummary: DashboardAssetSummary | null;
  compact: boolean;
}

export function NetWorthCard({
  balanceComparisons,
  balanceLoadError,
  assetSummary,
  compact,
}: NetWorthCardProps) {
  const { t } = useTranslation();
  const { localeTag } = useLocale();
  const styles = useThemedStyles(createDashboardStyles);
  const router = useRouter();
  const [comparisonPeriod, setComparisonPeriod] = useState<BalanceComparisonPeriod>('month');

  return (
    <Card style={styles.balanceCard}>
      <BalanceCardScenery />
      <View style={styles.balanceTop}>
        <View style={styles.balanceHeading}>
          <MaterialIcons name="account-balance" size={18} color={Colors.primaryStrong} />
          <Text style={styles.balanceLabel}>{t('dashboard.totalAssets')}</Text>
        </View>
      </View>
      {balanceComparisons.map((comparison) => {
        const change = comparison[comparisonPeriod];
        const amount = change.amount;
        const color =
          amount === null || amount === 0
            ? Colors.primaryStrong
            : amount > 0
              ? Colors.income
              : Colors.expense;
        const percent =
          change.percent === null
            ? null
            : new Intl.NumberFormat(localeTag, {
                style: 'percent',
                maximumFractionDigits: 1,
              }).format(Math.abs(change.percent) / 100);
        const changeKey =
          amount !== null && amount > 0
            ? percent === null
              ? 'dashboard.balanceIncreased'
              : 'dashboard.balanceIncreasedWithPercent'
            : percent === null
              ? 'dashboard.balanceDecreased'
              : 'dashboard.balanceDecreasedWithPercent';

        return (
          <View key={comparison.currency} style={styles.balanceCurrencyBlock}>
            <Text style={[styles.balanceAmount, compact && styles.compactBalanceAmount]}>
              {formatMoney(
                comparison.balance +
                  (assetSummary && assetSummary.currency === comparison.currency
                    ? assetSummary.fundsBalance
                    : 0),
                comparison.currency,
                localeTag
              )}
            </Text>
            <View style={styles.balanceChangeRow} accessibilityLiveRegion="polite">
              <MaterialIcons
                name={
                  amount === null
                    ? 'info-outline'
                    : amount > 0
                      ? 'trending-up'
                      : amount < 0
                        ? 'trending-down'
                        : 'remove'
                }
                size={18}
                color={color}
              />
              <Text style={[styles.balanceChangeText, { color }]}>
                {amount === null
                  ? t('dashboard.balanceNoHistory')
                  : amount === 0
                    ? t('dashboard.balanceUnchanged')
                    : t(changeKey, {
                        amount: formatMoney(Math.abs(amount), comparison.currency, localeTag),
                        percent,
                      })}
              </Text>
            </View>
          </View>
        );
      })}
      {balanceComparisons.length === 0 && (
        <Text style={styles.balanceChangeText}>
          {t(balanceLoadError ? 'dashboard.balanceLoadError' : 'common.loading')}
        </Text>
      )}
      {balanceLoadError && balanceComparisons.length > 0 && (
        <Text style={styles.balanceChangeText}>{t('dashboard.balanceLoadError')}</Text>
      )}

      {balanceComparisons.length > 0 && (
        <View style={styles.balanceSplitRow}>
          <View style={styles.balanceSplitItem}>
            <View style={styles.splitIconRow}>
              <MaterialIcons
                name="account-balance-wallet"
                size={14}
                color={Colors.primaryStrong}
              />
              <Text style={styles.balanceSplitLabel}>{t('dashboard.walletBalance')}</Text>
            </View>
            <Text style={styles.balanceSplitValue}>
              {formatMoney(
                assetSummary?.walletBalance ?? balanceComparisons[0]?.balance ?? 0,
                balanceComparisons[0]?.currency || 'VND',
                localeTag
              )}
            </Text>
          </View>

          <View style={styles.balanceSplitDivider} />

          <TouchableOpacity
            style={styles.balanceSplitItem}
            onPress={() =>
              router.navigate({ pathname: '/(main)/transactions', params: { tab: 'funds' } })
            }
            accessibilityRole="button"
            activeOpacity={0.75}
          >
            <View style={styles.splitIconRow}>
              <MaterialIcons name="savings" size={14} color={Colors.primaryStrong} />
              <Text style={styles.balanceSplitLabel}>{t('dashboard.fundsBalance')}</Text>
              <MaterialIcons name="chevron-right" size={14} color={Colors.primaryStrong} />
            </View>
            <Text style={styles.balanceSplitValue}>
              {formatMoney(
                assetSummary?.fundsBalance ?? 0,
                balanceComparisons[0]?.currency || 'VND',
                localeTag
              )}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.balanceComparisonFooter}>
        <Text style={styles.balanceComparisonLabel}>
          {t(
            comparisonPeriod === 'month' ? 'dashboard.balanceVsMonth' : 'dashboard.balanceVsYear'
          )}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t(
            comparisonPeriod === 'month' ? 'dashboard.switchToYear' : 'dashboard.switchToMonth'
          )}
          onPress={() => setComparisonPeriod((period) => (period === 'month' ? 'year' : 'month'))}
          activeOpacity={0.75}
          style={styles.balanceSwitch}
        >
          <MaterialIcons name="swap-horiz" size={18} color={Colors.primaryStrong} />
          <Text style={styles.balanceSwitchText}>
            {t(
              comparisonPeriod === 'month' ? 'dashboard.previousMonth' : 'dashboard.previousYear'
            )}
          </Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}
