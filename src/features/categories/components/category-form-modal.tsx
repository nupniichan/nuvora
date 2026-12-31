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
import { CategoryGroupRow, CategoryRow } from '@/database/types';
import { createCategory, updateCategory } from '@/features/categories/category-queries';
import { createManageCategoriesStyles } from '@/features/categories/manage-categories.styles';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage } from '@/shared/dialog';
import { logger } from '@/shared/logger';
import { resolveMaterialIcon } from '@/shared/material-icons';

export interface CategoryFormModalProps {
  visible: boolean;
  groups: CategoryGroupRow[];
  editingCategory: CategoryRow | null;
  initialGroupId: string;
  initialColor?: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function CategoryFormModal(props: CategoryFormModalProps) {
  return props.visible ? <CategoryForm {...props} /> : null;
}

function CategoryForm({
  visible,
  groups,
  editingCategory,
  initialGroupId,
  initialColor,
  onClose,
  onSaved,
}: CategoryFormModalProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createManageCategoriesStyles);

  const [name, setName] = useState(editingCategory?.name ?? '');
  const [selectedGroupId, setSelectedGroupId] = useState(editingCategory?.group_id ?? initialGroupId);
  const [icon, setIcon] = useState(editingCategory?.icon || 'category');
  const [color, setColor] = useState(editingCategory?.color || initialColor || PRESET_COLORS[0]);
  const [saving, setSaving] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const handleSave = async () => {
    if (saving) return;
    if (!name.trim()) {
      alertMessage(t('common.notice'), t('categories.nameRequired'));
      return;
    }

    setSaving(true);
    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, {
          name: name.trim(),
          icon,
          color,
          groupId: selectedGroupId,
        });
      } else {
        await createCategory({
          groupId: selectedGroupId,
          name: name.trim(),
          icon,
          color,
        });
      }
      await onSaved();
      if (mountedRef.current) onClose();
    } catch (err: unknown) {
      logger.warn('Failed to save category', err);
      if (mountedRef.current) alertMessage(t('common.error'), t('categories.saveError'));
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
              {t(editingCategory ? 'categories.editCategory' : 'categories.newCategory')}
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
              <Text style={styles.formLabel}>{t('categories.categoryName')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder={t('categories.categoryPlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={name}
                onChangeText={setName}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>{t('categories.belongsTo')}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {groups.map((grp) => {
                  const isSelected = grp.id === selectedGroupId;
                  return (
                    <TouchableOpacity
                      key={grp.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      style={[styles.groupSelectChip, isSelected && styles.selectedGroupSelectChip]}
                      onPress={() => setSelectedGroupId(grp.id)}
                    >
                      <Text
                        style={[
                          styles.groupSelectText,
                          isSelected && styles.selectedGroupSelectText,
                        ]}
                      >
                        {grp.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <ColorPicker
              label={t('categories.pickColor')}
              selectedColor={color}
              onSelectColor={setColor}
            />

            <IconPicker
              label={t('categories.pickIcon')}
              selectedIcon={icon}
              selectedColor={color}
              onSelectIcon={setIcon}
            />

            <View style={styles.previewCard}>
              <Text style={styles.previewLabel}>{t('categories.preview')}</Text>
              <View style={styles.previewRow}>
                <View style={[styles.previewBadge, { backgroundColor: color }]}>
                  <MaterialIcons
                    name={resolveMaterialIcon(icon, 'category')}
                    size={20}
                    color="#FFFFFF"
                  />
                </View>
                <Text style={styles.previewName}>{name || t('categories.previewName')}</Text>
              </View>
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <Button
              title={t('categories.saveCategory')}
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
