import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ScrollView,
  StyleProp,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';

import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { getDatabase } from '@/database/database';
import { CategoryGroupRow, EntryType } from '@/database/types';
import {
  CategoryWithGroup,
  createCategory,
  getAllCategories,
  getAllCategoryGroups,
} from '@/features/categories/category-queries';
import { seedStarterCategories } from '@/features/categories/starter-templates';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { logger } from '@/shared/logger';
import { resolveMaterialIcon } from '@/shared/material-icons';
import { createCategoryPickerStyles } from './category-picker.styles';

export interface CategoryPickerProps {
  type: EntryType;
  selectedCategoryId: string | null;
  onSelectCategory: (categoryId: string | null, category?: CategoryWithGroup) => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
  allowClear?: boolean;
  onCategoriesLoaded?: (categories: CategoryWithGroup[]) => void;
}

export function CategoryPicker({
  type,
  selectedCategoryId,
  onSelectCategory,
  label,
  style,
  allowClear = false,
  onCategoriesLoaded,
}: CategoryPickerProps) {
  const theme = useTheme();
  const styles = useThemedStyles(createCategoryPickerStyles);
  const { t } = useTranslation();
  const { locale } = useLocale();
  const router = useRouter();

  const [groups, setGroups] = useState<CategoryGroupRow[]>([]);
  const [categories, setCategories] = useState<CategoryWithGroup[]>([]);
  const [isCategoryExpanded, setIsCategoryExpanded] = useState(false);
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('all');
  const [searchCatQuery, setSearchCatQuery] = useState('');

  const [isAddingCustomCat, setIsAddingCustomCat] = useState(false);
  const [customCatName, setCustomCatName] = useState('');
  const [creatingCustomCat, setCreatingCustomCat] = useState(false);

  const onSelectCategoryRef = useRef(onSelectCategory);
  const onCategoriesLoadedRef = useRef(onCategoriesLoaded);
  const selectedCategoryIdRef = useRef(selectedCategoryId);
  const focusedRef = useRef(false);
  const loadRequestRef = useRef(0);

  useEffect(() => {
    onSelectCategoryRef.current = onSelectCategory;
    onCategoriesLoadedRef.current = onCategoriesLoaded;
    selectedCategoryIdRef.current = selectedCategoryId;
  });

  const loadCategories = useCallback(async () => {
    const request = ++loadRequestRef.current;
    try {
      const [categoryGroups, categoryList] = await Promise.all([
        getAllCategoryGroups(type),
        getAllCategories(type),
      ]);
      if (!focusedRef.current || request !== loadRequestRef.current) return;
      setGroups(categoryGroups);
      setCategories(categoryList);
      onCategoriesLoadedRef.current?.(categoryList);

      const currentId = selectedCategoryIdRef.current;
      const validSelected = currentId && categoryList.some((category) => category.id === currentId);

      if (!validSelected && categoryList.length > 0 && !allowClear) {
        onSelectCategoryRef.current(categoryList[0].id, categoryList[0]);
      } else if (validSelected) {
        const activeCat = categoryList.find((category) => category.id === currentId);
        if (activeCat) {
          onSelectCategoryRef.current(activeCat.id, activeCat);
        }
      }

      setSelectedGroupFilter((previousGroupId) =>
        previousGroupId === 'all' || categoryGroups.some((group) => group.id === previousGroupId)
          ? previousGroupId
          : 'all'
      );
    } catch (e: unknown) {
      logger.warn('Failed to load categories', e);
    }
  }, [type, allowClear]);

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      void loadCategories();
      return () => {
        focusedRef.current = false;
        loadRequestRef.current += 1;
      };
    }, [loadCategories])
  );

  const handleCreateCustomCat = async () => {
    if (creatingCustomCat || !customCatName.trim()) return;
    const request = loadRequestRef.current;
    const targetGroupId =
      (selectedGroupFilter !== 'all' ? selectedGroupFilter : groups[0]?.id) || '';
    if (!targetGroupId) return;

    const targetGroup = groups.find((group) => group.id === targetGroupId) || groups[0];
    setCreatingCustomCat(true);
    try {
      const created = await createCategory({
        groupId: targetGroup.id,
        name: customCatName.trim(),
        icon: targetGroup.icon || 'category',
        color: targetGroup.color || Colors.primaryDark,
      });
      const updatedCategories = await getAllCategories(targetGroup.type);
      if (!focusedRef.current || request !== loadRequestRef.current) return;
      setCategories(updatedCategories);
      onCategoriesLoadedRef.current?.(updatedCategories);
      const createdWithGroup = updatedCategories.find((category) => category.id === created.id);
      onSelectCategoryRef.current(created.id, createdWithGroup);
      setCustomCatName('');
      setIsAddingCustomCat(false);
      setIsCategoryExpanded(false);
    } catch (createError: unknown) {
      logger.warn('Could not create custom category', createError);
    } finally {
      setCreatingCustomCat(false);
    }
  };

  const filteredCategories = useMemo(() => {
    return categories.filter((category) => {
      const matchesGroup =
        selectedGroupFilter === 'all' ||
        category.group_id === selectedGroupFilter ||
        category.group_name === selectedGroupFilter;
      const matchesSearch =
        !searchCatQuery.trim() ||
        category.name.toLowerCase().includes(searchCatQuery.toLowerCase().trim()) ||
        category.group_name.toLowerCase().includes(searchCatQuery.toLowerCase().trim());
      return matchesGroup && matchesSearch;
    });
  }, [categories, selectedGroupFilter, searchCatQuery]);

  const selectedCategory = useMemo(() => {
    return categories.find((category) => category.id === selectedCategoryId);
  }, [categories, selectedCategoryId]);

  return (
    <Card style={[styles.fieldCard, style]}>
      <View style={styles.fieldHeaderRow}>
        <Text style={styles.fieldLabel}>{label || t('transactions.category')}</Text>
        <View style={styles.catHeaderRight}>
          {allowClear && selectedCategoryId && (
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => onSelectCategoryRef.current(null, undefined)}>
              <Text style={styles.clearCatText}>{t('common.removeSelection')}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            accessibilityRole="button"
            hitSlop={8}
            accessibilityState={{ expanded: isCategoryExpanded }}
            onPress={() => setIsCategoryExpanded(!isCategoryExpanded)}
          >
            <Text style={styles.toggleCatBtnText}>
              {isCategoryExpanded
                ? t('transactions.collapse')
                : t('transactions.changeCategory')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => router.push('/(modal)/manage-categories')}>
            <Text style={styles.manageCategoryLink}>{t('transactions.manage')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {categories.length === 0 ? (
        <View style={styles.emptyCatBox}>
          <Text style={styles.emptyCatText}>{t('transactions.emptyCategories')}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            hitSlop={8}
            style={styles.seedCatBtn}
            onPress={async () => {
              const db = getDatabase();
              await seedStarterCategories(db, locale);
              await loadCategories();
            }}
          >
            <MaterialIcons name="auto-awesome" size={16} color={Colors.light.text} />
            <Text style={styles.seedCatBtnText}>
              {t('transactions.createStarterCategories')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.categoryCardBody}>
          {selectedCategory ? (
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={8}
              style={[
                styles.selectedCategoryTile,
                { borderColor: Colors.primaryDark },
              ]}
              onPress={() => setIsCategoryExpanded(!isCategoryExpanded)}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.selectedCatIconBadge,
                  { backgroundColor: Colors.primaryLight },
                ]}
              >
                <MaterialIcons
                  name={resolveMaterialIcon(selectedCategory.icon, 'category')}
                  size={20}
                  color={Colors.primaryStrong}
                />
              </View>

              <View style={styles.selectedCatInfo}>
                <Text style={styles.selectedCatName}>{selectedCategory.name}</Text>
                <Text style={styles.selectedCatGroup}>{selectedCategory.group_name}</Text>
              </View>

              <View style={styles.changeBadge}>
                <Text style={styles.changeBadgeText}>
                  {isCategoryExpanded
                    ? t('transactions.selected')
                    : t('transactions.change')}
                </Text>
                <MaterialIcons
                  name={isCategoryExpanded ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                  size={18}
                  color={Colors.primaryDark}
                />
              </View>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={8}
              style={styles.noCatTile}
              onPress={() => setIsCategoryExpanded(true)}
            >
              <MaterialIcons name="add-circle-outline" size={20} color={theme.textSecondary} />
              <Text style={styles.noCatText}>{t('transactions.chooseCategory')}</Text>
            </TouchableOpacity>
          )}

          {isCategoryExpanded && (
            <View style={styles.expandedCatPanel}>
              {categories.length > 6 && (
                <View style={styles.catSearchBox}>
                  <MaterialIcons name="search" size={16} color={theme.textSecondary} />
                  <TextInput
                    style={styles.catSearchInput}
                    placeholder={t('transactions.searchCategory')}
                    placeholderTextColor={theme.textSecondary}
                    value={searchCatQuery}
                    onChangeText={setSearchCatQuery}
                  />
                  {searchCatQuery ? (
                    <TouchableOpacity
                      hitSlop={8}
                      onPress={() => setSearchCatQuery('')}
                      accessibilityRole="button"
                      accessibilityLabel={t('datePicker.clear')}
                    >
                      <MaterialIcons name="close" size={16} color={theme.textSecondary} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              )}

              {groups.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.groupPillsRow}
                >
                  <TouchableOpacity
                    accessibilityRole="button"
                    hitSlop={8}
                    style={[
                      styles.groupPill,
                      selectedGroupFilter === 'all' && styles.activeGroupPill,
                    ]}
                    onPress={() => setSelectedGroupFilter('all')}
                    accessibilityState={{ selected: selectedGroupFilter === 'all' }}
                  >
                    <MaterialIcons
                      name="apps"
                      size={14}
                      color={selectedGroupFilter === 'all' ? Colors.light.text : theme.textSecondary}
                    />
                    <Text
                      style={[
                        styles.groupPillText,
                        selectedGroupFilter === 'all' && styles.activeGroupPillText,
                      ]}
                    >
                      {t('transactions.allCategories', { count: categories.length })}
                    </Text>
                  </TouchableOpacity>

                  {groups.map((group) => {
                    const count = categories.filter(
                      (category) => category.group_id === group.id
                    ).length;
                    const isSelected = selectedGroupFilter === group.id;
                    return (
                      <TouchableOpacity
                        accessibilityRole="button"
                        hitSlop={8}
                        key={group.id}
                        style={[styles.groupPill, isSelected && styles.activeGroupPill]}
                        onPress={() => setSelectedGroupFilter(group.id)}
                        accessibilityState={{ selected: isSelected }}
                      >
                        <MaterialIcons
                          name={resolveMaterialIcon(group.icon, 'folder')}
                          size={14}
                          color={
                            isSelected ? Colors.light.text : group.color || theme.textSecondary
                          }
                        />
                        <Text
                          style={[
                            styles.groupPillText,
                            isSelected && styles.activeGroupPillText,
                          ]}
                        >
                          {group.name} ({count})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {isAddingCustomCat ? (
                <View style={styles.quickAddCatBox}>
                  <View style={styles.quickAddCatHeader}>
                    <Text style={styles.quickAddCatTitle}>
                      {t('transactions.addChildTo', {
                        group:
                          selectedGroupFilter === 'all'
                            ? groups[0]?.name || t('transactions.commonGroup')
                            : groups.find((group) => group.id === selectedGroupFilter)?.name || '',
                      })}
                    </Text>
                    <TouchableOpacity
                      hitSlop={8}
                      onPress={() => setIsAddingCustomCat(false)}
                      accessibilityRole="button"
                      accessibilityLabel={t('common.close')}
                    >
                      <MaterialIcons name="close" size={18} color={theme.textSecondary} />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.quickAddCatInputRow}>
                    <TextInput
                      style={styles.quickAddCatInput}
                      placeholder={t('transactions.childPlaceholder')}
                      placeholderTextColor={theme.textSecondary}
                      value={customCatName}
                      onChangeText={setCustomCatName}
                      autoFocus
                    />
                    <TouchableOpacity
                      accessibilityRole="button"
                      hitSlop={8}
                      style={styles.quickAddCatSubmitBtn}
                      disabled={creatingCustomCat || !customCatName.trim()}
                      onPress={handleCreateCustomCat}
                    >
                      <Text style={styles.quickAddCatSubmitText}>
                        {creatingCustomCat ? '...' : t('categories.add')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              <ScrollView
                style={styles.catGridScroll}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.categoryGridContainer}>
                  {filteredCategories.map((category) => {
                    const isSelected = category.id === selectedCategoryId;
                    const catColor = category.color || Colors.primaryDark;
                    return (
                      <TouchableOpacity
                        accessibilityRole="button"
                        hitSlop={8}
                        key={category.id}
                        accessibilityState={{ selected: isSelected }}
                        style={[
                          styles.categoryGridItem,
                          isSelected && {
                            backgroundColor: Colors.primaryLight,
                            borderColor: Colors.primaryDark,
                          },
                        ]}
                        onPress={() => {
                          onSelectCategoryRef.current(category.id, category);
                          setIsCategoryExpanded(false);
                        }}
                      >
                        <MaterialIcons
                          name={resolveMaterialIcon(category.icon, 'category')}
                          size={16}
                          color={isSelected ? Colors.primaryStrong : catColor}
                        />
                        <Text
                          style={[
                            styles.categoryGridText,
                            isSelected && styles.selectedCategoryChipText,
                          ]}
                          numberOfLines={1}
                        >
                          {category.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  <TouchableOpacity
                    accessibilityRole="button"
                    hitSlop={8}
                    style={styles.addCustomCatBtn}
                    onPress={() => setIsAddingCustomCat(true)}
                  >
                    <MaterialIcons name="add" size={16} color={Colors.primaryDark} />
                    <Text style={styles.addCustomCatBtnText}>
                      {t('transactions.addChild')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
