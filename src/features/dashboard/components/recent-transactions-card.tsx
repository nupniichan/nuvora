import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { TransactionRow } from '@/database/types';
import { isEditableTransaction } from '@/features/transactions/transaction-queries';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatDateDisplay } from '@/shared/date-utils';
import { formatMoney } from '@/shared/money';

import { createDashboardStyles } from '../dashboard.styles';

export interface RecentTransactionsCardProps {
  transactions: TransactionRow[];
  onEditTransaction: (transactionId: string) => void;
}

export function RecentTransactionsCard({
  transactions,
  onEditTransaction,
}: RecentTransactionsCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createDashboardStyles);
  const { locale } = useLocale();
  const router = useRouter();

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('dashboard.recentTransactions')}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() =>
            router.navigate({
              pathname: '/(main)/transactions',
              params: { tab: 'transactions' },
            })
          }
        >
          <Text style={styles.seeAll}>{t('dashboard.seeAll')} →</Text>
        </TouchableOpacity>
      </View>

      {transactions.length > 0 ? (
        <Card style={styles.txList}>
          {transactions.map((transaction) => (
            <TouchableOpacity
              key={transaction.id}
              accessibilityRole="button"
              accessibilityHint={
                isEditableTransaction(transaction) ? t('transactions.tapToEdit') : undefined
              }
              activeOpacity={0.75}
              disabled={!isEditableTransaction(transaction)}
              onPress={() => onEditTransaction(transaction.id)}
              style={styles.txItem}
            >
              <View style={styles.txIconBadge}>
                <MaterialIcons
                  name={
                    transaction.type === 'income'
                      ? 'trending-up'
                      : transaction.type === 'expense'
                        ? 'trending-down'
                        : 'swap-horiz'
                  }
                  size={20}
                  color={theme.textSecondary}
                />
              </View>
              <View style={styles.txInfo}>
                <Text style={styles.txNote} numberOfLines={1}>
                  {transaction.note || t(`transactions.${transaction.type}`)}
                </Text>
                <Text style={styles.txDate}>
                  {formatDateDisplay(transaction.date, locale)}
                </Text>
              </View>
              <Text
                style={[
                  styles.txAmount,
                  transaction.type === 'income'
                    ? styles.incomeText
                    : transaction.type === 'expense'
                      ? styles.expenseText
                      : styles.transferText,
                ]}
              >
                {transaction.type === 'income'
                  ? '+'
                  : transaction.type === 'expense'
                    ? '-'
                    : ''}
                {formatMoney(transaction.amount, transaction.currency)}
              </Text>
            </TouchableOpacity>
          ))}
        </Card>
      ) : (
        <EmptyState
          icon="receipt-long"
          title={t('transactions.noTransactions')}
          description={t('dashboard.firstEntryDescription')}
          actionLabel={t('dashboard.firstEntry')}
          onAction={() => router.push('/(modal)/add-transaction')}
        />
      )}
    </View>
  );
}
