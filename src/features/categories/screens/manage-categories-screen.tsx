import { MaterialIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PRESET_COLORS } from '@/components/ui/color-picker';
import { Colors } from '@/constants/theme';
import { CategoryGroupRow, CategoryRow } from '@/database/types';
import {
  CategoryWithGroup,
  archiveCategory,
  archiveCategoryGroup,
  deleteCategory,
  getAllCategories,
  getAllCategoryGroups,
  getCategoryTransactionCount,
} from '@/features/categories/category-queries';
import { CategoryFormModal } from '@/features/categories/components/category-form-modal';
import { CategoryGroupFormModal } from '@/features/categories/components/category-group-form-modal';
import { StarterTemplatesModal } from '@/features/categories/components/starter-templates-modal';
import { createManageCategoriesStyles } from '@/features/categories/manage-categories.styles';
import { useSafeBack } from '@/hooks/use-safe-back';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { logger } from '@/shared/logger';
import { resolveMaterialIcon } from '@/shared/material-icons';

export default function ManageCategoriesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createManageCategoriesStyles);
  const closeModal = useSafeBack('/(main)/more');

  const [groups, setGroups] = useState<CategoryGroupRow[]>([]);
  const [categories, setCategories] = useState<CategoryWithGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const [templateModalVisible, setTemplateModalVisible] = useState(false);

  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryRow | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [initialCategoryColor, setInitialCategoryColor] = useState(PRESET_COLORS[0]);

  const [groupModalVisible, setGroupModalVisible] = useState(false);
  const [editingGroup, setEditingGroup] = useState<CategoryGroupRow | null>(null);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(() =>
    Promise.all([getAllCategoryGroups(), getAllCategories()]).then(([grps, cats]) => {
      if (!mountedRef.current) return;
      setGroups(grps);
      setCategories(cats);
    }).catch((error: unknown) => {
      logger.warn('Could not load categories', error);
    }).finally(() => {
      if (mountedRef.current) {
        setLoading(false);
      }
    }), []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openAddCategory = (groupId: string) => {
    const group = groups.find((g) => g.id === groupId);
    setSelectedGroupId(groupId);
    setEditingCategory(null);
    setInitialCategoryColor(group?.color || PRESET_COLORS[0]);
    setCategoryModalVisible(true);
  };

  const openEditCategory = (cat: CategoryRow) => {
    setEditingCategory(cat);
    setSelectedGroupId(cat.group_id);
    setInitialCategoryColor(cat.color || PRESET_COLORS[0]);
    setCategoryModalVisible(true);
  };

  const runCategoryAction = async (action: () => Promise<unknown>) => {
    if (!mountedRef.current) return;
    try {
      await action();
      await loadData();
    } catch (error: unknown) {
      logger.warn('Failed to update category data', error);
      if (mountedRef.current) alertMessage(t('common.error'), t('categories.saveError'));
    }
  };

  const handleDeleteCategory = async (cat: CategoryRow) => {
    try {
      const txCount = await getCategoryTransactionCount(cat.id);
      if (!mountedRef.current) return;
      if (txCount > 0) {
        confirmAction(
          t('categories.archiveTitle'),
          t('categories.archiveDescription', { name: cat.name, count: txCount }),
          () => runCategoryAction(() => archiveCategory(cat.id)),
          t('categories.archiveConfirm'),
          t('common.cancel')
        );
      } else {
        confirmAction(
          t('categories.deleteTitle'),
          t('categories.deleteDescription', { name: cat.name }),
          () => runCategoryAction(() => deleteCategory(cat.id)),
          t('common.delete'),
          t('common.cancel')
        );
      }
    } catch (error: unknown) {
      logger.warn('Failed to inspect category before deletion', error);
      alertMessage(t('common.error'), t('categories.saveError'));
    }
  };

  const openAddGroup = () => {
    setEditingGroup(null);
    setGroupModalVisible(true);
  };

  const openEditGroup = (group: CategoryGroupRow) => {
    setEditingGroup(group);
    setGroupModalVisible(true);
  };

  const handleDeleteGroup = (group: CategoryGroupRow) => {
    confirmAction(
      t('categories.deleteGroupTitle'),
      t('categories.deleteGroupDescription', { name: group.name }),
      () => runCategoryAction(() => archiveCategoryGroup(group.id)),
      t('categories.deleteGroup'),
      t('common.cancel')
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('categories.title')}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={6}
          onPress={closeModal}
          style={styles.closeBtn}
        >
          <MaterialIcons name="close" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {loading ? <ActivityIndicator color={Colors.primaryStrong} /> : null}
        <View style={styles.topActions}>
          <Button
            title={t('categories.addGroup')}
            variant="outline"
            icon={<MaterialIcons name="create-new-folder" size={18} color={Colors.primaryDark} />}
            onPress={openAddGroup}
            style={styles.actionBtnHalf}
          />
          <Button
            title={t('categories.templates')}
            variant="primary"
            icon={<MaterialIcons name="auto-awesome" size={18} color="#1A1C2E" />}
            onPress={() => setTemplateModalVisible(true)}
            style={styles.actionBtnHalf}
          />
        </View>

        {groups.map((group) => {
          const groupCats = categories.filter((c) => c.group_id === group.id);
          const isIncome = group.type === 'income';

          return (
            <Card key={group.id} style={styles.groupCard}>
              <View style={styles.groupHeader}>
                <View
                  style={[
                    styles.groupIconBadge,
                    { backgroundColor: group.color || Colors.primaryDark },
                  ]}
                >
                  <MaterialIcons
                    name={resolveMaterialIcon(
                      group.icon,
                      isIncome ? 'account-balance-wallet' : 'folder'
                    )}
                    size={18}
                    color="#FFFFFF"
                  />
                </View>

                <View style={styles.groupTitleInfo}>
                  <Text style={styles.groupName}>{group.name}</Text>
                  <Text style={styles.groupSubtitle}>
                    {t(isIncome ? 'categories.incomeFlow' : 'categories.expenseFlow')} ·{' '}
                    {t('categories.categoryCount', { count: groupCats.length })}
                  </Text>
                </View>

                <View style={styles.groupActionBtns}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${t('common.edit')} ${group.name}`}
                    hitSlop={6}
                    style={styles.iconBtn}
                    onPress={() => openEditGroup(group)}
                  >
                    <MaterialIcons name="edit" size={18} color={theme.textSecondary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${t('categories.deleteGroupTitle')}: ${group.name}`}
                    hitSlop={6}
                    style={styles.iconBtn}
                    onPress={() => handleDeleteGroup(group)}
                  >
                    <MaterialIcons name="delete-outline" size={18} color={Colors.expense} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${t('categories.newCategory')}: ${group.name}`}
                    hitSlop={6}
                    style={styles.addCategoryChip}
                    onPress={() => openAddCategory(group.id)}
                  >
                    <MaterialIcons name="add" size={16} color={Colors.primaryDark} />
                    <Text style={styles.addCategoryText}>{t('categories.add')}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.categoryList}>
                {groupCats.length === 0 ? (
                  <Text style={styles.emptyGroupText}>{t('categories.emptyGroup')}</Text>
                ) : (
                  groupCats.map((cat) => (
                    <View key={cat.id} style={styles.categoryItem}>
                      <View
                        style={[
                          styles.catColorDot,
                          { backgroundColor: cat.color || Colors.primaryDark },
                        ]}
                      >
                        <MaterialIcons
                          name={resolveMaterialIcon(cat.icon, 'category')}
                          size={14}
                          color="#FFFFFF"
                        />
                      </View>

                      <Text style={styles.catName} numberOfLines={1}>
                        {cat.name}
                      </Text>

                      <View style={styles.catActions}>
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`${t('categories.editCategory')}: ${cat.name}`}
                          hitSlop={6}
                          style={styles.iconBtn}
                          onPress={() => openEditCategory(cat)}
                        >
                          <MaterialIcons name="edit" size={18} color={theme.textSecondary} />
                        </TouchableOpacity>

                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={`${t('categories.deleteTitle')}: ${cat.name}`}
                          hitSlop={6}
                          style={styles.iconBtn}
                          onPress={() => handleDeleteCategory(cat)}
                        >
                          <MaterialIcons name="delete-outline" size={18} color={Colors.expense} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </Card>
          );
        })}
      </ScrollView>

      <CategoryFormModal
        visible={categoryModalVisible}
        groups={groups}
        editingCategory={editingCategory}
        initialGroupId={selectedGroupId}
        initialColor={initialCategoryColor}
        onClose={() => setCategoryModalVisible(false)}
        onSaved={loadData}
      />

      <CategoryGroupFormModal
        visible={groupModalVisible}
        editingGroup={editingGroup}
        onClose={() => setGroupModalVisible(false)}
        onSaved={loadData}
      />

      <StarterTemplatesModal
        visible={templateModalVisible}
        groups={groups}
        onClose={() => setTemplateModalVisible(false)}
        onTemplatesAdded={loadData}
      />
    </SafeAreaView>
  );
}
