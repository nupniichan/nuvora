import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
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
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { logger } from '@/shared/logger';
import { createGoalsManagerStyles } from './goals-manager.styles';
import { GoalCard } from './goals/goal-card';
import { GoalFormModal, GoalFormValues } from './goals/goal-form-modal';

export interface GoalsManagerHandle {
  openCreate: () => void;
}

export interface GoalsManagerContentProps {
  hideTopCreateButton?: boolean;
}

export const GoalsManagerContent = forwardRef<GoalsManagerHandle, GoalsManagerContentProps>(
  function GoalsManagerContent({ hideTopCreateButton = false }, ref) {
    const theme = useTheme();
    const styles = useThemedStyles(createGoalsManagerStyles);
    const { t } = useTranslation();

    const [funds, setFunds] = useState<GoalFunds | null>(null);
    const [completingId, setCompletingId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [goals, setGoals] = useState<FinancialGoalWithProgress[]>([]);

    const [createModalVisible, setCreateModalVisible] = useState(false);
    const [editingGoal, setEditingGoal] = useState<FinancialGoalWithProgress | null>(null);
    const focusedRef = useRef(false);
    const loadRequestRef = useRef(0);

    const loadData = useCallback(async () => {
      const request = ++loadRequestRef.current;
      try {
        const available = await getGoalFunds();
        const items = await getAllGoals(undefined, available);
        if (!focusedRef.current || request !== loadRequestRef.current) return;
        setGoals(items);
        setFunds(available);
      } catch (e: unknown) {
        logger.warn('Failed to load financial goals', e);
      }
    }, []);

    useFocusEffect(
      useCallback(() => {
        focusedRef.current = true;
        void loadData();
        return () => {
          focusedRef.current = false;
          loadRequestRef.current += 1;
        };
      }, [loadData])
    );

    const openCreateModal = useCallback(() => {
      if (completingId) return;
      setEditingGoal(null);
      setCreateModalVisible(true);
    }, [completingId]);

    useImperativeHandle(ref, () => ({ openCreate: openCreateModal }), [openCreateModal]);

    const openEditModal = (item: FinancialGoalWithProgress) => {
      setEditingGoal(item);
      setCreateModalVisible(true);
    };

    const handleSaveGoal = async (values: GoalFormValues) => {
      if (saving || !funds) return;

      setSaving(true);
      try {
        if (editingGoal) {
          await updateGoal(editingGoal.id, values);
        } else {
          await createGoal(values);
        }
        setCreateModalVisible(false);
        await loadData();
      } catch (error: unknown) {
        alertMessage(
          t('common.error'),
          error instanceof GoalActionError ? t('goals.errors.' + error.code) : t('goals.saveError')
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
          (approval) =>
            completeGoal(goal.id, t('goals.completionTransaction', { name: goal.name }), approval),
          t
        );
        await loadData();
      } catch (error: unknown) {
        alertMessage(
          t('common.error'),
          error instanceof GoalActionError
            ? t('goals.errors.' + error.code)
            : t('goals.completionError')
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
          } catch (error: unknown) {
            alertMessage(
              t('common.error'),
              error instanceof GoalActionError
                ? t('goals.errors.' + error.code)
                : t('goals.deleteError')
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
                onComplete={handleCompleteGoal}
                onEdit={openEditModal}
                onDelete={handleDeleteGoal}
              />
            ))
          )}
        </ScrollView>

        <GoalFormModal
          visible={createModalVisible}
          initialGoal={editingGoal}
          funds={funds}
          saving={saving}
          onSubmit={handleSaveGoal}
          onClose={() => setCreateModalVisible(false)}
        />
      </>
    );
  }
);
