import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';

import { AppSwitch } from '@/components/ui/app-switch';
import { Card } from '@/components/ui/card';
import { Colors } from '@/constants/theme';
import { createBackupRestoreStyles } from '@/features/settings/backup-restore.styles';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { BackupReminderFrequency } from '@/services/backup/backup-reminder';
import { formatDateDisplay } from '@/shared/date-utils';

export interface BackupReminderSectionProps {
  enabled: boolean;
  frequency: BackupReminderFrequency;
  customDaysInput: string;
  lastBackupAt: string | null;
  onToggleReminder: (val: boolean) => void;
  onChangeFrequency: (freq: BackupReminderFrequency) => void;
  onCustomDaysChange: (text: string) => void;
}

export function BackupReminderSection({
  enabled,
  frequency,
  customDaysInput,
  lastBackupAt,
  onToggleReminder,
  onChangeFrequency,
  onCustomDaysChange,
}: BackupReminderSectionProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const theme = useTheme();
  const styles = useThemedStyles(createBackupRestoreStyles);

  const frequencyOptions: { key: BackupReminderFrequency; label: string }[] = [
    { key: 'weekly', label: t('backup.freqWeekly') },
    { key: 'biweekly', label: t('backup.freqBiweekly') },
    { key: 'monthly', label: t('backup.freqMonthly') },
    { key: 'custom', label: t('backup.freqCustom') },
  ];

  return (
    <Card style={styles.reminderCard}>
      <View style={styles.reminderHeader}>
        <View style={styles.reminderHeaderLeft}>
          <MaterialIcons name="alarm" size={20} color={Colors.primaryStrong} />
          <Text style={styles.reminderTitle}>{t('backup.reminderTitle')}</Text>
        </View>
        <AppSwitch
          accessibilityLabel={t('backup.enableReminder')}
          value={enabled}
          onValueChange={onToggleReminder}
        />
      </View>

      <Text style={styles.reminderDesc}>{t('backup.reminderDesc')}</Text>

      {enabled && (
        <View style={styles.frequencyGroup}>
          <Text style={styles.frequencyLabel}>{t('backup.frequency')}</Text>
          <View style={styles.frequencyPills}>
            {frequencyOptions.map((item) => {
              const active = frequency === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.freqPill, active && styles.freqPillActive]}
                  onPress={() => onChangeFrequency(item.key)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.freqPillText, active && styles.freqPillTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {frequency === 'custom' && (
            <View style={styles.customDaysContainer}>
              <Text style={styles.customDaysLabel}>{t('backup.customDays')}</Text>
              <TextInput
                style={styles.customDaysInput}
                placeholder={t('backup.customDaysPlaceholder')}
                placeholderTextColor={theme.textSecondary}
                keyboardType="number-pad"
                value={customDaysInput}
                onChangeText={onCustomDaysChange}
              />
            </View>
          )}
        </View>
      )}

      <View style={styles.lastBackupRow}>
        <Text style={styles.lastBackupLabel}>{t('backup.lastBackupTime')}:</Text>
        <Text style={styles.lastBackupValue}>
          {lastBackupAt ? formatDateDisplay(lastBackupAt, locale) : t('backup.neverBackedUp')}
        </Text>
      </View>
    </Card>
  );
}
