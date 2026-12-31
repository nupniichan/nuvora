import { MaterialIcons } from '@expo/vector-icons';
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
import { ColorPicker } from '@/components/ui/color-picker';
import { DatePicker } from '@/components/ui/date-picker';
import { IconPicker } from '@/components/ui/icon-picker';
import { MoneyInput } from '@/components/ui/money-input';
import { Colors } from '@/constants/theme';
import { GoalType } from '@/database/types';
import { GoalFunds } from '@/features/goals/financial-goals';
import { formatMoney } from '@/shared/money';
import { GoalsManagerStyles } from '../goals-manager.styles';
import { GOAL_TYPE_OPTIONS } from './goal-constants';

export interface GoalFormModalProps {
  visible: boolean;
  isEditing: boolean;
  goalName: string;
  goalType: GoalType;
  targetAmount: number;
  targetDate: string;
  goalIcon: string;
  goalColor: string;
  funds: GoalFunds | null;
  saving: boolean;
  locale: string;
  theme: typeof Colors.light;
  styles: GoalsManagerStyles;
  t: (key: string, options?: any) => string;
  onChangeName: (value: string) => void;
  onChangeType: (type: GoalType, icon: string) => void;
  onChangeTargetAmount: (value: number) => void;
  onChangeTargetDate: (value: string) => void;
  onChangeColor: (color: string) => void;
  onChangeIcon: (icon: string) => void;
  onSave: () => void;
  onClose: () => void;
}

export function GoalFormModal({
  visible,
  isEditing,
  goalName,
  goalType,
  targetAmount,
  targetDate,
  goalIcon,
  goalColor,
  funds,
  saving,
  locale,
  theme,
  styles,
  t,
  onChangeName,
  onChangeType,
  onChangeTargetAmount,
  onChangeTargetDate,
  onChangeColor,
  onChangeIcon,
  onSave,
  onClose,
}: GoalFormModalProps) {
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
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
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
                onChangeText={onChangeName}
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
                      onPress={() => onChangeType(item.type, item.icon)}
                    >
                      <MaterialIcons
                        name={item.icon as any}
                        size={16}
                        color={isSelected ? '#1A1C2E' : theme.textSecondary}
                      />
                      <Text style={[styles.typeChipText, isSelected && styles.selectedTypeChipText]}>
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
              onChangeMinor={onChangeTargetAmount}
              currency={funds?.currency || 'VND'}
            />

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('goals.availableBalance')}</Text>
              <Text style={styles.currentAmountText}>
                {funds ? formatMoney(funds.balance, funds.currency, locale) : t('common.loading')}
              </Text>
              <Text style={styles.balanceHelp}>{t('goals.balanceHelp')}</Text>
            </View>

            <View style={styles.formGroup}>
              <DatePicker
                label={t('goals.targetDate')}
                placeholder={t('goals.targetDatePlaceholder')}
                value={targetDate}
                onChange={onChangeTargetDate}
                allowClear
              />
            </View>

            <ColorPicker
              label={t('goals.pickColor')}
              selectedColor={goalColor}
              onSelectColor={onChangeColor}
            />

            <IconPicker
              label={t('goals.pickIcon')}
              selectedIcon={goalIcon}
              selectedColor={goalColor}
              onSelectIcon={onChangeIcon}
            />
          </ScrollView>

          <View style={styles.modalFooter}>
            <Button
              title={t('goals.save')}
              variant="primary"
              onPress={onSave}
              loading={saving}
              disabled={!funds || saving}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
