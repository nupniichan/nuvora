import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppSwitch } from '@/components/ui/app-switch';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CategoryPicker } from '@/components/ui/category-picker';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Colors } from '@/constants/theme';
import { AccountRow, EntryType } from '@/database/types';
import { getDefaultAccount } from '@/features/accounts/account-queries';
import { createManageRecurringStyles } from '@/features/recurring/manage-recurring.styles';
import {
  RecurringRuleWithDetails,
  createRecurringRule,
  deleteRecurringRule,
  getAllRecurringRules,
  processRecurringCatchUp,
  setRecurringRuleActive,
} from '@/features/recurring/recurring-queries';
import { useLocale } from '@/hooks/use-locale';
import { useSafeBack } from '@/hooks/use-safe-back';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { formatDateISO } from '@/shared/date-utils';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { logger } from '@/shared/logger';
import { formatMoney } from '@/shared/money';

export default function ManageRecurringScreen() {
  const theme = useTheme();
  const styles = useThemedStyles(createManageRecurringStyles);
  const { t } = useTranslation();
  const { localeTag } = useLocale();
  const closeModal = useSafeBack('/(main)/more');

  const [rules, setRules] = useState<RecurringRuleWithDetails[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formVisible, setFormVisible] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<EntryType>('expense');
  const [amountMinor, setAmountMinor] = useState<number>(0);
  const [activeAccount, setActiveAccount] = useState<AccountRow | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  const [frequency, setFrequency] = useState<'monthly' | 'weekly' | 'daily'>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState<number>(new Date().getDate());
  const [behavior, setBehavior] = useState<'confirm' | 'auto_post'>('confirm');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getDefaultAccount()
      .then((account) => {
        if (!cancelled) {
          setActiveAccount(account);
        }
      })
      .catch((err: unknown) => {
        logger.warn('Failed to load default account for recurring rules:', err);
        if (!cancelled) {
          setError(t('recurring.saveError'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const loadRules = useCallback(async () => {
    try {
      const loadedRules = await getAllRecurringRules();
      if (!mountedRef.current) return;
      setRules(loadedRules);
      setLoadError(false);
    } catch (err: unknown) {
      logger.warn('Failed to load recurring rules:', err);
      if (mountedRef.current) {
        setLoadError(true);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadRules();
    }, [loadRules])
  );

  const openForm = () => {
    setName('');
    setType('expense');
    setAmountMinor(0);
    setSelectedCategoryId(null);
    setFrequency('monthly');
    setDayOfMonth(new Date().getDate());
    setBehavior('confirm');
    setError(null);
    setFormVisible(true);
  };

  const runRuleAction = async (ruleId: string, action: () => Promise<unknown>) => {
    if (busyId || !mountedRef.current) return;
    setBusyId(ruleId);
    try {
      await action();
    } catch (err: unknown) {
      logger.warn('Failed to update recurring rule:', err);
      if (mountedRef.current) alertMessage(t('common.error'), t('recurring.updateError'));
    } finally {
      await loadRules();
      if (mountedRef.current) {
        setBusyId(null);
      }
    }
  };

  const handleToggle = (rule: RecurringRuleWithDetails, isActive: boolean) =>
    runRuleAction(rule.id, () => setRecurringRuleActive(rule.id, isActive));

  const handleDelete = (rule: RecurringRuleWithDetails) => {
    confirmAction(
      t('recurring.deleteTitle'),
      t('recurring.deleteDescription', { name: rule.name }),
      () => runRuleAction(rule.id, () => deleteRecurringRule(rule.id)),
      t('common.delete'),
      t('common.cancel')
    );
  };

  const currency = activeAccount ? activeAccount.currency : 'VND';

  const handleSave = async () => {
    if (!activeAccount || loading) return;
    if (!name.trim()) {
      setError(t('recurring.ruleNameRequired'));
      return;
    }
    if (amountMinor <= 0) {
      setError(t('recurring.amountRequired'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const today = formatDateISO(new Date());
      await createRecurringRule({
        name: name.trim(),
        type,
        amount: amountMinor,
        currency,
        accountId: activeAccount.id,
        categoryId: selectedCategoryId || null,
        frequency,
        interval: 1,
        dayOfMonth: frequency === 'monthly' ? dayOfMonth : null,
        monthEndBehavior: 'last_day',
        startDate: today,
        behavior,
      });

      await processRecurringCatchUp();

      if (!mountedRef.current) return;
      setFormVisible(false);
      await loadRules();
    } catch (saveError: unknown) {
      logger.warn('Failed to save recurring rule:', saveError);
      if (mountedRef.current) {
        setError(
          saveError instanceof Error && saveError.message
            ? saveError.message
            : t('recurring.saveError')
        );
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('recurring.title')}</Text>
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

      <ScrollView contentContainerStyle={styles.content}>
        <Button
          title={t('recurring.addRule')}
          icon={<MaterialIcons name="add" size={18} color="#1A1C2E" />}
          onPress={openForm}
        />

        {loadError && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            onPress={loadRules}
          >
            <Text style={styles.hintText}>
              {t('recurring.loadError')} · {t('common.retry')}
            </Text>
          </TouchableOpacity>
        )}

        {!loadError && rules?.length === 0 && (
          <Card variant="flat" style={styles.emptyCard}>
            <MaterialIcons name="event-repeat" size={48} color={theme.textSecondary} />
            <Text style={styles.emptyTitle}>{t('recurring.emptyTitle')}</Text>
            <Text style={styles.hintText}>{t('recurring.emptyDescription')}</Text>
          </Card>
        )}

        {rules?.map((rule) => {
          const isActive = rule.is_active === 1;
          const isIncome = rule.type === 'income';
          return (
            <Card key={rule.id} style={styles.ruleCard}>
              <View style={styles.ruleTop}>
                <View style={styles.ruleInfo}>
                  <Text style={styles.ruleName}>{rule.name}</Text>
                  <Text style={styles.ruleDetail}>
                    {[
                      t(`recurring.${rule.frequency}`),
                      rule.frequency === 'monthly' && rule.day_of_month
                        ? t('recurring.dayValue', { day: rule.day_of_month })
                        : null,
                      rule.category_name,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  <Text style={styles.ruleDetail}>
                    {t(
                      rule.behavior === 'auto_post'
                        ? 'recurring.autoPost'
                        : 'recurring.waitForConfirmation'
                    )}
                  </Text>
                </View>
                <Text
                  style={[styles.ruleAmount, { color: isIncome ? Colors.income : Colors.expense }]}
                >
                  {isIncome ? '+' : '-'}
                  {formatMoney(rule.amount, rule.currency, localeTag)}
                </Text>
              </View>
              <View style={styles.ruleActions}>
                <AppSwitch
                  accessibilityLabel={rule.name}
                  value={isActive}
                  disabled={busyId !== null}
                  onValueChange={(value) => handleToggle(rule, value)}
                />
                <Text style={styles.ruleStatus}>
                  {t(isActive ? 'recurring.active' : 'recurring.paused')}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`${t('recurring.deleteTitle')}: ${rule.name}`}
                  hitSlop={6}
                  disabled={busyId !== null}
                  onPress={() => handleDelete(rule)}
                  style={styles.deleteBtn}
                >
                  <MaterialIcons name="delete-outline" size={20} color={Colors.expense} />
                </TouchableOpacity>
              </View>
              {!isActive && <Text style={styles.ruleDetail}>{t('recurring.pauseHint')}</Text>}
            </Card>
          );
        })}
      </ScrollView>

      <Modal
        visible={formVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setFormVisible(false)}
      >
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('recurring.addRule')}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={6}
              onPress={() => setFormVisible(false)}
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
              {error && (
                <Card style={styles.errorCard}>
                  <Text style={styles.errorText}>{error}</Text>
                </Card>
              )}

              <Input
                label={t('recurring.ruleName')}
                placeholder={t('recurring.ruleNamePlaceholder')}
                value={name}
                onChangeText={setName}
              />

              <View style={styles.segmentRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected: type === 'expense' }}
                  style={[styles.segmentBtn, type === 'expense' && styles.activeExpense]}
                  onPress={() => setType('expense')}
                >
                  <Text style={[styles.segmentText, type === 'expense' && styles.activeText]}>
                    {t('transactions.expense')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected: type === 'income' }}
                  style={[styles.segmentBtn, type === 'income' && styles.activeIncome]}
                  onPress={() => setType('income')}
                >
                  <Text style={[styles.segmentText, type === 'income' && styles.activeText]}>
                    {t('transactions.income')}
                  </Text>
                </TouchableOpacity>
              </View>

              <MoneyInput
                label={t('transactions.amount')}
                currency={currency}
                valueMinor={amountMinor}
                onChangeMinor={setAmountMinor}
              />

              <CategoryPicker
                type={type}
                selectedCategoryId={selectedCategoryId}
                onSelectCategory={(catId) => setSelectedCategoryId(catId)}
              />

              <Card style={styles.fieldCard}>
                <Text style={styles.fieldLabel}>{t('recurring.frequency')}</Text>
                <View style={styles.freqRow}>
                  {(['monthly', 'weekly', 'daily'] as const).map((freqOption) => (
                    <TouchableOpacity
                      key={freqOption}
                      accessibilityRole="button"
                      accessibilityState={{ selected: frequency === freqOption }}
                      style={[styles.freqBtn, frequency === freqOption && styles.activeFreqBtn]}
                      onPress={() => setFrequency(freqOption)}
                    >
                      <Text
                        style={[styles.freqText, frequency === freqOption && styles.activeFreqText]}
                      >
                        {t(`recurring.${freqOption}`)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {frequency === 'monthly' && (
                  <View style={styles.dayPickerRow}>
                    <Text style={styles.dayLabel}>{t('recurring.dayOfMonth')}:</Text>
                    <View style={styles.daySelector}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`${t('recurring.dayOfMonth')}: ${Math.max(1, dayOfMonth - 1)}`}
                        hitSlop={6}
                        style={styles.dayStepBtn}
                        onPress={() => setDayOfMonth((prev) => Math.max(1, prev - 1))}
                      >
                        <MaterialIcons name="remove" size={18} color={theme.text} />
                      </TouchableOpacity>
                      <Text style={styles.dayValue}>
                        {t('recurring.dayValue', { day: dayOfMonth })}
                      </Text>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`${t('recurring.dayOfMonth')}: ${Math.min(31, dayOfMonth + 1)}`}
                        hitSlop={6}
                        style={styles.dayStepBtn}
                        onPress={() => setDayOfMonth((prev) => Math.min(31, prev + 1))}
                      >
                        <MaterialIcons name="add" size={18} color={theme.text} />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </Card>

              <Card style={styles.fieldCard}>
                <Text style={styles.fieldLabel}>{t('recurring.postingMode')}</Text>
                <View style={styles.behaviorRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ selected: behavior === 'confirm' }}
                    style={[
                      styles.behaviorBtn,
                      behavior === 'confirm' && styles.activeBehaviorBtn,
                    ]}
                    onPress={() => setBehavior('confirm')}
                  >
                    <MaterialIcons
                      name="checklist"
                      size={18}
                      color={behavior === 'confirm' ? '#1A1C2E' : theme.textSecondary}
                    />
                    <Text
                      style={[
                        styles.behaviorText,
                        behavior === 'confirm' && styles.activeBehaviorText,
                      ]}
                    >
                      {t('recurring.waitForConfirmation')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ selected: behavior === 'auto_post' }}
                    style={[
                      styles.behaviorBtn,
                      behavior === 'auto_post' && styles.activeBehaviorBtn,
                    ]}
                    onPress={() => setBehavior('auto_post')}
                  >
                    <MaterialIcons
                      name="bolt"
                      size={18}
                      color={behavior === 'auto_post' ? '#1A1C2E' : theme.textSecondary}
                    />
                    <Text
                      style={[
                        styles.behaviorText,
                        behavior === 'auto_post' && styles.activeBehaviorText,
                      ]}
                    >
                      {t('recurring.autoPost')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </Card>

              <Button
                title={t('common.save')}
                onPress={handleSave}
                variant="primary"
                loading={loading}
                disabled={!activeAccount}
                style={styles.saveBtn}
              />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
