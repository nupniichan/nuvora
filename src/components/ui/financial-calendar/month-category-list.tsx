import { MaterialIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { TransactionRows } from '@/components/ui/transaction-rows';
import { Colors } from '@/constants/theme';
import { CategoryTransactionGroup, getCategoryLabel } from '@/features/insights/category-transactions';
import { useTheme } from '@/hooks/use-theme';
import { formatDateDisplay } from '@/shared/date-utils';
import { formatMoney } from '@/shared/money';

interface Props {
  title: string;
  groups: CategoryTransactionGroup[];
  currency: string;
  onPressTransaction: (id: string) => void;
}

export function MonthCategoryList({ title, groups, currency, onPressTransaction }: Props) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage === 'en' ? 'en' : 'vi';
  const [openKey, setOpenKey] = useState<string | null>(null);

  return (
    <Card style={styles.card}>
      <View style={styles.heading}>
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.caption, { color: theme.textSecondary }]}>
          {t(groups.length > 0 ? 'calendar.categoriesHint' : 'calendar.noTransactionsMonth')}
        </Text>
      </View>

      {(['expense', 'income'] as const).map((type) => {
        const typeGroups = groups.filter((group) => group.type === type);
        if (typeGroups.length === 0) return null;
        const typeColor = type === 'income' ? Colors.income : Colors.expense;
        const sign = type === 'income' ? '+' : '-';

        return (
          <View key={type}>
            <View style={styles.typeRow}>
              <Text style={[styles.typeLabel, { color: theme.textSecondary }]}>{t(`calendar.${type}`)}</Text>
              <Text style={[styles.typeLabel, { color: typeColor }]}>
                {sign}{formatMoney(typeGroups.reduce((sum, group) => sum + group.totalAmount, 0), currency)}
              </Text>
            </View>

            {typeGroups.map((group) => {
              const key = `${type}:${group.categoryId}`;
              const isOpen = openKey === key;
              const label = getCategoryLabel(t, group.categoryId, group.name);

              return (
                <View key={key} style={[styles.group, isOpen && { backgroundColor: Colors.primaryFaded }]}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    accessibilityLabel={`${label}, ${formatMoney(group.totalAmount, currency)}`}
                    activeOpacity={0.75}
                    onPress={() => setOpenKey(isOpen ? null : key)}
                    style={styles.groupRow}
                  >
                    <View style={[styles.icon, { backgroundColor: theme.backgroundElement }]}>
                      <MaterialIcons name={(group.icon as any) || 'category'} size={16} color={group.color || Colors.primaryDark} />
                    </View>
                    <View style={styles.info}>
                      <Text style={[styles.name, { color: theme.text }]} numberOfLines={2}>{label}</Text>
                      <Text style={[styles.caption, { color: theme.textSecondary }]}>
                        {t('budgets.transactionCount', { count: group.transactions.length })}
                      </Text>
                    </View>
                    <Text style={[styles.amount, { color: typeColor }]}>
                      {sign}{formatMoney(group.totalAmount, currency)}
                    </Text>
                    <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={20} color={theme.textSecondary} />
                  </TouchableOpacity>

                  {isOpen && (
                    <View style={styles.transactions}>
                      <TransactionRows
                        transactions={group.transactions}
                        fallbackTitle={label}
                        getSubtitle={(transaction) => formatDateDisplay(transaction.date, locale)}
                        onPress={onPressTransaction}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12 },
  heading: { gap: 2, paddingHorizontal: 4 },
  title: { fontSize: 15, fontWeight: '800' },
  caption: { fontSize: 12 },
  typeRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 4 },
  typeLabel: { fontSize: 13, fontWeight: '700' },
  group: { borderRadius: 12, paddingHorizontal: 4 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 6 },
  icon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 2 },
  name: { fontSize: 14, fontWeight: '700' },
  amount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  transactions: { paddingLeft: 42, paddingBottom: 6 },
});
