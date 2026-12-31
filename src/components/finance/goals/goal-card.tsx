import { MaterialIcons } from '@expo/vector-icons';
import { Text, TouchableOpacity, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { FinancialGoalWithProgress } from '@/features/goals/financial-goals';
import { formatMoney } from '@/shared/money';
import { GoalsManagerStyles } from '../goals-manager.styles';
import { GOAL_TYPE_OPTIONS } from './goal-constants';

export interface GoalCardProps {
  goal: FinancialGoalWithProgress;
  completingId: string | null;
  locale: string;
  theme: typeof Colors.light;
  styles: GoalsManagerStyles;
  t: (key: string, options?: any) => string;
  onComplete: (goal: FinancialGoalWithProgress) => void;
  onEdit: (goal: FinancialGoalWithProgress) => void;
  onDelete: (goal: FinancialGoalWithProgress) => void;
}

export function GoalCard({
  goal,
  completingId,
  locale,
  theme,
  styles,
  t,
  onComplete,
  onEdit,
  onDelete,
}: GoalCardProps) {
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
            name={(goal.icon as any) || 'flag'}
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
            <MaterialIcons name="check-circle" size={14} color="#2E7D32" />
            <Text style={styles.completedText}>{t('goals.completed')}</Text>
          </View>
        ) : isOverdue ? (
          <View style={styles.overdueBadge}>
            <MaterialIcons name="error" size={14} color="#C62828" />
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
            {formatMoney(goal.current_amount, goal.currency, locale)}
          </Text>
        </View>

        <View style={styles.pctBadge}>
          <Text style={styles.pctText}>{goal.percentage}%</Text>
        </View>

        <View style={styles.alignRight}>
          <Text style={styles.statLabel}>{t('goals.target')}</Text>
          <Text style={styles.targetAmountText}>
            {formatMoney(goal.target_amount, goal.currency, locale)}
          </Text>
        </View>
      </View>

      {goal.status === 'active' && (
        <Text style={styles.balanceHelp}>
          {goal.canComplete
            ? t('goals.balanceAfterCompletion', {
                amount: formatMoney(goal.current_amount - goal.target_amount, goal.currency, locale),
              })
            : t('goals.amountNeeded', {
                amount: formatMoney(goal.remainingAmount, goal.currency, locale),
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
            style={styles.iconActionBtn}
            onPress={() => onEdit(goal)}
          >
            <MaterialIcons name="edit" size={18} color={theme.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('goals.deleteTitle')}
            disabled={!!completingId}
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
