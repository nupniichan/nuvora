import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { PendingOccurrenceWithRule } from '@/features/recurring/recurring-queries';
import { useLocale } from '@/hooks/use-locale';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatDateDisplay } from '@/shared/date-utils';
import { formatMoney } from '@/shared/money';

import { createDashboardStyles } from '../dashboard.styles';

export interface PendingRecurringSectionProps {
  occurrences: PendingOccurrenceWithRule[];
  onConfirm: (occurrenceId: string) => void;
  onSkip: (occurrenceId: string) => void;
}

export function PendingRecurringSection({
  occurrences,
  onConfirm,
  onSkip,
}: PendingRecurringSectionProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const styles = useThemedStyles(createDashboardStyles);

  if (occurrences.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.pendingHeaderRow}>
          <MaterialIcons name="notifications-active" size={18} color={Colors.primaryStrong} />
          <Text style={styles.sectionTitle}>
            {t('dashboard.pendingCount', { count: occurrences.length })}
          </Text>
        </View>
      </View>

      {occurrences.map((item) => (
        <Card key={item.id} style={styles.pendingCard}>
          <View style={styles.pendingTop}>
            <View style={styles.pendingDetails}>
              <Text style={styles.pendingRuleName}>{item.rule_name}</Text>
              <Text style={styles.pendingDate}>
                {t('dashboard.dueOn', {
                  date: formatDateDisplay(item.scheduled_date, locale),
                })}
              </Text>
            </View>
            <Text
              style={[
                styles.pendingAmount,
                item.rule_type === 'income' ? styles.incomeText : styles.expenseText,
              ]}
            >
              {item.rule_type === 'income' ? '+' : '-'}
              {formatMoney(item.rule_amount, item.rule_currency)}
            </Text>
          </View>

          <View style={styles.pendingActions}>
            <TouchableOpacity
              accessibilityRole="button"
              style={[styles.pendingBtn, styles.skipBtn]}
              onPress={() => onSkip(item.id)}
            >
              <Text style={styles.skipBtnText}>{t('dashboard.skip')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              style={[styles.pendingBtn, styles.confirmBtn]}
              onPress={() => onConfirm(item.id)}
            >
              <MaterialIcons name="check" size={16} color={Colors.primaryStrong} />
              <Text style={styles.confirmBtnText}>{t('dashboard.post')}</Text>
            </TouchableOpacity>
          </View>
        </Card>
      ))}
    </View>
  );
}
