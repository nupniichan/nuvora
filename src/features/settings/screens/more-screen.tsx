import { MaterialIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CurrencySwitchCard } from '@/components/ui/currency-switch-card';
import { TimezonePickerModal } from '@/components/ui/timezone-picker-modal';
import { Colors } from '@/constants/theme';
import { useLocale } from '@/hooks/use-locale';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { setAppLanguage } from '@/i18n';
import {
  BackupReminderConfig,
  getBackupReminderConfig,
} from '@/services/backup/backup-reminder';
import { lockApp } from '@/services/security/auth-service';
import {
  getPreferredGmt,
  getSystemGmtString,
  setPreferredGmt,
  SYSTEM_TIMEZONE_VALUE,
  TIMEZONE_OPTIONS,
} from '@/services/timezone/timezone-service';
import { formatDateDisplay } from '@/shared/date-utils';
import { logger } from '@/shared/logger';

import { createMoreStyles } from '../more.styles';

const FINANCE_LINKS = [
  { route: '/(modal)/manage-categories', label: 'settings.manageCategories', icon: 'category' },
  { route: '/(modal)/manage-budget', label: 'settings.spendingLimits', icon: 'tune' },
  { route: '/(modal)/manage-recurring', label: 'recurring.title', icon: 'event-repeat' },
] as const;

