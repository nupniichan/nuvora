import { MaterialIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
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
import { IconPicker } from '@/components/ui/icon-picker';
import { Colors } from '@/constants/theme';
import { CategoryGroupRow, CategoryType } from '@/database/types';
import { createCategoryGroup, updateCategoryGroup } from '@/features/categories/category-queries';
import { createManageCategoriesStyles } from '@/features/categories/manage-categories.styles';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage } from '@/shared/dialog';
import { logger } from '@/shared/logger';

export interface CategoryGroupFormModalProps {
  visible: boolean;
  editingGroup: CategoryGroupRow | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function CategoryGroupFormModal(props: CategoryGroupFormModalProps) {
  return props.visible ? <CategoryGroupForm {...props} /> : null;
}

function CategoryGroupForm({
  visible,
  editingGroup,
  onClose,
  onSaved,
}: CategoryGroupFormModalProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createManageCategoriesStyles);

  const [name, setName] = useState(editingGroup?.name ?? '');
  const [type, setType] = useState<CategoryType>(editingGroup?.type ?? 'expense');
  const [icon, setIcon] = useState(editingGroup?.icon || 'folder');
  const [color, setColor] = useState(editingGroup?.color || PRESET_COLORS[5]);
  const [saving, setSaving] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const handleSave = async () => {
    if (saving) return;
    if (!name.trim()) {
      alertMessage(t('common.notice'), t('categories.groupNameRequired'));
      return;
    }

    setSaving(true);
    try {
      if (editingGroup) {
        await updateCategoryGroup(editingGroup.id, {
          name: name.trim(),
          type,
          icon,
          color,
        });
      } else {
        await createCategoryGroup({
          name: name.trim(),
          type,
          icon,
          color,
        });
      }
      await onSaved();
      if (mountedRef.current) onClose();
    } catch (err: unknown) {
      logger.warn('Failed to save category group', err);
      if (mountedRef.current) alertMessage(t('common.error'), t('categories.saveGroupError'));
    } finally {
      if (mountedRef.current) setSaving(false);
    }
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
              {editingGroup ? t('common.edit') : t('categories.newGroup')}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={6}
              onPress={onClose}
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
              <Text style={styles.formLabel}>{t('categories.groupName')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={t('categories.groupPlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={name}
                onChangeText={setName}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('categories.cashflowType')}</Text>
              <View style={styles.flowTypeRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected: type === 'expense' }}
                  style={[styles.flowTypeBtn, type === 'expense' && styles.activeExpenseFlow]}
                  onPress={() => setType('expense')}
                >
                  <MaterialIcons
                    name="arrow-downward"
                    size={16}
                    color={type === 'expense' ? Colors.expense : theme.textSecondary}
                  />
                  <Text style={[styles.flowTypeText, type === 'expense' && styles.activeFlowText]}>
                    {t('categories.expenseFlowFull')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={{ selected: type === 'income' }}
                  style={[styles.flowTypeBtn, type === 'income' && styles.activeIncomeFlow]}
                  onPress={() => setType('income')}
                >
                  <MaterialIcons
                    name="arrow-upward"
                    size={16}
                    color={type === 'income' ? Colors.income : theme.textSecondary}
                  />
                  <Text style={[styles.flowTypeText, type === 'income' && styles.activeFlowText]}>
                    {t('categories.incomeFlowFull')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <ColorPicker
              label={t('categories.pickGroupColor')}
              selectedColor={color}
              onSelectColor={setColor}
            />

            <IconPicker
              label={t('categories.pickGroupIcon')}
              selectedIcon={icon}
              selectedColor={color}
              onSelectIcon={setIcon}
            />
          </ScrollView>

          <View style={styles.modalFooter}>
            <Button
              title={t(editingGroup ? 'common.save' : 'categories.createGroup')}
              variant="primary"
              loading={saving}
              disabled={saving}
              onPress={handleSave}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
