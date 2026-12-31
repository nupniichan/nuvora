import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { CalendarTransaction } from '@/features/insights/calendar-data';
import { isEditableTransaction } from '@/features/transactions/transaction-queries';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/shared/money';

interface Props {
  transactions: CalendarTransaction[];
  fallbackTitle: string;
  getSubtitle: (transaction: CalendarTransaction) => string;
  onPress: (id: string) => void;
}

export function TransactionRows({ transactions, fallbackTitle, getSubtitle, onPress }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();

  return transactions.map((transaction, index) => {
    const editable = isEditableTransaction(transaction);
    const isIncome = transaction.type === 'income';
    return (
      <TouchableOpacity
        key={transaction.id}
        accessibilityRole="button"
        accessibilityHint={editable ? t('transactions.tapToEdit') : undefined}
        disabled={!editable}
        activeOpacity={0.75}
        onPress={() => onPress(transaction.id)}
        style={[styles.row, index > 0 && { borderTopWidth: 1, borderTopColor: theme.backgroundElement }]}
      >
        <View style={styles.info}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
            {transaction.note || fallbackTitle}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{getSubtitle(transaction)}</Text>
        </View>
        <Text style={[styles.amount, { color: isIncome ? Colors.income : Colors.expense }]}>
          {isIncome ? '+' : '-'}{formatMoney(transaction.amount, transaction.currency)}
        </Text>
        <MaterialIcons
          name={editable ? 'chevron-right' : 'lock-outline'}
          size={18}
          color={theme.textSecondary}
        />
      </TouchableOpacity>
    );
  });
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingVertical: 8 },
  info: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: '600' },
  subtitle: { fontSize: 12 },
  amount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
