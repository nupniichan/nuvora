import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { AnimatedChevron, CollapsibleSection } from '@/components/ui/collapsible-section';
import { Colors } from '@/constants/theme';
import { MonthlySnapshot } from '@/features/budgets/budget-queries';
import { getCategoryLabel } from '@/features/insights/category-transactions';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';

import { createBudgetsStyles } from '../budgets.styles';

export interface StatisticsCategorySectionsProps {
  snapshot: MonthlySnapshot | null;
  totalIncome: number;
  totalExpense: number;
  currency: string;
  monthScope: string;
  expandedKey: string | null;
  onToggleExpanded: (key: string) => void;
  renderCategoryTransactions: (
    type: 'income' | 'expense',
    categoryId: string,
    fallbackTitle: string
  ) => React.ReactNode;
}

export function StatisticsCategorySections({
  snapshot,
  totalIncome,
  totalExpense,
  currency,
  monthScope,
  expandedKey,
  onToggleExpanded,
  renderCategoryTransactions,
}: StatisticsCategorySectionsProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createBudgetsStyles);

  return (
    <>
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>{t('budgets.incomeSection')}</Text>
          <Text style={[styles.sectionTotalText, { color: Colors.income }]}>
            {formatMoney(totalIncome, currency)}
          </Text>
        </View>

        {snapshot && snapshot.incomeCategories.length === 0 ? (
          <Card variant="flat" style={styles.emptyCategoryCard}>
            <Text style={styles.emptyCategoryText}>{t('budgets.noIncomeThisMonth')}</Text>
          </Card>
        ) : (
          snapshot?.incomeCategories.map((cat) => {
            const label = getCategoryLabel(t, cat.categoryId, cat.categoryName);
            const itemKey = `${monthScope}:income:${cat.categoryId}`;
            const isExpanded = expandedKey === itemKey;

            return (
              <Card
                key={cat.categoryId}
                style={[styles.catCard, isExpanded && styles.catCardExpanded]}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isExpanded }}
                  accessibilityHint={t('categoryDetail.openHint')}
                  activeOpacity={0.8}
                  onPress={() => onToggleExpanded(itemKey)}
                >
                  <View style={styles.catRow}>
                    <View style={[styles.catIcon, { backgroundColor: theme.backgroundElement }]}>
                      <MaterialIcons
                        name={resolveMaterialIcon(cat.categoryIcon, 'account-balance-wallet')}
                        size={18}
                        color={cat.categoryColor || Colors.income}
                      />
                    </View>

                    <View style={styles.catDetails}>
                      <Text style={styles.catName}>{label}</Text>
                      <Text style={styles.catSubtext}>
                        {cat.groupName} ·{' '}
                        {t('budgets.transactionCount', { count: cat.transactionCount })}
                      </Text>
                    </View>

                    <Text style={[styles.catAmount, { color: Colors.income }]}>
                      +{formatMoney(cat.totalAmount, currency)}
                    </Text>
                    <AnimatedChevron
                      expanded={isExpanded}
                      size={18}
                      color={theme.textSecondary}
                    />
                  </View>
                </TouchableOpacity>

                <CollapsibleSection isOpen={isExpanded} style={styles.catExpandedContent}>
                  {renderCategoryTransactions('income', cat.categoryId, label)}
                </CollapsibleSection>
              </Card>
            );
          })
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>{t('budgets.expenseSection')}</Text>
          <Text style={[styles.sectionTotalText, { color: Colors.expense }]}>
            {formatMoney(totalExpense, currency)}
          </Text>
        </View>

        {snapshot && snapshot.expenseCategories.length === 0 ? (
          <Card variant="flat" style={styles.emptyCategoryCard}>
            <Text style={styles.emptyCategoryText}>{t('budgets.noExpenseThisMonth')}</Text>
          </Card>
        ) : (
          snapshot?.expenseCategories.map((cat) => {
            const hasLimit = cat.spendingLimit !== null && cat.spendingLimit > 0;
            const percent = cat.percentUsed ?? 0;
            const label = getCategoryLabel(t, cat.categoryId, cat.categoryName);
            const itemKey = `${monthScope}:expense:${cat.categoryId}`;
            const isExpanded = expandedKey === itemKey;

            return (
              <Card
                key={cat.categoryId}
                style={[styles.catCard, isExpanded && styles.catCardExpanded]}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isExpanded }}
                  accessibilityHint={t('categoryDetail.openHint')}
                  activeOpacity={0.8}
                  onPress={() => onToggleExpanded(itemKey)}
                >
                  <View style={styles.catRow}>
                    <View style={[styles.catIcon, { backgroundColor: theme.backgroundElement }]}>
                      <MaterialIcons
                        name={resolveMaterialIcon(cat.categoryIcon, 'category')}
                        size={18}
                        color={cat.categoryColor || Colors.primaryDark}
                      />
                    </View>

                    <View style={styles.catDetails}>
                      <View style={styles.catTitleRow}>
                        <Text style={styles.catName}>{label}</Text>
                        {hasLimit && (
                          <Text
                            style={[
                              styles.catRemainingText,
                              cat.isOverLimit ? styles.overspentText : styles.okText,
                            ]}
                          >
                            {cat.isOverLimit
                              ? t('budgets.overBy', {
                                  amount: formatMoney(
                                    Math.abs(cat.remainingAmount ?? 0),
                                    currency
                                  ),
                                })
                              : t('budgets.remainingAmount', {
                                  amount: formatMoney(cat.remainingAmount ?? 0, currency),
                                })}
                          </Text>
                        )}
                      </View>

                      {hasLimit && (
                        <View style={styles.catProgressTrack}>
                          <View
                            style={[
                              styles.catProgressBar,
                              {
                                width: `${Math.min(100, percent)}%`,
                                backgroundColor: cat.isOverLimit
                                  ? Colors.expense
                                  : percent > 80
                                    ? Colors.warning
                                    : Colors.primaryDark,
                              },
                            ]}
                          />
                        </View>
                      )}

                      <View style={styles.catAmountsRow}>
                        <Text style={styles.catAmountSpent}>
                          {t('budgets.spentAmount', {
                            amount: formatMoney(cat.totalAmount, currency),
                          })}
                        </Text>
                        {hasLimit && (
                          <Text style={styles.catLimitAmount}>
                            {t('budgets.limitAmount', {
                              amount: formatMoney(cat.spendingLimit ?? 0, currency),
                              percent,
                            })}
                          </Text>
                        )}
                      </View>
                    </View>
                    {!hasLimit && (
                      <Text style={[styles.catTransactionCount, styles.okText]}>
                        {t('budgets.transactionCount', { count: cat.transactionCount })}
                      </Text>
                    )}
                    <AnimatedChevron
                      expanded={isExpanded}
                      size={18}
                      color={theme.textSecondary}
                    />
                  </View>
                </TouchableOpacity>

                <CollapsibleSection isOpen={isExpanded} style={styles.catExpandedContent}>
                  {renderCategoryTransactions('expense', cat.categoryId, label)}
                </CollapsibleSection>
              </Card>
            );
          })
        )}
      </View>
    </>
  );
}