export default function MoreScreen() {
  const theme = useTheme();
  const styles = useThemedStyles(createMoreStyles);
  const { t } = useTranslation();
  const { locale } = useLocale();
  const router = useRouter();
  const appVersion = Constants.expoConfig?.version;

  const [backupConfig, setBackupConfig] = useState<BackupReminderConfig | null>(null);
  const [preferredGmt, setPreferredGmtState] = useState<string>(SYSTEM_TIMEZONE_VALUE);
  const [showTimezoneModal, setShowTimezoneModal] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([
        getBackupReminderConfig().catch((error: unknown) => {
          logger.warn('Failed to load backup reminder config', error);
          return null;
        }),
        getPreferredGmt().catch((error: unknown) => {
          logger.warn('Failed to load preferred timezone', error);
          return null;
        }),
      ]).then(([config, gmt]) => {
        if (cancelled) return;
        if (config) setBackupConfig(config);
        if (gmt) setPreferredGmtState(gmt);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleSelectTimezone = async (gmt: string) => {
    try {
      await setPreferredGmt(gmt);
      setPreferredGmtState(gmt);
    } catch (error: unknown) {
      logger.error('Failed to save preferred timezone', error);
    }
  };

  const toggleLanguage = async () => {
    const nextLang = locale === 'vi' ? 'en' : 'vi';
    await setAppLanguage(nextLang);
  };

  const handleLock = () => {
    lockApp();
    router.replace('/(auth)/lock');
  };

  const selectedTimezone = TIMEZONE_OPTIONS.find((option) => option.key === preferredGmt);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.pageHeader}>
          <Text style={styles.eyebrow}>NUVORA</Text>
          <Text style={styles.title}>{t('settings.title')}</Text>
        </View>

        <Card style={styles.sectionCard}>
          <Text style={styles.sectionHeader}>{t('settings.financeManagement')}</Text>
          <View>
            {FINANCE_LINKS.map((link, index) => (
              <TouchableOpacity
                key={link.route}
                accessibilityRole="button"
                activeOpacity={0.75}
                onPress={() => router.push(link.route)}
                style={[styles.linkRow, index > 0 && styles.linkDivider]}
              >
                <MaterialIcons name={link.icon} size={20} color={Colors.primaryDark} />
                <Text style={styles.linkLabel}>{t(link.label)}</Text>
                <MaterialIcons name="chevron-right" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        <CurrencySwitchCard />

        <Card style={styles.sectionCard}>
          <Text style={styles.sectionHeader}>{t('settings.security')}</Text>
          {Platform.OS === 'web' && (
            <Text style={styles.sectionDesc}>{t('settings.webPreviewNotice')}</Text>
          )}
          <Button
            title={t('accountSecurity.changePassword')}
            variant="outline"
            onPress={() =>
              router.push({ pathname: '/(modal)/account-security', params: { action: 'password' } })
            }
          />
          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t('settings.encryption')}</Text>
            <Text style={styles.rowValue}>
              {Platform.OS === 'web'
                ? t('settings.webLocalStorage')
                : 'SQLCipher + AES-256-GCM'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t('settings.kdf')}</Text>
            <Text style={styles.rowValue}>
              {Platform.OS === 'web' ? 'PBKDF2-SHA256' : 'Argon2id'}
            </Text>
          </View>
          <Button
            title={t('settings.lockNow')}
            icon={<MaterialIcons name="lock" size={18} color={Colors.primaryDark} />}
            onPress={handleLock}
            variant="outline"
            style={styles.lockBtn}
          />
        </Card>

        <Card style={styles.sectionCard}>
          <Text style={styles.sectionHeader}>{t('settings.backupRestore')}</Text>
          <Text style={styles.sectionDesc}>{t('settings.backupDescription')}</Text>
          {backupConfig && (
            <>
              <View style={styles.row}>
                <Text style={styles.rowLabel}>{t('backup.reminderTitle')}</Text>
                <Text style={styles.rowValue}>
                  {backupConfig.enabled && backupConfig.frequency !== 'off'
                    ? backupConfig.frequency === 'custom'
                      ? t('backup.customDaysSummary', { days: backupConfig.customDays || 7 })
                      : t(
                          `backup.freq${backupConfig.frequency.charAt(0).toUpperCase() + backupConfig.frequency.slice(1)}`
                        )
                    : t('backup.freqOff')}
                </Text>
              </View>
              {backupConfig.targetFolderName ? (
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>{t('backup.chooseFolder')}</Text>
                  <Text style={styles.rowValue}>
                    {backupConfig.targetFolderName}{' '}
                    {backupConfig.autoSaveToFolder ? `(${t('backup.autoSaveEnabled')})` : ''}
                  </Text>
                </View>
              ) : null}
              <View style={styles.row}>
                <Text style={styles.rowLabel}>{t('backup.lastBackupTime')}</Text>
                <Text style={styles.rowValue}>
                  {backupConfig.lastBackupAt
                    ? formatDateDisplay(backupConfig.lastBackupAt, locale)
                    : t('backup.neverBackedUp')}
                </Text>
              </View>
            </>
          )}
          <Button
            title={t('settings.openBackup')}
            icon={<MaterialIcons name="backup" size={18} color={Colors.primaryDark} />}
            onPress={() => router.push('/(modal)/backup-restore')}
            variant="outline"
          />
        </Card>

        {/* Language & Timezone */}
        <Card style={styles.sectionCard}>
          <Text style={styles.sectionHeader}>{t('settings.language')}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.row}
            onPress={toggleLanguage}
          >
            <Text style={styles.rowLabel}>{t('settings.interfaceLanguage')}</Text>
            <View style={styles.langValueContainer}>
              <MaterialIcons name="translate" size={16} color={Colors.primaryDark} />
              <Text style={styles.rowValue}>
                {locale === 'vi' ? 'Tiếng Việt' : 'English'}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.cardDivider} />

          <TouchableOpacity
            accessibilityRole="button"
            style={styles.row}
            onPress={() => setShowTimezoneModal(true)}
          >
            <View style={styles.timezoneInfo}>
              <Text style={styles.rowLabel}>{t('settings.timezone')}</Text>
              <Text style={styles.sectionDesc}>
                {preferredGmt === SYSTEM_TIMEZONE_VALUE
                  ? `${t('settings.systemDefaultTimezone')} (${getSystemGmtString()})`
                  : selectedTimezone
                    ? `${preferredGmt} - ${locale === 'vi' ? selectedTimezone.nameVi : selectedTimezone.nameEn}`
                    : preferredGmt}
              </Text>
            </View>
            <View style={styles.langValueContainer}>
              <MaterialIcons name="schedule" size={16} color={Colors.primaryDark} />
              <Text style={styles.rowValue}>
                {preferredGmt === SYSTEM_TIMEZONE_VALUE
                  ? t('settings.systemDefaultTimezone')
                  : preferredGmt}
              </Text>
              <MaterialIcons name="chevron-right" size={18} color={theme.textSecondary} />
            </View>
          </TouchableOpacity>
        </Card>

        <Button
          title={t('accountSecurity.deleteAccount')}
          variant="destructive"
          onPress={() =>
            router.push({ pathname: '/(modal)/account-security', params: { action: 'delete' } })
          }
        />

        {/* About Card */}
        <Card variant="flat" style={styles.aboutCard}>
          <Text style={styles.appTitle}>Nuvora</Text>
          <Text style={styles.appVersion}>
            {appVersion ? `${appVersion} · ` : ''}{t('settings.localFirstTagline')}
          </Text>
          <Text style={styles.appDesc}>{t('settings.privacyDescription')}</Text>
        </Card>

        <TimezonePickerModal
          visible={showTimezoneModal}
          currentGmt={preferredGmt}
          onSelect={handleSelectTimezone}
          onClose={() => setShowTimezoneModal(false)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
