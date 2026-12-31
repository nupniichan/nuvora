import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/card';
import { useTransactionEditor } from '@/components/ui/transaction-edit-modal';
import { TransactionRows } from '@/components/ui/transaction-rows';
import { Colors } from '@/constants/theme';
import { getDefaultAccount } from '@/features/accounts/account-queries';
import { CalendarTransaction } from '@/features/insights/calendar-data';
import {
  CategoryTransactionGroup,
  getCategoryLabel,
  getCategoryTransactions,
} from '@/features/insights/category-transactions';
import { useSafeBack } from '@/hooks/use-safe-back';
import { useTheme } from '@/hooks/use-theme';
import { extractDatePart, extractTimePart, formatDateDisplay } from '@/shared/date-utils';
import { formatMoney } from '@/shared/money';
import { createCategoryTransactionsStyles } from './category-transactions.styles';

interface LoadedMonth {
  key: string;
  currency: string;
  group: CategoryTransactionGroup | null;
}

export default function CategoryTransactionsModal() {
  const theme = useTheme();
  const styles = createCategoryTransactionsStyles(theme);
  const { t, i18n } = useTranslation();
  const isEnglish = i18n.resolvedLanguage === 'en';
  const closeModal = useSafeBack('/(main)');
  const params = useLocalSearchParams<{
    categoryId: string;
    type?: string;
    name?: string;
    icon?: string;
    color?: string;
    year?: string;
    month?: string;
  }>();
  const categoryId = params.categoryId ?? '';
  const type = params.type === 'income' ? 'income' : 'expense';

  const [monthStart, setMonthStart] = useState(() => {
    const now = new Date();
    const year = Number(params.year) || now.getFullYear();
    const month = Number(params.month) || now.getMonth() + 1;
    return new Date(year, month - 1, 1);
  });
  const year = monthStart.getFullYear();
  const month = monthStart.getMonth() + 1;
  const monthKey = `${year}-${month}`;

  const [loaded, setLoaded] = useState<LoadedMonth | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const requestId = useRef(0);

  const loadData = useCallback(async () => {
    const request = ++requestId.current;
    try {
      const { currency } = await getDefaultAccount();
      const group = await getCategoryTransactions(year, month, currency, type, categoryId);
      if (request !== requestId.current) return;
      setLoaded({ key: `${year}-${month}`, currency, group });
      setErrorKey(null);
    } catch {
      if (request === requestId.current) setErrorKey(`${year}-${month}`);
    }
  }, [year, month, type, categoryId]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      return () => { requestId.current++; };
    }, [loadData])
  );

  const { openEditor, editor } = useTransactionEditor(loadData);

  const changeMonth = (offset: number) => setMonthStart(new Date(year, month - 1 + offset, 1));

  const failed = errorKey === monthKey;
  const isLoading = !failed && loaded?.key !== monthKey;
  const group = loaded?.key === monthKey ? loaded.group : null;
  const label = getCategoryLabel(t, categoryId, params.name || null);
  const amountColor = type === 'income' ? Colors.income : Colors.expense;

  const days = new Map<string, CalendarTransaction[]>();
  for (const transaction of group?.transactions ?? []) {
    const date = extractDatePart(transaction.date);
    days.set(date, [...(days.get(date) ?? []), transaction]);
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>{label}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={closeModal} style={styles.closeBtn}>
          <MaterialIcons name="close" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.monthNav}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('charts.previousMonth')} onPress={() => changeMonth(-1)} style={styles.navArrowBtn}>
            <MaterialIcons name="chevron-left" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={styles.monthNavTitle}>
            {new Intl.DateTimeFormat(isEnglish ? 'en-US' : 'vi-VN', { month: 'long', year: 'numeric' }).format(monthStart)}
          </Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('charts.nextMonth')} onPress={() => changeMonth(1)} style={styles.navArrowBtn}>
            <MaterialIcons name="chevron-right" size={24} color={theme.text} />
          </TouchableOpacity>
        </View>

        {isLoading && <ActivityIndicator color={Colors.primaryStrong} />}

        {failed && (
          <TouchableOpacity accessibilityRole="button" onPress={loadData}>
            <Text style={styles.emptyText}>{t('categoryDetail.loadError')} · {t('common.retry')}</Text>
          </TouchableOpacity>
        )}

        {!isLoading && !failed && loaded && (
          <>
            <Card style={styles.summaryCard}>
              <View style={styles.summaryIcon}>
                <MaterialIcons name={(params.icon as any) || 'category'} size={22} color={params.color || Colors.primaryDark} />
              </View>
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryLabel}>
                  {t(type === 'income' ? 'categoryDetail.receivedTotal' : 'categoryDetail.spentTotal')}
                  {' · '}
                  {t('budgets.transactionCount', { count: group?.transactions.length ?? 0 })}
                </Text>
                <Text style={[styles.summaryAmount, { color: amountColor }]}>
                  {formatMoney(group?.totalAmount ?? 0, loaded.currency)}
                </Text>
              </View>
            </Card>

            {!group && (
              <Card variant="flat" style={styles.emptyCard}>
                <MaterialIcons name="receipt-long" size={28} color={theme.textSecondary} />
                <Text style={styles.emptyText}>{t('categoryDetail.empty')}</Text>
              </Card>
            )}

            {Array.from(days.entries()).map(([date, transactions]) => (
              <Card key={date} style={styles.dayCard}>
                <View style={styles.dayHeader}>
                  <Text style={styles.dayLabel}>{formatDateDisplay(date, isEnglish ? 'en' : 'vi')}</Text>
                  <Text style={styles.dayLabel}>
                    {formatMoney(transactions.reduce((sum, item) => sum + item.amount, 0), loaded.currency)}
                  </Text>
                </View>
                <TransactionRows
                  transactions={transactions}
                  fallbackTitle={label}
                  getSubtitle={(item) => extractTimePart(item.date) || formatDateDisplay(item.date, isEnglish ? 'en' : 'vi')}
                  onPress={openEditor}
                />
              </Card>
            ))}
          </>
        )}
      </ScrollView>
      {editor}
    </SafeAreaView>
  );
}
