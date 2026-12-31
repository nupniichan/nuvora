import { MaterialIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';

import { AppSwitch } from '@/components/ui/app-switch';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Colors } from '@/constants/theme';
import { createBackupRestoreStyles } from '@/features/settings/backup-restore.styles';
import { BackupReminderSection } from '@/features/settings/components/backup-reminder-section';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import { BackupReminderFrequency, recordBackupCompleted } from '@/services/backup/backup-reminder';
import { BackupError, createEncryptedBackup } from '@/services/backup/backup-service';
import { WriteBackupResult, writeBackupToFile } from '@/services/backup/backup-storage';
import { verifyMasterPassword } from '@/services/security/auth-service';
import { logger } from '@/shared/logger';

export interface BackupTabProps {
  loading: boolean;
  reminderEnabled: boolean;
  reminderFrequency: BackupReminderFrequency;
  customDaysInput: string;
  lastBackupAt: string | null;
  targetFolderName: string | null;
  targetUri: string | null;
  autoSaveToFolder: boolean;
  onToggleReminder: (val: boolean) => void;
  onChangeFrequency: (freq: BackupReminderFrequency) => void;
  onCustomDaysChange: (text: string) => void;
  onChooseFolder: () => void;
  onToggleAutoSave: (val: boolean) => void;
  onLoadingChange: (loading: boolean) => void;
  onErrorChange: (message: string | null) => void;
  onStatusChange: (message: string | null) => void;
  onBackupCompleted: () => Promise<void>;
}

