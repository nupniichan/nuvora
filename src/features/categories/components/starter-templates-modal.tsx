import { MaterialIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { getDatabase } from '@/database/database';
import { CategoryGroupRow } from '@/database/types';
import { createManageCategoriesStyles } from '@/features/categories/manage-categories.styles';
import {
  STARTER_TEMPLATES,
  StarterGroupTemplate,
  seedSingleGroupTemplate,
  seedStarterCategories,
} from '@/features/categories/starter-templates';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { alertMessage, confirmAction } from '@/shared/dialog';
import { logger } from '@/shared/logger';
import { resolveMaterialIcon } from '@/shared/material-icons';

export interface StarterTemplatesModalProps {
  visible: boolean;
  groups: CategoryGroupRow[];
  onClose: () => void;
  onTemplatesAdded: () => Promise<void> | void;
}

export function StarterTemplatesModal(props: StarterTemplatesModalProps) {
  return props.visible ? <StarterTemplates {...props} /> : null;
}

function StarterTemplates({
  visible,
  groups,
  onClose,
  onTemplatesAdded,
}: StarterTemplatesModalProps) {
  const { t } = useTranslation();
  const { locale, isVi } = useLocale();
  const theme = useTheme();
  const styles = useThemedStyles(createManageCategoriesStyles);

  const [addingTemplate, setAddingTemplate] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const handleAddTemplate = async (template: StarterGroupTemplate) => {
    if (addingTemplate) return;
    setAddingTemplate(true);
    try {
      const db = getDatabase();
      await seedSingleGroupTemplate(db, template, locale);
      await onTemplatesAdded();
      if (!mountedRef.current) return;
      const templateName = isVi ? template.nameVi : template.nameEn;
      alertMessage(
        t('common.success'),
        t('categories.templateCreated', {
          name: templateName,
          count: template.categories.length,
        })
      );
    } catch (err: unknown) {
      logger.warn('Failed to add category template', err);
      if (mountedRef.current) alertMessage(t('common.error'), t('categories.templateCreateError'));
    } finally {
      if (mountedRef.current) setAddingTemplate(false);
    }
  };

  const handleAddAllTemplates = () => {
    if (addingTemplate) return;
    confirmAction(
      t('categories.addAllTitle'),
      t('categories.addAllConfirm'),
      async () => {
        if (!mountedRef.current) return;
        setAddingTemplate(true);
        try {
          const db = getDatabase();
          await seedStarterCategories(db, locale);
          await onTemplatesAdded();
          if (!mountedRef.current) return;
          onClose();
          alertMessage(t('common.success'), t('categories.allCreated'));
        } catch (err: unknown) {
          logger.warn('Failed to add all category templates', err);
          if (mountedRef.current) alertMessage(t('common.error'), t('categories.allCreateError'));
        } finally {
          if (mountedRef.current) setAddingTemplate(false);
        }
      },
      t('categories.addAll'),
      t('common.cancel')
    );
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
          <View>
            <Text style={styles.modalTitle}>{t('categories.templateTitle')}</Text>
            <Text style={styles.modalSubtitle}>{t('categories.templateSubtitle')}</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={6}
            onPress={onClose}
          >
            <MaterialIcons name="close" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.templateModalContent}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('categories.addAllCount', { count: STARTER_TEMPLATES.length })}
            style={styles.addAllTemplatesBanner}
            activeOpacity={0.8}
            disabled={addingTemplate}
            onPress={handleAddAllTemplates}
          >
            <View style={styles.addAllLeft}>
              <View style={styles.addAllIconBadge}>
                <MaterialIcons name="auto-awesome" size={20} color="#1A1C2E" />
              </View>
              <View style={styles.addAllTextContainer}>
                <Text style={styles.addAllTitle}>
                  {t('categories.addAllCount', { count: STARTER_TEMPLATES.length })}
                </Text>
                <Text style={styles.addAllSub}>{t('categories.addAllDescription')}</Text>
              </View>
            </View>
            <MaterialIcons name="chevron-right" size={22} color={theme.textSecondary} />
          </TouchableOpacity>

          <Text style={styles.templateSectionHeading}>{t('categories.templateList')}</Text>

          {STARTER_TEMPLATES.map((tmpl) => {
            const normalizedVi = tmpl.nameVi.toLowerCase().trim();
            const normalizedEn = tmpl.nameEn.toLowerCase().trim();
            const alreadyExists = groups.some((g) => {
              const name = g.name.toLowerCase().trim();
              return name === normalizedVi || name === normalizedEn;
            });
            const templateDisplayName = isVi ? tmpl.nameVi : tmpl.nameEn;

            return (
              <Card key={tmpl.nameEn} style={styles.templateCard}>
                <View style={styles.templateCardHeader}>
                  <View
                    style={[
                      styles.groupIconBadge,
                      { backgroundColor: tmpl.color || Colors.primaryDark },
                    ]}
                  >
                    <MaterialIcons
                      name={resolveMaterialIcon(tmpl.icon, 'folder')}
                      size={18}
                      color="#FFFFFF"
                    />
                  </View>

                  <View style={styles.templateHeaderInfo}>
                    <Text style={styles.templateName}>{templateDisplayName}</Text>
                    <View style={styles.templateTypeBadgeRow}>
                      <View
                        style={[
                          styles.templateTypeBadge,
                          tmpl.type === 'income' ? styles.incomeBadge : styles.expenseBadge,
                        ]}
                      >
                        <Text
                          style={[
                            styles.templateTypeBadgeText,
                            tmpl.type === 'income'
                              ? styles.incomeBadgeText
                              : styles.expenseBadgeText,
                          ]}
                        >
                          {t(`transactions.${tmpl.type}`)}
                        </Text>
                      </View>
                      <Text style={styles.templateCatCount}>
                        {t('categories.childCount', { count: tmpl.categories.length })}
                      </Text>
                    </View>
                  </View>

                  {alreadyExists ? (
                    <View style={styles.alreadyExistsBadge}>
                      <MaterialIcons name="check" size={14} color="#2E7D32" />
                      <Text style={styles.alreadyExistsText}>{t('categories.alreadyAdded')}</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`${t('categories.add')} ${templateDisplayName}`}
                      hitSlop={6}
                      style={styles.addSingleTemplateBtn}
                      disabled={addingTemplate}
                      onPress={() => handleAddTemplate(tmpl)}
                    >
                      <MaterialIcons name="add" size={16} color="#1A1C2E" />
                      <Text style={styles.addSingleTemplateBtnText}>{t('categories.add')}</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.templateCatWrap}>
                  {tmpl.categories.map((c) => (
                    <View key={c.nameEn} style={styles.templateCatChip}>
                      <View style={[styles.templateCatDot, { backgroundColor: c.color }]} />
                      <Text style={styles.templateCatText}>{isVi ? c.nameVi : c.nameEn}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
