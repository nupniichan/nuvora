import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { MonthlySnapshot } from '@/features/budgets/budget-queries';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/shared/money';
import { Card } from './card';
import { createMonthlyLimitCardStyles } from './monthly-limit-card.styles';

export function MonthlyLimitCard({ snapshot }: { snapshot: MonthlySnapshot }) {
  const theme = useTheme();
  const styles = createMonthlyLimitCardStyles(theme);
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage === 'en' ? 'en-US' : 'vi-VN';
  const router = useRouter();
  const { monthlyLimit: limit, totalExpense: spent, currency, year, month } = snapshot;
  const over = limit !== null && spent > limit;
  const color = over ? Colors.expense : Colors.primaryDark;

  return (
    <Card style={styles.card}>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/(modal)/manage-budget', params: { year, month } })}
        style={styles.row}
      >
        <Text style={styles.title}>{t('budgets.totalMonthlyLimit')}</Text>
        <MaterialIcons name="tune" size={22} color={Colors.primaryDark} />
      </TouchableOpacity>
      {limit === null ? (
        <Text style={styles.detail}>{t('monthlyLimit.notSet')}</Text>
      ) : (
        <>
          <Text style={[styles.amount, over && styles.detailOver]}>
            {formatMoney(spent, currency, locale)} / {formatMoney(limit, currency, locale)}
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.min(100, Math.round((spent / limit) * 100)) }}
            style={styles.track}
          >
            <View
              style={[
                styles.fill,
                { width: `${Math.min(100, (spent / limit) * 100)}%`, backgroundColor: color },
              ]}
            />
          </View>
          <Text style={[styles.detail, over && styles.detailOver]}>
            {t(over ? 'monthlyLimit.over' : 'monthlyLimit.remaining', {
              amount: formatMoney(Math.abs(limit - spent), currency, locale),
            })}
          </Text>
        </>
      )}
    </Card>
  );
}
