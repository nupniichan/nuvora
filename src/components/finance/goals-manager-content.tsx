import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { forwardRef, useCallback, useImperativeHandle, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PRESET_COLORS } from '@/components/ui/color-picker';
import { Colors } from '@/constants/theme';
import { GoalType } from '@/database/types';
import { withMonthlyLimitConfirmation } from '@/features/budgets/confirm-monthly-limit';
import {
  completeGoal,
  createGoal,
  deleteGoal,
  FinancialGoalWithProgress,
  getAllGoals,
  getGoalFunds,
  GoalActionError,
  GoalFunds,
  updateGoal,
} from '@/features/goals/financial-goals';
import { useTheme } from '@/hooks/use-theme';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { createGoalsManagerStyles } from './goals-manager.styles';
import { GoalCard } from './goals/goal-card';
import { GoalFormModal } from './goals/goal-form-modal';

export interface GoalsManagerHandle {
  openCreate: () => void;
}

export interface GoalsManagerContentProps {
  hideTopCreateButton?: boolean;
}

export const GoalsManagerContent = forwardRef<GoalsManagerHandle, GoalsManagerContentProps>(
  function GoalsManagerContent({ hideTopCreateButton = false }, ref) {
    const theme = useTheme();
    const styles = createGoalsManagerStyles(theme);
    const { t, i18n } = useTranslation();
    const locale = i18n.resolvedLanguage === 'en' ? 'en-US' : 'vi-VN';

    const [funds, setFunds] = useState<GoalFunds | null>(null);
    const [completingId, setCompletingId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [goals, setGoals] = useState<FinancialGoalWithProgress[]>([]);

    const [createModalVisible, setCreateModalVisible] = useState(false);
    const [editingGoal, setEditingGoal] = useState<FinancialGoalWithProgress | null>(null);
    const [goalName, setGoalName] = useState('');
    const [goalType, setGoalType] = useState<GoalType>('saving');
    const [targetAmount, setTargetAmount] = useState<number>(10000000);
    const [targetDate, setTargetDate] = useState<string>('');
    const [goalIcon, setGoalIcon] = useState<string>('savings');
    const [goalColor, setGoalColor] = useState<string>(PRESET_COLORS[9]);
    const [notes, setNotes] = useState('');

    const loadData = useCallback(async () => {
      try {
        const [items, available] = await Promise.all([getAllGoals(), getGoalFunds()]);
        setGoals(items);
        setFunds(available);
      } catch (e) {
        console.warn(t('goals.loadError'), e);
      }
    }, [t]);

    useFocusEffect(useCallback(() => { void loadData(); }, [loadData]));

    const openCreateModal = useCallback(() => {
      if (completingId) return;
      setEditingGoal(null);
      setGoalName('');
      setGoalType('saving');
      setTargetAmount(10000000);
      setTargetDate('');
      setGoalIcon('savings');
      setGoalColor(PRESET_COLORS[9]);
      setNotes('');
      setCreateModalVisible(true);
    }, [completingId]);

    useImperativeHandle(ref, () => ({ openCreate: openCreateModal }), [openCreateModal]);

    const openEditModal = (item: FinancialGoalWithProgress) => {
      setEditingGoal(item);
      setGoalName(item.name);
      setGoalType(item.type);
      setTargetAmount(item.target_amount);
      setTargetDate(item.target_date || '');
      setGoalIcon(item.icon || 'savings');
      setGoalColor(item.color || PRESET_COLORS[9]);
      setNotes(item.notes || '');
      setCreateModalVisible(true);
    };

    const handleSaveGoal = async () => {
      if (saving || !funds) return;
      if (!goalName.trim()) {
        alertMessage(t('common.notice'), t('goals.nameRequired'));
        return;
      }
      const safeTarget = typeof targetAmount === 'number' && !isNaN(targetAmount) ? targetAmount : 0;
      if (safeTarget <= 0) {
        alertMessage(t('common.notice'), t('goals.targetRequired'));
        return;
      }

      setSaving(true);
      try {
        if (editingGoal) {
          await updateGoal(editingGoal.id, {
            name: goalName.trim(),
            type: goalType,
            target_amount: safeTarget,
            target_date: targetDate.trim() || null,
            icon: goalIcon,
            color: goalColor,
            notes: notes.trim() || null,
          });
        } else {
          await createGoal({
            name: goalName.trim(),
            type: goalType,
            target_amount: safeTarget,
            target_date: targetDate.trim() || null,
            icon: goalIcon,
            color: goalColor,
            notes: notes.trim() || null,
          });
        }
        setCreateModalVisible(false);
        await loadData();
      } catch (e: any) {
        alertMessage(
          t('common.error'),
          e instanceof GoalActionError ? t('goals.errors.' + e.code) : t('goals.saveError')
        );
      } finally {
        setSaving(false);
      }
    };

    const handleCompleteGoal = async (goal: FinancialGoalWithProgress) => {
      if (completingId) return;
      setCompletingId(goal.id);
      try {
        await withMonthlyLimitConfirmation(
          (approval) => completeGoal(goal.id, t('goals.completionTransaction', { name: goal.name }), approval),
          t
        );
        await loadData();
      } catch (error) {
        alertMessage(
          t('common.error'),
          error instanceof GoalActionError ? t('goals.errors.' + error.code) : t('goals.completionError')
        );
        await loadData();
      } finally {
        setCompletingId(null);
      }
    };

    const handleDeleteGoal = (goal: FinancialGoalWithProgress) => {
      if (goal.isCompleted || completingId) return;
      confirmAction(
        t('goals.deleteTitle'),
        t('goals.deleteDescription', { name: goal.name }),
        async () => {
          try {
            await deleteGoal(goal.id);
          } catch (error) {
            alertMessage(
              t('common.error'),
              error instanceof GoalActionError ? t('goals.errors.' + error.code) : t('goals.deleteError')
            );
          } finally {
            await loadData();
          }
        },
        t('common.delete'),
        t('common.cancel')
      );
    };

    return (
      <>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!hideTopCreateButton && (
            <Button
              title={t('goals.create')}
              variant="primary"
              icon={<MaterialIcons name="add" size={18} color={Colors.light.text} />}
              onPress={openCreateModal}
              disabled={!funds || !!completingId}
            />
          )}

          {goals.length === 0 ? (
            <Card variant="flat" style={styles.emptyCard}>
              <MaterialIcons name="flag" size={48} color={theme.textSecondary} />
              <Text style={styles.emptyTitle}>{t('goals.emptyTitle')}</Text>
              <Text style={styles.emptyDesc}>{t('goals.emptyDescription')}</Text>
              {hideTopCreateButton && (
                <Button
                  title={t('goals.create')}
                  variant="primary"
                  icon={<MaterialIcons name="add" size={18} color={Colors.light.text} />}
                  onPress={openCreateModal}
                  disabled={!funds || !!completingId}
                  style={styles.emptyActionBtn}
                />
              )}
            </Card>
          ) : (
            goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                completingId={completingId}
                locale={locale}
                theme={theme}
                styles={styles}
                t={t}
                onComplete={handleCompleteGoal}
                onEdit={openEditModal}
                onDelete={handleDeleteGoal}
              />
            ))
          )}
        </ScrollView>

        <GoalFormModal
          visible={createModalVisible}
          isEditing={Boolean(editingGoal)}
          goalName={goalName}
          goalType={goalType}
          targetAmount={targetAmount}
          targetDate={targetDate}
          goalIcon={goalIcon}
          goalColor={goalColor}
          funds={funds}
          saving={saving}
          locale={locale}
          theme={theme}
          styles={styles}
          t={t}
          onChangeName={setGoalName}
          onChangeType={(type, icon) => {
            setGoalType(type);
            setGoalIcon(icon);
          }}
          onChangeTargetAmount={setTargetAmount}
          onChangeTargetDate={setTargetDate}
          onChangeColor={setGoalColor}
          onChangeIcon={setGoalIcon}
          onSave={handleSaveGoal}
          onClose={() => setCreateModalVisible(false)}
        />
      </>
    );
  }
);