export function BackupTab({
  loading,
  reminderEnabled,
  reminderFrequency,
  customDaysInput,
  lastBackupAt,
  targetFolderName,
  targetUri,
  autoSaveToFolder,
  onToggleReminder,
  onChangeFrequency,
  onCustomDaysChange,
  onChooseFolder,
  onToggleAutoSave,
  onLoadingChange,
  onErrorChange,
  onStatusChange,
  onBackupCompleted,
}: BackupTabProps) {
  const { t } = useTranslation();
  const styles = useThemedStyles(createBackupRestoreStyles);

  const [backupPassword, setBackupPassword] = useState('');
  const [backupOutput, setBackupOutput] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const formatError = (err: unknown, fallback: string): string => {
    if (err instanceof BackupError) {
      return t(`backup.errors.${err.code}`, { defaultValue: err.message });
    }
    return fallback;
  };

  const getBackupNoticeMessage = (res: WriteBackupResult): string => {
    switch (res.destination) {
      case 'folder':
        return t('backup.fileSavedToFolder', {
          folder: res.folderName || '',
          name: res.filename,
        });
      case 'picker':
        return t('backup.fileSavedLocationPicker', { name: res.filename });
      case 'download':
        return t('backup.fileSavedLocationWeb', { name: res.filename });
      default:
        return t('backup.fileSavedLocationDefault', { name: res.filename });
    }
  };

  const handleCreateBackup = async () => {
    if (loading) return;
    if (!backupPassword.trim()) {
      onErrorChange(t('backup.passwordRequired'));
      return;
    }

    onLoadingChange(true);
    onErrorChange(null);
    onStatusChange(null);
    setSavedNotice(null);

    try {
      const isMatch = await verifyMasterPassword(backupPassword);
      if (!mountedRef.current) return;
      if (!isMatch) {
        onErrorChange(t('backup.passwordMismatch'));
        return;
      }

      const encryptedData = await createEncryptedBackup(backupPassword);
      if (!mountedRef.current) return;

      setBackupOutput(encryptedData);

      if (autoSaveToFolder && targetFolderName) {
        const filename = `nuvora_backup_${new Date().toISOString().slice(0, 10)}.json`;
        const res = await writeBackupToFile(encryptedData, filename, {
          folderName: targetFolderName,
          uri: targetUri,
        });
        if (!mountedRef.current) return;
        if (res.success) {
          await recordBackupCompleted();
          if (!mountedRef.current) return;
          setBackupPassword('');
          setSavedNotice(getBackupNoticeMessage(res));
          onStatusChange(t('backup.created'));
          await onBackupCompleted();
        } else {
          onErrorChange(t('backup.createError'));
        }
      } else {
        setBackupPassword('');
        onStatusChange(t('backup.created'));
      }
    } catch (err: unknown) {
      logger.warn('Failed to create encrypted backup:', err);
      if (mountedRef.current) {
        onErrorChange(formatError(err, t('backup.createError')));
      }
    } finally {
      if (mountedRef.current) {
        onLoadingChange(false);
      }
    }
  };

  const handleDownloadFile = async () => {
    if (!backupOutput || loading) return;
    onLoadingChange(true);
    onErrorChange(null);

    try {
      const filename = `nuvora_backup_${new Date().toISOString().slice(0, 10)}.json`;
      const res = await writeBackupToFile(backupOutput, filename, {
        folderName: targetFolderName,
        uri: targetUri,
      });
      if (!mountedRef.current) return;
      if (res.success) {
        await recordBackupCompleted();
        if (!mountedRef.current) return;
        setSavedNotice(getBackupNoticeMessage(res));
        await onBackupCompleted();
      }
    } catch (err: unknown) {
      logger.warn('Failed to save backup file:', err);
      if (mountedRef.current) {
        onErrorChange(formatError(err, t('backup.createError')));
      }
    } finally {
      if (mountedRef.current) onLoadingChange(false);
    }
  };

  return (
    <>
      <Card variant="flat" style={styles.infoBox}>
        <MaterialIcons name="security" size={24} color={Colors.primaryDark} />
        <Text style={styles.infoText}>{t('backup.backupInfo')}</Text>
      </Card>

      <BackupReminderSection
        enabled={reminderEnabled}
        frequency={reminderFrequency}
        customDaysInput={customDaysInput}
        lastBackupAt={lastBackupAt}
        onToggleReminder={onToggleReminder}
        onChangeFrequency={onChangeFrequency}
        onCustomDaysChange={onCustomDaysChange}
      />

      <Card style={styles.folderCard}>
        <View style={styles.folderHeader}>
          <View style={styles.folderHeaderLeft}>
            <MaterialIcons name="folder-special" size={20} color={Colors.primaryDark} />
            <Text style={styles.folderTitle}>
              {targetFolderName
                ? t('backup.folderSelected', { folder: targetFolderName })
                : t('backup.chooseFolder')}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              targetFolderName ? t('backup.changeFolder') : t('backup.chooseFolder')
            }
            hitSlop={6}
            style={styles.changeFolderBtn}
            onPress={onChooseFolder}
            activeOpacity={0.7}
          >
            <Text style={styles.changeFolderText}>
              {targetFolderName ? t('backup.changeFolder') : t('backup.chooseFolder')}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.folderDesc}>
          {targetFolderName ? t('backup.folderSelectedDesc') : t('backup.reminderDesc')}
        </Text>

        {targetFolderName && (
          <View style={styles.autoSaveRow}>
            <Text style={styles.autoSaveText}>{t('backup.autoSaveToggle')}</Text>
            <AppSwitch
              accessibilityLabel={t('backup.autoSaveToggle')}
              value={autoSaveToFolder}
              onValueChange={onToggleAutoSave}
            />
          </View>
        )}
      </Card>

      <View style={styles.passwordContainer}>
        <Input
          label={t('backup.backupPassword')}
          placeholder={t('backup.passwordPlaceholder')}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          value={backupPassword}
          onChangeText={setBackupPassword}
        />
        <Text style={styles.passwordHint}>{t('backup.passwordMustMatch')}</Text>
      </View>

      <Button
        title={t('backup.createEncrypted')}
        onPress={handleCreateBackup}
        loading={loading}
        variant="primary"
      />

      {backupOutput ? (
        <View style={styles.outputSection}>
          <View style={styles.outputHeader}>
            <Text style={styles.outputLabel}>{t('backup.encryptedJson')}</Text>
            <Button
              title={t('backup.download')}
              variant="outline"
              onPress={handleDownloadFile}
              disabled={loading}
              icon={<MaterialIcons name="download" size={16} color={Colors.primaryDark} />}
            />
          </View>

          {savedNotice && (
            <Card style={styles.savedNoticeCard}>
              <View style={styles.savedNoticeHeader}>
                <MaterialIcons name="folder-special" size={20} color="#2E7D32" />
                <Text style={styles.savedNoticeTitle}>{t('backup.fileSavedLocationTitle')}</Text>
              </View>
              <Text style={styles.savedNoticeText}>{savedNotice}</Text>
            </Card>
          )}

          <TextInput style={styles.codeBox} multiline editable={false} value={backupOutput} />
        </View>
      ) : null}
    </>
  );
}
