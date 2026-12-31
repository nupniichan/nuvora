import { MaterialIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/ui/card';
import { createBackupRestoreStyles } from '@/features/settings/backup-restore.styles';
import { BackupTab } from '@/features/settings/components/backup-tab';
import { RestoreTab } from '@/features/settings/components/restore-tab';
import { useSafeBack } from '@/hooks/use-safe-back';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import {
  BackupReminderFrequency,
  getBackupReminderConfig,
  setBackupReminderConfig,
} from '@/services/backup/backup-reminder';
import { BackupError } from '@/services/backup/backup-service';
import { pickStorageFolder } from '@/services/backup/backup-storage';
import { confirmAction } from '@/shared/dialog';
import { logger } from '@/shared/logger';

export default function BackupRestoreScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createBackupRestoreStyles);
  const closeModal = useSafeBack('/(main)/more');

  const [activeTab, setActiveTab] = useState<'backup' | 'restore'>('backup');

  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderFrequency, setReminderFrequency] = useState<BackupReminderFrequency>('weekly');
  const [customDays, setCustomDays] = useState<number>(7);
  const [customDaysInput, setCustomDaysInput] = useState<string>('7');
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  const [targetFolderName, setTargetFolderName] = useState<string | null>(null);
  const [targetUri, setTargetUri] = useState<string | null>(null);
  const [autoSaveToFolder, setAutoSaveToFolder] = useState<boolean>(false);

  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadReminderConfig = useCallback(() =>
    getBackupReminderConfig().then((cfg) => {
      if (!mountedRef.current) return;
      setReminderEnabled(cfg.enabled);
      setReminderFrequency(cfg.frequency);
      if (cfg.customDays) {
        setCustomDays(cfg.customDays);
        setCustomDaysInput(String(cfg.customDays));
      }
      setLastBackupAt(cfg.lastBackupAt);
      setTargetFolderName(cfg.targetFolderName || null);
      setTargetUri(cfg.targetUri || null);
      setAutoSaveToFolder(!!cfg.autoSaveToFolder);
    }).catch((err: unknown) => {
      logger.warn('Failed to load backup reminder config:', err);
    }), []);

  useEffect(() => {
    void loadReminderConfig();
  }, [loadReminderConfig]);

  const handleToggleReminder = async (val: boolean) => {
    setReminderEnabled(val);
    try {
      await setBackupReminderConfig({ enabled: val });
    } catch (err: unknown) {
      logger.warn('Failed to update backup reminder enabled state:', err);
    }
  };

  const handleChangeFrequency = async (freq: BackupReminderFrequency) => {
    setReminderFrequency(freq);
    try {
      await setBackupReminderConfig({
        frequency: freq,
        customDays: freq === 'custom' ? customDays : undefined,
      });
    } catch (err: unknown) {
      logger.warn('Failed to update backup reminder frequency:', err);
    }
  };

  const handleCustomDaysChange = async (text: string) => {
    const clean = text.replace(/[^0-9]/g, '');
    setCustomDaysInput(clean);
    const parsed = parseInt(clean, 10);
    if (!isNaN(parsed) && parsed > 0) {
      setCustomDays(parsed);
      try {
        await setBackupReminderConfig({ frequency: 'custom', customDays: parsed });
      } catch (err: unknown) {
        logger.warn('Failed to update backup custom days:', err);
      }
    }
  };

  const handleChooseFolder = async () => {
    try {
      const folder = await pickStorageFolder();
      if (!mountedRef.current || !folder) return;

      setTargetFolderName(folder.folderName);
      setTargetUri(folder.uri || null);
      setAutoSaveToFolder(false);
      await setBackupReminderConfig({
        targetFolderName: folder.folderName,
        targetUri: folder.uri || null,
        autoSaveToFolder: false,
      });
      if (!mountedRef.current) return;

      confirmAction(
        t('backup.autoSavePromptTitle'),
        t('backup.autoSavePromptDesc', { folder: folder.folderName }),
        async () => {
          if (!mountedRef.current) return;
          setAutoSaveToFolder(true);
          await setBackupReminderConfig({
            targetFolderName: folder.folderName,
            targetUri: folder.uri || null,
            autoSaveToFolder: true,
          });
        },
        t('backup.allowAutoSave'),
        t('backup.dontAllowAutoSave')
      );
    } catch (err: unknown) {
      logger.warn('Failed to select backup folder:', err);
      if (mountedRef.current) {
        const message =
          err instanceof BackupError
            ? t(`backup.errors.${err.code}`, { defaultValue: err.message })
            : err instanceof Error && err.message
              ? err.message
              : t('backup.createError');
        setErrorMessage(message);
      }
    }
  };

  const handleToggleAutoSave = async (val: boolean) => {
    setAutoSaveToFolder(val);
    try {
      await setBackupReminderConfig({ autoSaveToFolder: val });
    } catch (err: unknown) {
      logger.warn('Failed to toggle backup auto-save:', err);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('settings.backupRestore')}</Text>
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

      <View style={styles.tabContainer}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('settings.backup')}
          accessibilityState={{ selected: activeTab === 'backup', disabled: loading }}
          hitSlop={6}
          disabled={loading}
          style={[styles.tabBtn, activeTab === 'backup' && styles.activeTabBtn]}
          onPress={() => {
            setActiveTab('backup');
            setErrorMessage(null);
            setStatusMessage(null);
          }}
        >
          <MaterialIcons
            name="cloud-upload"
            size={18}
            color={activeTab === 'backup' ? '#1A1C2E' : theme.textSecondary}
          />
          <Text style={[styles.tabText, activeTab === 'backup' && styles.activeTabText]}>
            {t('settings.backup')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('settings.restore')}
          accessibilityState={{ selected: activeTab === 'restore', disabled: loading }}
          hitSlop={6}
          disabled={loading}
          style={[styles.tabBtn, activeTab === 'restore' && styles.activeTabBtn]}
          onPress={() => {
            setActiveTab('restore');
            setErrorMessage(null);
            setStatusMessage(null);
          }}
        >
          <MaterialIcons
            name="settings-backup-restore"
            size={18}
            color={activeTab === 'restore' ? '#1A1C2E' : theme.textSecondary}
          />
          <Text style={[styles.tabText, activeTab === 'restore' && styles.activeTabText]}>
            {t('settings.restore')}
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior="padding" style={styles.keyboardAvoid}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {errorMessage && (
            <Card style={styles.errorCard}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </Card>
          )}

          {statusMessage && (
            <Card style={styles.successCard}>
              <Text style={styles.successText}>{statusMessage}</Text>
            </Card>
          )}

          {activeTab === 'backup' ? (
            <BackupTab
              loading={loading}
              reminderEnabled={reminderEnabled}
              reminderFrequency={reminderFrequency}
              customDaysInput={customDaysInput}
              lastBackupAt={lastBackupAt}
              targetFolderName={targetFolderName}
              targetUri={targetUri}
              autoSaveToFolder={autoSaveToFolder}
              onToggleReminder={handleToggleReminder}
              onChangeFrequency={handleChangeFrequency}
              onCustomDaysChange={handleCustomDaysChange}
              onChooseFolder={handleChooseFolder}
              onToggleAutoSave={handleToggleAutoSave}
              onLoadingChange={setLoading}
              onErrorChange={setErrorMessage}
              onStatusChange={setStatusMessage}
              onBackupCompleted={loadReminderConfig}
            />
          ) : (
            <RestoreTab
              loading={loading}
              onLoadingChange={setLoading}
              onErrorChange={setErrorMessage}
              onStatusChange={setStatusMessage}
              onRestoreCompleted={loadReminderConfig}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
