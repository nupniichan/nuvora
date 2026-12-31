import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { FinancialGoalWithProgress } from '@/features/goals/financial-goals';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';
import { createGoalsManagerStyles } from '../goals-manager.styles';
import { GOAL_TYPE_OPTIONS } from './goal-constants';

export interface GoalCardProps {
  goal: FinancialGoalWithProgress;
  completingId: string | null;
  onComplete: (goal: FinancialGoalWithProgress) => void;
  onEdit: (goal: FinancialGoalWithProgress) => void;
  onDelete: (goal: FinancialGoalWithProgress) => void;
}

export function GoalCard({
  goal,
  completingId,
  onComplete,
  onEdit,
  onDelete,
}: GoalCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { localeTag } = useLocale();
  const styles = useThemedStyles(createGoalsManagerStyles);

  const isCompleted = goal.isCompleted;
  const isOverdue = goal.isOverdue;

  return (
    <Card style={styles.goalCard}>
      <View style={styles.goalHeader}>
        <View
          style={[
            styles.goalIconBadge,
            { backgroundColor: goal.color || Colors.primaryDark },
          ]}
        >
          <MaterialIcons
            name={resolveMaterialIcon(goal.icon, 'flag')}
            size={20}
            color="#FFFFFF"
          />
        </View>

        <View style={styles.goalTitleDetails}>
          <Text style={styles.goalName}>{goal.name}</Text>
          <Text style={styles.goalTypeLabel}>
            {t(
              GOAL_TYPE_OPTIONS.find((option) => option.type === goal.type)?.labelKey ||
                'goals.fallbackType'
            )}
            {goal.target_date
              ? ` • ${t('goals.deadline', { date: goal.target_date })}`
              : ''}
          </Text>
        </View>

        {isCompleted ? (
          <View style={styles.completedBadge}>
            <MaterialIcons name="check-circle" size={14} color={Colors.income} />
            <Text style={styles.completedText}>{t('goals.completed')}</Text>
          </View>
        ) : isOverdue ? (
          <View style={styles.overdueBadge}>
            <MaterialIcons name="error" size={14} color={Colors.expense} />
            <Text style={styles.overdueText}>{t('goals.overdue')}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.progressContainer}>
        <View
          style={[
            styles.progressBar,
            {
              width: `${goal.percentage}%`,
              backgroundColor: isCompleted
                ? Colors.income
                : goal.color || Colors.primaryDark,
            },
          ]}
        />
      </View>

      <View style={styles.statsRow}>
        <View>
          <Text style={styles.statLabel}>
            {t(isCompleted ? 'goals.amountUsed' : 'goals.availableBalance')}
          </Text>
          <Text style={styles.currentAmountText}>
            {formatMoney(goal.current_amount, goal.currency, localeTag)}
          </Text>
        </View>

        <View style={styles.pctBadge}>
          <Text style={styles.pctText}>{goal.percentage}%</Text>
        </View>

        <View style={styles.alignRight}>
          <Text style={styles.statLabel}>{t('goals.target')}</Text>
          <Text style={styles.targetAmountText}>
            {formatMoney(goal.target_amount, goal.currency, localeTag)}
          </Text>
        </View>
      </View>

      {goal.status === 'active' && (
        <Text style={styles.balanceHelp}>
          {goal.canComplete
            ? t('goals.balanceAfterCompletion', {
                amount: formatMoney(
                  goal.current_amount - goal.target_amount,
                  goal.currency,
                  localeTag
                ),
              })
            : t('goals.amountNeeded', {
                amount: formatMoney(goal.remainingAmount, goal.currency, localeTag),
              })}
        </Text>
      )}

      {!isCompleted && (
        <View style={styles.goalActions}>
          {goal.canComplete && (
            <Button
              title={t('goals.completeAction')}
              icon={<MaterialIcons name="check-circle-outline" size={15} color={Colors.primaryStrong} />}
              onPress={() => onComplete(goal)}
              loading={completingId === goal.id}
              disabled={!!completingId}
              style={styles.completeButton}
              textStyle={styles.completeButtonText}
            />
          )}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('goals.editTitle')}
            disabled={!!completingId}
            hitSlop={6}
            style={styles.iconActionBtn}
            onPress={() => onEdit(goal)}
          >
            <MaterialIcons name="edit" size={18} color={theme.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('goals.deleteTitle')}
            disabled={!!completingId}
            hitSlop={6}
            style={styles.iconActionBtn}
            onPress={() => onDelete(goal)}
          >
            <MaterialIcons name="delete-outline" size={18} color={Colors.expense} />
          </TouchableOpacity>
        </View>
      )}
    </Card>
  );
}
