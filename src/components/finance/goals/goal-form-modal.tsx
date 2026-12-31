import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { ColorPicker, PRESET_COLORS } from '@/components/ui/color-picker';
import { DatePicker } from '@/components/ui/date-picker';
import { IconPicker } from '@/components/ui/icon-picker';
import { MoneyInput } from '@/components/ui/money-input';
import { Colors } from '@/constants/theme';
import { GoalType } from '@/database/types';
import { FinancialGoalWithProgress, GoalFunds } from '@/features/goals/financial-goals';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage } from '@/shared/dialog';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { formatMoney } from '@/shared/money';
import { createGoalsManagerStyles } from '../goals-manager.styles';
import { GOAL_TYPE_OPTIONS } from './goal-constants';

const DEFAULT_GOAL_TARGET_AMOUNT = 10000000;

export interface GoalFormValues {
  name: string;
  type: GoalType;
  target_amount: number;
  target_date: string | null;
  icon: string;
  color: string;
  notes: string | null;
}

export interface GoalFormModalProps {
  visible: boolean;
  initialGoal: FinancialGoalWithProgress | null;
  funds: GoalFunds | null;
  saving: boolean;
  onSubmit: (values: GoalFormValues) => void | Promise<void>;
  onClose: () => void;
}

export function GoalFormModal(props: GoalFormModalProps) {
  return props.visible ? <GoalFormDraft key={props.initialGoal?.id ?? 'new'} {...props} /> : null;
}

function GoalFormDraft({
  visible,
  initialGoal,
  funds,
  saving,
  onSubmit,
  onClose,
}: GoalFormModalProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { localeTag } = useLocale();
  const styles = useThemedStyles(createGoalsManagerStyles);

  const [goalName, setGoalName] = useState(initialGoal?.name ?? '');
  const [goalType, setGoalType] = useState<GoalType>(initialGoal?.type ?? 'saving');
  const [targetAmount, setTargetAmount] = useState<number>(
    initialGoal?.target_amount ?? DEFAULT_GOAL_TARGET_AMOUNT
  );
  const [targetDate, setTargetDate] = useState<string>(initialGoal?.target_date ?? '');
  const [goalIcon, setGoalIcon] = useState<string>(initialGoal?.icon || 'savings');
  const [goalColor, setGoalColor] = useState<string>(initialGoal?.color || PRESET_COLORS[9]);
  const notes = initialGoal?.notes ?? '';

  const isEditing = Boolean(initialGoal);

  const handleSave = () => {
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

    void onSubmit({
      name: goalName.trim(),
      type: goalType,
      target_amount: safeTarget,
      target_date: targetDate.trim() || null,
      icon: goalIcon,
      color: goalColor,
      notes: notes.trim() || null,
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.modalRoot} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView behavior="padding" style={styles.keyboardAvoid}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {isEditing ? t('goals.editTitle') : t('goals.createTitle')}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <MaterialIcons name="close" size={22} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('goals.name')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={t('goals.namePlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={goalName}
                onChangeText={setGoalName}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('goals.type')}</Text>
              <View style={styles.typeRow}>
                {GOAL_TYPE_OPTIONS.map((item) => {
                  const isSelected = goalType === item.type;
                  return (
                    <TouchableOpacity
                      key={item.type}
                      style={[styles.typeChip, isSelected && styles.selectedTypeChip]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => {
                        setGoalType(item.type);
                        setGoalIcon(item.icon);
                      }}
                    >
                      <MaterialIcons
                        name={resolveMaterialIcon(item.icon, 'flag')}
                        size={16}
                        color={isSelected ? Colors.light.text : theme.textSecondary}
                      />
                      <Text
                        style={[styles.typeChipText, isSelected && styles.selectedTypeChipText]}
                      >
                        {t(item.labelKey)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <MoneyInput
              label={t('goals.targetAmount')}
              valueMinor={targetAmount}
              onChangeMinor={setTargetAmount}
              currency={funds?.currency || 'VND'}
            />

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('goals.availableBalance')}</Text>
              <Text style={styles.currentAmountText}>
                {funds
                  ? formatMoney(funds.balance, funds.currency, localeTag)
                  : t('common.loading')}
              </Text>
              <Text style={styles.balanceHelp}>{t('goals.balanceHelp')}</Text>
            </View>

            <View style={styles.formGroup}>
              <DatePicker
                label={t('goals.targetDate')}
                placeholder={t('goals.targetDatePlaceholder')}
                value={targetDate}
                onChange={setTargetDate}
                allowClear
              />
            </View>

            <ColorPicker
              label={t('goals.pickColor')}
              selectedColor={goalColor}
              onSelectColor={setGoalColor}
            />

            <IconPicker
              label={t('goals.pickIcon')}
              selectedIcon={goalIcon}
              selectedColor={goalColor}
              onSelectIcon={setGoalIcon}
            />
          </ScrollView>

          <View style={styles.modalFooter}>
            <Button
              title={t('goals.save')}
              variant="primary"
              onPress={handleSave}
              loading={saving}
              disabled={!funds || saving}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
