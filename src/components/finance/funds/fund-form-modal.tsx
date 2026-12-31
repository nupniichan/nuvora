import { MaterialIcons } from '@expo/vector-icons';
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
import { ColorPicker } from '@/components/ui/color-picker';
import { IconPicker } from '@/components/ui/icon-picker';
import { MoneyInput } from '@/components/ui/money-input';
import { Colors } from '@/constants/theme';
import { FundsManagerStyles } from '../funds-manager.styles';

export interface FundFormModalProps {
  visible: boolean;
  isEditing: boolean;
  name: string;
  description: string;
  icon: string;
  color: string;
  hasTarget: boolean;
  targetAmount: number;
  currency: string;
  saving: boolean;
  theme: typeof Colors.light;
  styles: FundsManagerStyles;
  t: (key: string, options?: any) => string;
  onChangeName: (value: string) => void;
  onChangeDescription: (value: string) => void;
  onChangeIcon: (value: string) => void;
  onChangeColor: (value: string) => void;
  onToggleTarget: () => void;
  onChangeTargetAmount: (value: number) => void;
  onSave: () => void;
  onClose: () => void;
}

export function FundFormModal({
  visible,
  isEditing,
  name,
  description,
  icon,
  color,
  hasTarget,
  targetAmount,
  currency,
  saving,
  theme,
  styles,
  t,
  onChangeName,
  onChangeDescription,
  onChangeIcon,
  onChangeColor,
  onToggleTarget,
  onChangeTargetAmount,
  onSave,
  onClose,
}: FundFormModalProps) {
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
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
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
                onChangeText={onChangeName}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('funds.description')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={t('funds.descriptionPlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={description}
                onChangeText={onChangeDescription}
              />
            </View>

            <View style={styles.formGroup}>
              <IconPicker
                label={t('funds.pickIcon')}
                selectedIcon={icon}
                onSelectIcon={onChangeIcon}
              />
            </View>

            <View style={styles.formGroup}>
              <ColorPicker
                label={t('funds.pickColor')}
                selectedColor={color}
                onSelectColor={onChangeColor}
              />
            </View>

            <View style={styles.targetToggleRow}>
              <TouchableOpacity
                style={styles.checkboxBtn}
                onPress={onToggleTarget}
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
                  onChangeMinor={onChangeTargetAmount}
                />
              </View>
            )}
          </ScrollView>

          <View style={styles.modalFooter}>
            <Button
              title={t('funds.save')}
              variant="primary"
              onPress={onSave}
              loading={saving}
              disabled={!name.trim()}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
