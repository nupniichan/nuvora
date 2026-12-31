import { MaterialIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { AnimatedChevron, CollapsibleSection } from '@/components/ui/collapsible-section';
import { TransactionRows } from '@/components/ui/transaction-rows';
import { Colors } from '@/constants/theme';
import { CategoryTransactionGroup, getCategoryLabel } from '@/features/insights/category-transactions';
import { useTheme } from '@/hooks/use-theme';
import { formatDateDisplay } from '@/shared/date-utils';
import { formatMoney } from '@/shared/money';
import { createMonthCategoryListStyles } from './month-category-list.styles';

interface Props {
  title: string;
  groups: CategoryTransactionGroup[];
  currency: string;
  onPressTransaction: (id: string) => void;
}

export function MonthCategoryList({ title, groups, currency, onPressTransaction }: Props) {
  const theme = useTheme();
  const styles = createMonthCategoryListStyles(theme);
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage === 'en' ? 'en' : 'vi';
  const [openKey, setOpenKey] = useState<string | null>(null);

  return (
    <Card style={styles.card}>
      <View style={styles.heading}>
        <Text style={styles.title}>{title}</Text>
        {groups.length === 0 && (
          <Text style={styles.caption}>{t('calendar.noTransactionsMonth')}</Text>
        )}
      </View>

      {(['expense', 'income'] as const).map((type) => {
        const typeGroups = groups.filter((group) => group.type === type);
        if (typeGroups.length === 0) return null;
        const typeColor = type === 'income' ? Colors.income : Colors.expense;
        const sign = type === 'income' ? '+' : '-';

        return (
          <View key={type}>
            <View style={styles.typeRow}>
              <Text style={styles.typeLabel}>{t(`calendar.${type}`)}</Text>
              <Text style={[styles.typeLabel, { color: typeColor }]}>
                {sign}{formatMoney(typeGroups.reduce((sum, group) => sum + group.totalAmount, 0), currency)}
              </Text>
            </View>

            {typeGroups.map((group) => {
              const key = `${type}:${group.categoryId}`;
              const isOpen = openKey === key;
              const label = getCategoryLabel(t, group.categoryId, group.name);

              return (
                <View key={key} style={[styles.group, isOpen && styles.groupOpen]}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    accessibilityLabel={`${label}, ${formatMoney(group.totalAmount, currency)}`}
                    activeOpacity={0.75}
                    onPress={() => setOpenKey(isOpen ? null : key)}
                    style={styles.groupRow}
                  >
                    <View style={styles.icon}>
                      <MaterialIcons
                        name={(group.icon as any) || 'category'}
                        size={16}
                        color={group.color || Colors.primaryDark}
                      />
                    </View>
                    <View style={styles.info}>
                      <Text style={styles.name} numberOfLines={2}>{label}</Text>
                      <Text style={styles.caption}>
                        {t('budgets.transactionCount', { count: group.transactions.length })}
                      </Text>
                    </View>
                    <Text style={[styles.amount, { color: typeColor }]}>
                      {sign}{formatMoney(group.totalAmount, currency)}
                    </Text>
                    <AnimatedChevron expanded={isOpen} size={20} color={theme.textSecondary} />
                  </TouchableOpacity>

                  <CollapsibleSection isOpen={isOpen} style={styles.transactions}>
                    <TransactionRows
                      transactions={group.transactions}
                      fallbackTitle={label}
                      getSubtitle={(transaction) => formatDateDisplay(transaction.date, locale)}
                      onPress={onPressTransaction}
                    />
                  </CollapsibleSection>
                </View>
              );
            })}
          </View>
        );
      })}
    </Card>
  );
}
