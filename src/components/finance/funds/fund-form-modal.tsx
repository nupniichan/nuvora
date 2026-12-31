import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { ColorPicker, PRESET_COLORS } from '@/components/ui/color-picker';
import { IconPicker } from '@/components/ui/icon-picker';
import { MoneyInput } from '@/components/ui/money-input';
import { Colors } from '@/constants/theme';
import { FundRow } from '@/database/types';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage } from '@/shared/dialog';
import { createFundsManagerStyles } from '../funds-manager.styles';

const DEFAULT_TARGET_AMOUNT = 5000000;

export interface FundFormValues {
  name: string;
  description: string | null;
  icon: string;
  color: string;
  targetAmount: number | null;
}

export interface FundFormModalProps {
  visible: boolean;
  initialFund: FundRow | null;
  currency: string;
  saving: boolean;
  onSubmit: (values: FundFormValues) => void | Promise<void>;
  onClose: () => void;
}

export function FundFormModal(props: FundFormModalProps) {
  return props.visible ? <FundFormDraft key={props.initialFund?.id ?? 'new'} {...props} /> : null;
}

function FundFormDraft({
  visible,
  initialFund,
  currency,
  saving,
  onSubmit,
  onClose,
}: FundFormModalProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createFundsManagerStyles);

  const [name, setName] = useState(initialFund?.name ?? '');
  const [description, setDescription] = useState(initialFund?.description ?? '');
  const [icon, setIcon] = useState(initialFund?.icon || 'savings');
  const [color, setColor] = useState(initialFund?.color || PRESET_COLORS[9]);
  const [hasTarget, setHasTarget] = useState(
    initialFund !== null && initialFund.target_amount !== null && initialFund.target_amount > 0
  );
  const [targetAmount, setTargetAmount] = useState<number>(
    initialFund?.target_amount || DEFAULT_TARGET_AMOUNT
  );

  const isEditing = Boolean(initialFund);

  const handleSave = () => {
    if (saving) return;
    if (!name.trim()) {
      alertMessage(t('common.notice'), t('funds.nameRequired'));
      return;
    }
    void onSubmit({
      name: name.trim(),
      description: description.trim() || null,
      icon,
      color,
      targetAmount: hasTarget && targetAmount > 0 ? targetAmount : null,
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
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>
            {t(isEditing ? 'funds.editTitle' : 'funds.createTitle')}
          </Text>
          <TouchableOpacity
            hitSlop={8}
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <MaterialIcons name="close" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardAvoid}
        >
          <ScrollView
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('funds.name')} *</Text>
              <TextInput
                style={styles.textInput}
                placeholder={t('funds.namePlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={name}
                onChangeText={setName}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('funds.description')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={t('funds.descriptionPlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={description}
                onChangeText={setDescription}
              />
            </View>

            <View style={styles.formGroup}>
              <IconPicker
                label={t('funds.pickIcon')}
                selectedIcon={icon}
                onSelectIcon={setIcon}
              />
            </View>

            <View style={styles.formGroup}>
              <ColorPicker
                label={t('funds.pickColor')}
                selectedColor={color}
                onSelectColor={setColor}
              />
            </View>

            <View style={styles.targetToggleRow}>
              <TouchableOpacity
                hitSlop={8}
                style={styles.checkboxBtn}
                onPress={() => setHasTarget((prev) => !prev)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: hasTarget }}
              >
                <MaterialIcons
                  name={hasTarget ? 'check-box' : 'check-box-outline-blank'}
                  size={20}
                  color={hasTarget ? Colors.primaryStrong : theme.textSecondary}
                />
                <Text style={styles.checkboxLabel}>{t('funds.targetAmount')}</Text>
              </TouchableOpacity>
            </View>

            {hasTarget && (
              <View style={styles.formGroup}>
                <MoneyInput
                  label={t('funds.targetAmount')}
                  currency={currency}
                  valueMinor={targetAmount}
                  onChangeMinor={setTargetAmount}
                />
              </View>
            )}
          </ScrollView>

          <View style={styles.modalFooter}>
            <Button
              title={t('funds.save')}
              variant="primary"
              onPress={handleSave}
              loading={saving}
              disabled={!name.trim()}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
