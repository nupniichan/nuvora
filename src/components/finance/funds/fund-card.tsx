import { MaterialIcons } from '@expo/vector-icons';
import { Text, TouchableOpacity, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { FundRow } from '@/database/types';
import { formatMoney } from '@/shared/money';
import { FundsManagerStyles } from '../funds-manager.styles';

export interface FundCardProps {
  fund: FundRow;
  index: number;
  totalCount: number;
  locale: string;
  theme: typeof Colors.light;
  styles: FundsManagerStyles;
  t: (key: string, options?: any) => string;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onDeposit: (fund: FundRow) => void;
  onWithdraw: (fund: FundRow) => void;
  onTransfer: (fund: FundRow) => void;
  onOpenHistory: (fund: FundRow) => void;
  onEdit: (fund: FundRow) => void;
  onDelete: (fund: FundRow) => void;
}

export function FundCard({
  fund,
  index,
  totalCount,
  locale,
  theme,
  styles,
  t,
  onMoveUp,
  onMoveDown,
  onDeposit,
  onWithdraw,
  onTransfer,
  onOpenHistory,
  onEdit,
  onDelete,
}: FundCardProps) {
  const hasTargetAmount = fund.target_amount !== null && fund.target_amount > 0;
  const targetVal = hasTargetAmount ? fund.target_amount! : 1;
  const currentVal = Math.max(0, fund.balance);
  const percentage = hasTargetAmount
    ? currentVal >= targetVal
      ? 100
      : Math.floor((currentVal / targetVal) * 100)
    : null;

  return (
    <Card style={styles.fundCard}>
      <View style={styles.fundCardHeader}>
        <View
          style={[
            styles.fundIconBadge,
            { backgroundColor: fund.color || Colors.primaryDark },
          ]}
        >
          <MaterialIcons
            name={(fund.icon as any) || 'savings'}
            size={20}
            color="#FFFFFF"
          />
        </View>

        <View style={styles.fundHeaderInfo}>
          <Text style={styles.fundName}>{fund.name}</Text>
          {fund.description ? (
            <Text style={styles.fundDesc} numberOfLines={1}>
              {fund.description}
            </Text>
          ) : null}
        </View>

        <View style={styles.reorderGroup}>
          {index > 0 && (
            <TouchableOpacity
              onPress={() => onMoveUp(index)}
              style={styles.reorderBtn}
              accessibilityRole="button"
              accessibilityLabel="Move up"
            >
              <MaterialIcons name="arrow-upward" size={16} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
          {index < totalCount - 1 && (
            <TouchableOpacity
              onPress={() => onMoveDown(index)}
              style={styles.reorderBtn}
              accessibilityRole="button"
              accessibilityLabel="Move down"
            >
              <MaterialIcons name="arrow-downward" size={16} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {hasTargetAmount && percentage !== null && (
        <View style={styles.progressSection}>
          <View style={styles.progressContainer}>
            <View
              style={[
                styles.progressBar,
                {
                  width: `${percentage}%`,
                  backgroundColor: percentage >= 100 ? Colors.income : fund.color || Colors.primaryDark,
                },
              ]}
            />
          </View>
          <View style={styles.targetRow}>
            <Text style={styles.targetLabel}>
              {t('funds.targetProgress', { percent: percentage })}
            </Text>
            <Text style={styles.targetValue}>
              {formatMoney(fund.target_amount!, fund.currency, locale)}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.balanceRow}>
        <Text style={styles.balanceLabel}>{t('funds.currentBalance')}</Text>
        <Text style={styles.balanceValue}>
          {formatMoney(fund.balance, fund.currency, locale)}
        </Text>
      </View>

      <View style={styles.actionsGrid}>
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => onDeposit(fund)}
          accessibilityRole="button"
        >
          <MaterialIcons name="add-circle-outline" size={16} color={Colors.primaryStrong} />
          <Text style={styles.actionBtnText}>{t('funds.deposit')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => onWithdraw(fund)}
          accessibilityRole="button"
        >
          <MaterialIcons name="remove-circle-outline" size={16} color={Colors.primaryStrong} />
          <Text style={styles.actionBtnText}>{t('funds.withdraw')}</Text>
        </TouchableOpacity>

        {totalCount > 1 && (
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => onTransfer(fund)}
            accessibilityRole="button"
          >
            <MaterialIcons name="swap-horiz" size={16} color={Colors.primaryStrong} />
            <Text style={styles.actionBtnText}>{t('funds.transfer')}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => onOpenHistory(fund)}
          accessibilityRole="button"
        >
          <MaterialIcons name="history" size={16} color={theme.textSecondary} />
          <Text style={styles.actionBtnText}>{t('funds.transactions')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconOnlyBtn}
          onPress={() => onEdit(fund)}
          accessibilityRole="button"
          accessibilityLabel={t('common.edit')}
        >
          <MaterialIcons name="edit" size={16} color={theme.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconOnlyBtn}
          onPress={() => onDelete(fund)}
          accessibilityRole="button"
          accessibilityLabel={t('common.delete')}
        >
          <MaterialIcons name="delete-outline" size={16} color={Colors.expense} />
        </TouchableOpacity>
      </View>
    </Card>
  );
}
