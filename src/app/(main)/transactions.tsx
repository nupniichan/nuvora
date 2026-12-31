import { useTheme } from '@/hooks/use-theme';
import { createTransactionsStyles } from './transactions.styles';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useTransactionEditor } from '@/components/ui/transaction-edit-modal';
import { Colors } from '@/constants/theme';
import { EntryType, TransactionRow } from '@/database/types';
import { CategoryWithGroup, getAllCategories } from '@/features/categories/category-queries';
import { getTransactions, isEditableTransaction } from '@/features/transactions/transaction-queries';
import { formatDateDisplay } from '@/shared/date-utils';
import { formatMoney } from '@/shared/money';

export default function TransactionsScreen() {
  const theme = useTheme();
  const styles = createTransactionsStyles(theme);
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage === 'en' ? 'en' : 'vi';
  const router = useRouter();

  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [filterType, setFilterType] = useState<EntryType | 'all'>('all');
  const [categories, setCategories] = useState<CategoryWithGroup[]>([]);

  const loadData = useCallback(async () => {
    const filter = filterType === 'all' ? {} : { type: filterType };
    const [fetchedTransactions, fetchedCategories] = await Promise.all([
      getTransactions(filter),
      getAllCategories(),
    ]);
    setTransactions(fetchedTransactions);
    setCategories(fetchedCategories);
  }, [filterType]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const { openEditor, confirmDelete, editor } = useTransactionEditor(loadData);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.eyebrow}>NUVORA</Text>
            <Text style={styles.title}>{t('transactions.title')}</Text>
          </View>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => router.push('/(modal)/add-transaction')}
          >
            <MaterialIcons name="add" size={18} color={Colors.primaryStrong} />
            <Text style={styles.addButtonText}>{t('transactions.addTransaction')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.filterRow}>
          {(['all', 'expense', 'income'] as const).map((typeItem) => (
            <TouchableOpacity
              key={typeItem}
              style={[
                styles.filterChip,
                filterType === typeItem && styles.activeFilterChip,
              ]}
              onPress={() => setFilterType(typeItem)}
            >
              <Text
                style={[
                  styles.filterText,
                  filterType === typeItem && styles.activeFilterText,
                ]}
              >
                {typeItem === 'all'
                  ? t('common.all')
                  : t(`transactions.${typeItem}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const category = categories.find((c) => c.id === item.category_id);

          return (
            <TouchableOpacity onPress={() => openEditor(item.id)} disabled={!isEditableTransaction(item)} activeOpacity={0.8}>
              <Card style={styles.txCard}>
                <View style={styles.txRow}>
                  <View style={styles.txIconBadge}>
                    <MaterialIcons
                      name={
                        (category?.icon as any) ||
                        (item.type === 'income'
                          ? 'trending-up'
                          : item.type === 'expense'
                          ? 'trending-down'
                          : 'swap-horiz')
                      }
                      size={20}
                      color={category?.color || Colors.light.textSecondary}
                    />
                  </View>

                  <View style={styles.txInfo}>
                    <Text style={styles.txNote} numberOfLines={1}>
                      {item.note || category?.name || t(`transactions.${item.type}`)}
                    </Text>
                    <Text style={styles.txDate} numberOfLines={2}>
                      {category?.name ? `${category.name} • ` : ''}{formatDateDisplay(item.date, locale)}
                    </Text>
                  </View>
                </View>
                <View style={styles.txFooter}>
                  <Text
                    style={[
                      styles.txAmount,
                      item.type === 'income'
                        ? styles.incomeText
                        : item.type === 'expense'
                        ? styles.expenseText
                        : styles.transferText,
                    ]}
                  >
                    {item.type === 'income' ? '+' : item.type === 'expense' ? '-' : ''}
                    {formatMoney(item.amount, item.currency)}
                  </Text>

                  <View style={styles.quickActions}>
                    {isEditableTransaction(item) && (
                      <TouchableOpacity
                        style={styles.actionIconBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t('common.edit')}
                        onPress={() => openEditor(item.id)}
                      >
                        <MaterialIcons name="edit" size={18} color={Colors.light.textSecondary} />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.actionIconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t('common.delete')}
                      onPress={() => confirmDelete(item.id)}
                    >
                      <MaterialIcons name="delete-outline" size={18} color={Colors.expense} />
                    </TouchableOpacity>
                  </View>
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <EmptyState icon="receipt-long" title={t('transactions.noTransactions')} description={t('dashboard.firstEntryDescription')} actionLabel={t('transactions.addTransaction')} onAction={() => router.push('/(modal)/add-transaction')} />
        }
      />

      {editor}
    </SafeAreaView>
  );
}
