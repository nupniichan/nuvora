import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { CalendarTransaction } from '@/features/insights/calendar-data';
import { isEditableTransaction } from '@/features/transactions/transaction-queries';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatMoney } from '@/shared/money';
import { createTransactionRowsStyles } from './transaction-rows.styles';

interface Props {
  transactions: CalendarTransaction[];
  fallbackTitle: string;
  getSubtitle: (transaction: CalendarTransaction) => string;
  onPress: (id: string) => void;
}

export function TransactionRows({ transactions, fallbackTitle, getSubtitle, onPress }: Props) {
  const theme = useTheme();
  const styles = useThemedStyles(createTransactionRowsStyles);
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
        style={[styles.row, index > 0 && styles.rowDivider]}
      >
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>
            {transaction.note || fallbackTitle}
          </Text>
          <Text style={styles.subtitle}>{getSubtitle(transaction)}</Text>
        </View>
        <Text style={[styles.amount, { color: isIncome ? Colors.income : Colors.expense }]}>
          {isIncome ? '+' : '-'}
          {formatMoney(transaction.amount, transaction.currency)}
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
