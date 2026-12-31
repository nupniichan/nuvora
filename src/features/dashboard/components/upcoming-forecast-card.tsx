import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatMoney } from '@/shared/money';

import { createDashboardStyles } from '../dashboard.styles';
import { UpcomingForecastItem } from '../hooks/use-dashboard-data';

export interface UpcomingForecastCardProps {
  items: UpcomingForecastItem[];
}

export function UpcomingForecastCard({ items }: UpcomingForecastCardProps) {
  const { t } = useTranslation();
  const styles = useThemedStyles(createDashboardStyles);

  if (items.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('dashboard.upcoming')}</Text>
        <View style={styles.plannedBadge}>
          <Text style={styles.plannedBadgeText}>{t('dashboard.planned')}</Text>
        </View>
      </View>

      <Card style={styles.forecastCard}>
        {items.map((item, index) => (
          <View
            key={`${item.ruleId}_${item.date}`}
            style={[
              styles.forecastItem,
              index < items.length - 1 && styles.forecastBorder,
            ]}
          >
            <View style={styles.forecastDateBox}>
              <MaterialIcons name="event" size={16} color={Colors.primaryDark} />
              <Text style={styles.forecastDate}>{item.date.slice(5)}</Text>
            </View>
            <View style={styles.forecastDetails}>
              <Text style={styles.forecastName}>{item.ruleName}</Text>
            </View>
            <Text
              style={[
                styles.forecastAmount,
                item.type === 'income' ? styles.incomeText : styles.expenseText,
              ]}
            >
              {item.type === 'income' ? '+' : '-'}
              {formatMoney(item.amount, item.currency)}
            </Text>
          </View>
        ))}
      </Card>
    </View>
  );
}
