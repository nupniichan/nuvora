import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { TransactionRow } from '@/database/types';
import { CategoryWithGroup } from '@/features/categories/category-queries';
import { isEditableTransaction } from '@/features/transactions/transaction-queries';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatDateDisplay } from '@/shared/date-utils';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';

import { createTransactionsStyles } from '../transactions.styles';

export interface TransactionCardProps {
  item: TransactionRow;
  category?: CategoryWithGroup;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}

export const TransactionCard = React.memo(function TransactionCard({
  item,
  category,
  onEdit,
  onDelete,
}: TransactionCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createTransactionsStyles);
  const { locale } = useLocale();

  const isIncome = item.type === 'income';
  const isExpense = item.type === 'expense';
  const editable = isEditableTransaction(item);
  const fallbackIcon = isIncome ? 'trending-up' : isExpense ? 'trending-down' : 'swap-horiz';

  return (
    <TouchableOpacity
      onPress={() => onEdit(item.id)}
      disabled={!editable}
      activeOpacity={0.8}
    >
      <Card style={styles.txCard}>
        <View style={styles.txRow}>
          <View style={styles.txIconBadge}>
            <MaterialIcons
              name={resolveMaterialIcon(category?.icon, fallbackIcon)}
              size={20}
              color={category?.color || theme.textSecondary}
            />
          </View>

          <View style={styles.txInfo}>
            <Text style={styles.txNote} numberOfLines={1}>
              {item.note || category?.name || t(`transactions.${item.type}`)}
            </Text>
            <Text style={styles.txDate} numberOfLines={2}>
              {category?.name ? `${category.name} • ` : ''}
              {formatDateDisplay(item.date, locale)}
            </Text>
          </View>
        </View>
        <View style={styles.txFooter}>
          <Text
            style={[
              styles.txAmount,
              isIncome
                ? styles.incomeText
                : isExpense
                  ? styles.expenseText
                  : styles.transferText,
            ]}
          >
            {isIncome ? '+' : isExpense ? '-' : ''}
            {formatMoney(item.amount, item.currency)}
          </Text>

          <View style={styles.quickActions}>
            {editable && (
              <TouchableOpacity
                style={styles.actionIconBtn}
                accessibilityRole="button"
                accessibilityLabel={t('common.edit')}
                onPress={() => onEdit(item.id)}
              >
                <MaterialIcons name="edit" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.actionIconBtn}
              accessibilityRole="button"
              accessibilityLabel={t('common.delete')}
              onPress={() => onDelete(item.id)}
            >
              <MaterialIcons name="delete-outline" size={18} color={Colors.expense} />
            </TouchableOpacity>
          </View>
        </View>
      </Card>
    </TouchableOpacity>
  );
});

export interface TransactionMonthHeaderProps {
  isFirst: boolean;
  label: string;
}

export const TransactionMonthHeader = React.memo(function TransactionMonthHeader({
  isFirst,
  label,
}: TransactionMonthHeaderProps) {
  const styles = useThemedStyles(createTransactionsStyles);

  return (
    <View style={[styles.monthSectionHeader, isFirst && styles.monthSectionHeaderFirst]}>
      <Text style={styles.monthSectionTitle}>{label}</Text>
    </View>
  );
});
