import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppSwitch } from '@/components/ui/app-switch';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MoneyInput } from '@/components/ui/money-input';
import { Colors } from '@/constants/theme';
import { getDefaultAccount } from '@/features/accounts/account-queries';
import {
  createBudget,
  getActiveBudget,
  getBudgetWithAllocations,
  setCategorySpendingLimit,
} from '@/features/budgets/budget-queries';
import { createManageBudgetStyles } from '@/features/budgets/manage-budget.styles';
import {
  MonthlyLimitScope,
  MonthlyLimitValidationError,
  getMonthlyLimit,
  monthKey,
  saveMonthlyLimit,
} from '@/features/budgets/monthly-limits';
import { getAllCategories } from '@/features/categories/category-queries';
import { useLocale } from '@/hooks/use-locale';
import { useSafeBack } from '@/hooks/use-safe-back';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { logger } from '@/shared/logger';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';

interface CategoryLimitDraft {
  categoryId: string;
  categoryName: string;
  categoryIcon: string | null;
  categoryColor: string | null;
  groupName: string;
  isEnabled: boolean;
  limitAmount: number;
}

export default function ManageBudgetScreen() {
  const theme = useTheme();
  const styles = useThemedStyles(createManageBudgetStyles);
  const { t } = useTranslation();
  const { localeTag } = useLocale();
  const closeModal = useSafeBack('/(main)/more');
  const params = useLocalSearchParams<{ year?: string; month?: string }>();
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    try {
      return monthKey(Number(params.year), Number(params.month));
    } catch {
      return monthKey(now.getFullYear(), now.getMonth() + 1);
    }
  });
  const [year, month] = selectedMonth.split('-').map(Number);
  const [currency, setCurrency] = useState('');
  const [categoryCurrency, setCategoryCurrency] = useState('VND');
  const [scope, setScope] = useState<MonthlyLimitScope>('month');
  const [recurringLimit, setRecurringLimit] = useState<number | null>(null);
  const [monthLoading, setMonthLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [budgetId, setBudgetId] = useState<string>('');
  const [totalBudgetEnabled, setTotalBudgetEnabled] = useState(false);
  const [totalBudgetAmount, setTotalBudgetAmount] = useState<number>(10000000);
  const [categoryLimits, setCategoryLimits] = useState<CategoryLimitDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth() + 1;
        const monthStr = String(currentMonth).padStart(2, '0');
        const account = await getDefaultAccount();
        if (cancelled) return;
        setCurrency(account.currency);

        let active = await getActiveBudget();
        if (!active) {
          active = await createBudget({
            name: t('budgets.monthlyPlanName', { month: currentMonth, year: currentYear }),
            period_type: 'monthly',
            start_date: `${currentYear}-${monthStr}-01`,
            currency: account.currency,
          });
        }
        if (cancelled) return;

        setBudgetId(active.id);
        setCategoryCurrency(active.currency);

        const [full, allExpenseCategories] = await Promise.all([
          getBudgetWithAllocations(active.id),
          getAllCategories('expense'),
        ]);
        if (cancelled) return;

        const limitMap = new Map<string, number>();
        if (full) {
          full.allocations.forEach((allocation) => {
            if (allocation.amount && allocation.amount > 0) {
              limitMap.set(allocation.category_id, allocation.amount);
            }
          });
        }

        const drafts: CategoryLimitDraft[] = allExpenseCategories.map((category) => {
          const existingLimit = limitMap.get(category.id);
          return {
            categoryId: category.id,
            categoryName: category.name,
            categoryIcon: category.icon,
            categoryColor: category.color,
            groupName: category.group_name,
            isEnabled: !!existingLimit,
            limitAmount: existingLimit || 1000000,
          };
        });

        setCategoryLimits(drafts);
      } catch (error: unknown) {
        if (!cancelled) {
          setLoadError(true);
        }
        logger.warn('Failed to load spending limits', error);
      } finally {
        if (!cancelled) {
          setInitialLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [t]);

  useEffect(() => {
    if (!currency) return;
    let cancelled = false;
    getMonthlyLimit(year, month, currency)
      .then((result) => {
        if (cancelled) return;
        setTotalBudgetEnabled(result.limit !== null);
        setTotalBudgetAmount(result.limit ?? 0);
        setRecurringLimit(result.recurringLimit);
        setScope(result.source === 'recurring' ? 'inherit' : 'month');
        setDirty(false);
      })
      .catch((error: unknown) => {
        logger.warn('Failed to load monthly limit', error);
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setMonthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [year, month, currency]);

  const changeMonth = (offset: number) => {
    const target = new Date(year, month - 1 + offset, 1);
    const change = () => {
      setMonthLoading(true);
      setSelectedMonth(monthKey(target.getFullYear(), target.getMonth() + 1));
    };
    if (dirty) {
      confirmAction(
        t('monthlyLimit.unsavedTitle'),
        t('monthlyLimit.unsavedMessage'),
        change,
        t('monthlyLimit.discard'),
        t('common.cancel')
      );
    } else {
      change();
    }
  };

  const handleToggleLimit = (index: number, isEnabled: boolean) => {
    setCategoryLimits((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], isEnabled };
      return next;
    });
  };

  const handleUpdateAmount = (index: number, amountMinor: number) => {
    setCategoryLimits((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], limitAmount: amountMinor };
      return next;
    });
  };

  const totalLimits = categoryLimits
    .filter((categoryLimit) => categoryLimit.isEnabled)
    .reduce((sum, categoryLimit) => sum + categoryLimit.limitAmount, 0);

  const handleSave = async () => {
    if (!budgetId || loading || initialLoading || monthLoading || loadError) return;
    if (
      scope !== 'inherit' &&
      totalBudgetEnabled &&
      (!Number.isSafeInteger(totalBudgetAmount) || totalBudgetAmount <= 0)
    ) {
      alertMessage(t('common.error'), t('monthlyLimit.invalidAmount'));
      return;
    }

    setLoading(true);
    try {
      await saveMonthlyLimit(
        year,
        month,
        currency,
        scope !== 'inherit' && totalBudgetEnabled ? totalBudgetAmount : null,
        scope
      );

      for (const item of categoryLimits) {
        await setCategorySpendingLimit(
          budgetId,
          item.categoryId,
          item.isEnabled && item.limitAmount > 0 ? item.limitAmount : null
        );
      }

      if (mountedRef.current) closeModal();
    } catch (saveError: unknown) {
      logger.warn('Failed to save spending limits', saveError);
      if (mountedRef.current) alertMessage(
        t('common.error'),
        saveError instanceof MonthlyLimitValidationError
          ? t(`monthlyLimit.${saveError.code}`)
          : t('monthlyLimit.saveError')
      );
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('budgets.editBudget')}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={6}
          onPress={closeModal}
          style={styles.closeBtn}
        >
          <MaterialIcons name="close" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior="padding" style={styles.keyboardAvoid}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {initialLoading || monthLoading ? <ActivityIndicator color={Colors.primaryStrong} /> : null}
          {loadError && <Text style={styles.warningText}>{t('charts.loadError')}</Text>}
          <Card style={styles.sectionCard}>
            <View style={styles.toggleRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('charts.previousMonth')}
                hitSlop={6}
                disabled={monthLoading || loading || year <= 1000}
                onPress={() => changeMonth(-1)}
                style={styles.closeBtn}
              >
                <MaterialIcons name="chevron-left" size={26} color={Colors.primaryDark} />
              </TouchableOpacity>
              <Text style={styles.toggleTitle}>
                {new Intl.DateTimeFormat(localeTag, { month: 'long', year: 'numeric' }).format(
                  new Date(year, month - 1, 1)
                )}{' '}
                · {currency}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('charts.nextMonth')}
                hitSlop={6}
                disabled={monthLoading || loading || year >= 9999}
                onPress={() => changeMonth(1)}
                style={styles.closeBtn}
              >
                <MaterialIcons name="chevron-right" size={26} color={Colors.primaryDark} />
              </TouchableOpacity>
            </View>
            {(['month', 'recurring', 'inherit'] as const).map((option) => (
              <TouchableOpacity
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: scope === option }}
                disabled={monthLoading || loading}
                onPress={() => {
                  setScope(option);
                  setDirty(true);
                }}
                style={styles.toggleRow}
              >
                <MaterialIcons
                  name={scope === option ? 'radio-button-checked' : 'radio-button-unchecked'}
                  size={22}
                  color={Colors.primaryDark}
                />
                <View style={styles.toggleTextInfo}>
                  <Text style={styles.toggleTitle}>{t(`monthlyLimit.scope.${option}`)}</Text>
                  <Text style={styles.toggleDesc}>
                    {t(`monthlyLimit.scopeDescription.${option}`)}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
            {scope === 'inherit' ? (
              <Text style={styles.toggleDesc}>
                {t('monthlyLimit.inheritedAmount', {
                  amount:
                    recurringLimit === null
                      ? t('budgets.unlimitedSpending')
                      : formatMoney(recurringLimit, currency, localeTag),
                })}
              </Text>
            ) : (
              <>
                <View style={styles.toggleRow}>
                  <View style={styles.toggleTextInfo}>
                    <Text style={styles.toggleTitle}>{t('budgets.totalMonthlyLimit')}</Text>
                    <Text style={styles.toggleDesc}>
                      {t('budgets.totalMonthlyLimitDescription')}
                    </Text>
                  </View>
                  <AppSwitch
                    accessibilityLabel={t('budgets.totalMonthlyLimit')}
                    value={totalBudgetEnabled}
                    onValueChange={(value) => {
                      setTotalBudgetEnabled(value);
                      setDirty(true);
                    }}
                    disabled={monthLoading || loading}
                  />
                </View>

                {totalBudgetEnabled && (
                  <View style={styles.totalInputBox}>
                    <MoneyInput
                      label={t('budgets.totalLimitAmount')}
                      valueMinor={totalBudgetAmount}
                      onChangeMinor={(value) => {
                        setTotalBudgetAmount(value);
                        setDirty(true);
                      }}
                      currency={currency || 'VND'}
                    />
                  </View>
                )}
              </>
            )}
          </Card>

          <View style={styles.listSection}>
            <Text style={styles.toggleDesc}>{t('monthlyLimit.categoryShared')}</Text>
            <View style={styles.listHeader}>
              <Text style={styles.listTitle}>{t('budgets.byCategory')}</Text>
              {totalLimits > 0 && (
                <Text style={styles.totalLimitsBadge}>
                  {t('budgets.totalLabel', {
                    amount: formatMoney(totalLimits, categoryCurrency, localeTag),
                  })}
                </Text>
              )}
            </View>

            {categoryCurrency === currency &&
              totalBudgetEnabled &&
              totalLimits > totalBudgetAmount && (
                <View style={styles.warningBanner}>
                  <MaterialIcons name="warning" size={16} color="#E65100" />
                  <Text style={styles.warningText}>
                    {t('budgets.categoryLimitsExceed', {
                      categoryTotal: formatMoney(totalLimits, categoryCurrency, localeTag),
                      monthlyTotal: formatMoney(totalBudgetAmount, currency, localeTag),
                    })}
                  </Text>
                </View>
              )}

            {categoryLimits.map((categoryLimitItem, index) => (
              <Card key={categoryLimitItem.categoryId} style={styles.catCard}>
                <View style={styles.catCardHeader}>
                  <View
                    style={[
                      styles.catIconBadge,
                      { backgroundColor: categoryLimitItem.categoryColor || Colors.primaryDark },
                    ]}
                  >
                    <MaterialIcons
                      name={resolveMaterialIcon(categoryLimitItem.categoryIcon, 'category')}
                      size={18}
                      color="#FFFFFF"
                    />
                  </View>

                  <View style={styles.catNameContainer}>
                    <Text style={styles.catName}>{categoryLimitItem.categoryName}</Text>
                    <Text style={styles.catGroup}>{categoryLimitItem.groupName}</Text>
                  </View>

                  <AppSwitch
                    accessibilityLabel={categoryLimitItem.categoryName}
                    value={categoryLimitItem.isEnabled}
                    onValueChange={(val) => handleToggleLimit(index, val)}
                  />
                </View>

                {categoryLimitItem.isEnabled ? (
                  <View style={styles.catInputContainer}>
                    <MoneyInput
                      valueMinor={categoryLimitItem.limitAmount}
                      onChangeMinor={(amt) => handleUpdateAmount(index, amt)}
                      currency={categoryCurrency}
                    />
                  </View>
                ) : (
                  <Text style={styles.unlimitedText}>{t('budgets.unlimitedSpending')}</Text>
                )}
              </Card>
            ))}
          </View>

          <Button
            title={t('budgets.saveBudget')}
            variant="primary"
            onPress={handleSave}
            loading={loading}
            disabled={initialLoading || monthLoading || loadError}
            style={styles.saveBtn}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
