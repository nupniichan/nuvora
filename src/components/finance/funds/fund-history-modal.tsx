import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { FundRow, TransactionRow } from '@/database/types';
import { getFundTransactions } from '@/features/funds/fund-queries';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatDateDisplay } from '@/shared/date-utils';
import { logger } from '@/shared/logger';
import { formatMoney } from '@/shared/money';
import { createFundsManagerStyles } from '../funds-manager.styles';

export interface FundHistoryModalProps {
  visible: boolean;
  historyFund: FundRow | null;
  onClose: () => void;
}

export function FundHistoryModal(props: FundHistoryModalProps) {
  return props.visible ? <FundHistoryContent key={props.historyFund?.id} {...props} /> : null;
}

function FundHistoryContent({
  visible,
  historyFund,
  onClose,
}: FundHistoryModalProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { locale, localeTag } = useLocale();
  const styles = useThemedStyles(createFundsManagerStyles);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const fundId = historyFund?.id;

  useEffect(() => {
    if (!visible || !fundId) return;
    let cancelled = false;
    getFundTransactions(fundId)
      .then((items) => {
        if (!cancelled) setTransactions(items);
      })
      .catch((error: unknown) => {
        logger.warn('Failed to load fund history', error);
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fundId, visible]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.modalRoot} edges={['top', 'left', 'right']}>
        <View style={styles.modalHeader}>
          <View>
            <Text style={styles.modalTitle}>{historyFund?.name}</Text>
            <Text style={styles.modalSubtitle}>{t('funds.transactions')}</Text>
          </View>
          <TouchableOpacity
            hitSlop={8}
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <MaterialIcons name="close" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
          {loading ? (
            <Text style={styles.emptyDesc}>{t('common.loading')}</Text>
          ) : loadError ? (
            <Text style={styles.emptyDesc} accessibilityRole="alert">
              {t('funds.historyError')}
            </Text>
          ) : transactions.length === 0 ? (
            <Card variant="flat" style={styles.emptyCard}>
              <MaterialIcons name="history" size={40} color={theme.textSecondary} />
              <Text style={styles.emptyTitle}>{t('funds.noTransactions')}</Text>
            </Card>
          ) : (
            transactions.map((tx) => {
              const isDeposit = tx.type === 'fund_deposit';
              const isWithdrawal = tx.type === 'fund_withdrawal';
              const isTransfer = tx.type === 'fund_transfer';
              const isIncome = tx.type === 'income';
              const isExpense = tx.type === 'expense';

              const isCredit =
                isDeposit || isIncome || (isTransfer && tx.to_fund_id === historyFund?.id);
              const isDebit =
                isWithdrawal || isExpense || (isTransfer && tx.fund_id === historyFund?.id);

              const typeLabel = isDeposit
                ? t('transactions.fund_deposit')
                : isWithdrawal
                  ? t('transactions.fund_withdrawal')
                  : isTransfer
                    ? t('transactions.fund_transfer')
                    : isIncome
                      ? t('transactions.income')
                      : t('transactions.expense');

              return (
                <Card key={tx.id} style={styles.historyCard}>
                  <View style={styles.historyLeft}>
                    <View
                      style={[
                        styles.historyIconBadge,
                        {
                          backgroundColor: isCredit
                            ? Colors.incomeLight
                            : isDebit
                              ? Colors.expenseLight
                              : theme.backgroundElement,
                        },
                      ]}
                    >
                      <MaterialIcons
                        name={
                          isCredit
                            ? 'arrow-downward'
                            : isDebit
                              ? 'arrow-upward'
                              : 'swap-horiz'
                        }
                        size={18}
                        color={isCredit ? Colors.income : Colors.expense}
                      />
                    </View>
                    <View style={styles.historyDetails}>
                      <Text style={styles.historyType}>{typeLabel}</Text>
                      {tx.note ? <Text style={styles.historyNote}>{tx.note}</Text> : null}
                      <Text style={styles.historyDate}>
                        {formatDateDisplay(tx.date, locale)}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.historyAmount,
                      { color: isCredit ? Colors.income : Colors.expense },
                    ]}
                  >
                    {isCredit ? '+' : '-'}
                    {formatMoney(tx.amount, tx.currency, localeTag)}
                  </Text>
                </Card>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
