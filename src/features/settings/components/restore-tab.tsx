import { MaterialIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Colors } from '@/constants/theme';
import { createBackupRestoreStyles } from '@/features/settings/backup-restore.styles';
import { useTheme } from '@/hooks/use-theme';
import { useThemedStyles } from '@/hooks/use-themed-styles';
import {
  BackupError,
  RestoreResult,
  restoreFromEncryptedBackup,
} from '@/services/backup/backup-service';
import { pickBackupFile } from '@/services/backup/backup-storage';
import { confirmAction } from '@/shared/dialog';
import { logger } from '@/shared/logger';

export interface RestoreTabProps {
  loading: boolean;
  onLoadingChange: (loading: boolean) => void;
  onErrorChange: (message: string | null) => void;
  onStatusChange: (message: string | null) => void;
  onRestoreCompleted: () => Promise<void>;
}

export function RestoreTab({
  loading,
  onLoadingChange,
  onErrorChange,
  onStatusChange,
  onRestoreCompleted,
}: RestoreTabProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = useThemedStyles(createBackupRestoreStyles);

  const [restorePassword, setRestorePassword] = useState('');
  const [restoreInput, setRestoreInput] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedFileSize, setSelectedFileSize] = useState<string | null>(null);
  const [showManualJson, setShowManualJson] = useState(false);
  const [restoreStats, setRestoreStats] = useState<RestoreResult | null>(null);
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

  const handlePickRestoreFile = async () => {
    if (loading) return;
    try {
      const file = await pickBackupFile();
      if (!mountedRef.current || !file) return;

      setSelectedFileName(file.name);
      setSelectedFileSize(file.size);
      setRestoreInput(file.content);
      onErrorChange(null);
    } catch (err: unknown) {
      logger.warn('Failed to pick restore file:', err);
      if (mountedRef.current) {
        onErrorChange(t('backup.fileReadError'));
      }
    }
  };

  const handlePerformRestore = () => {
    if (loading) return;
    if (!restoreInput.trim()) {
      onErrorChange(t('backup.contentRequired'));
      return;
    }
    if (!restorePassword.trim()) {
      onErrorChange(t('backup.restorePasswordRequired'));
      return;
    }

    const payload = restoreInput.trim();
    const password = restorePassword;

    confirmAction(
      t('backup.confirmTitle'),
      t('backup.confirmDescription'),
      async () => {
        if (!mountedRef.current) return;
        onLoadingChange(true);
        onErrorChange(null);
        onStatusChange(null);
        try {
          const res = await restoreFromEncryptedBackup(payload, password);
          if (!mountedRef.current) return;
          setRestoreStats(res);
          setRestorePassword('');
          onStatusChange(t('backup.restored'));
          await onRestoreCompleted();
        } catch (err: unknown) {
          logger.warn('Failed to restore encrypted backup:', err);
          if (mountedRef.current) {
            onErrorChange(formatError(err, t('backup.restoreError')));
          }
        } finally {
          if (mountedRef.current) {
            onLoadingChange(false);
          }
        }
      },
      t('backup.restoreNow'),
      t('common.cancel')
    );
  };

  return (
    <>
      <Card variant="flat" style={styles.infoBox}>
        <MaterialIcons name="phonelink" size={24} color={Colors.primaryDark} />
        <Text style={styles.infoText}>{t('backup.restoreInfo')}</Text>
      </Card>

      <Button
        title={t('backup.filePickButton')}
        variant="outline"
        icon={<MaterialIcons name="folder-open" size={20} color={Colors.primaryDark} />}
        onPress={handlePickRestoreFile}
        disabled={loading}
      />

      {selectedFileName && (
        <View style={styles.selectedFileBadge}>
          <MaterialIcons name="insert-drive-file" size={18} color="#2E7D32" />
          <Text style={styles.selectedFileText}>
            {t('backup.fileSelectedInfo', { name: selectedFileName, size: selectedFileSize })}
          </Text>
        </View>
      )}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('backup.orPasteJson')}
        hitSlop={6}
        style={styles.toggleManualJsonBtn}
        onPress={() => setShowManualJson((prev) => !prev)}
      >
        <Text style={styles.toggleManualJsonText}>
          {showManualJson ? '▲ ' : '▼ '}
          {t('backup.orPasteJson')}
        </Text>
      </TouchableOpacity>

      {(showManualJson || !selectedFileName) && (
        <View style={styles.inputGroup}>
          <Text style={styles.fieldLabel}>{t('backup.encryptedContent')}</Text>
          <TextInput
            style={[styles.codeBox, styles.inputCodeBox]}
            multiline
            placeholder={t('backup.contentPlaceholder')}
            placeholderTextColor={theme.textSecondary}
            value={restoreInput}
            onChangeText={setRestoreInput}
          />
        </View>
      )}

      <Input
        label={t('backup.restorePassword')}
        placeholder={t('backup.restorePasswordPlaceholder')}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        value={restorePassword}
        onChangeText={setRestorePassword}
      />

      <Button
        title={t('backup.restoreData')}
        onPress={handlePerformRestore}
        loading={loading}
        variant="primary"
        style={styles.restoreBtn}
      />

      {restoreStats && (
        <Card style={styles.statsCard}>
          <Text style={styles.statsTitle}>{t('backup.result')}</Text>
          <Text style={styles.statLine}>
            • {t('backup.accounts', { count: restoreStats.accountsRestored })}
          </Text>
          <Text style={styles.statLine}>
            • {t('backup.transactions', { count: restoreStats.transactionsRestored })}
          </Text>
          <Text style={styles.statLine}>
            • {t('backup.budgets', { count: restoreStats.budgetsRestored })}
          </Text>
          <Text style={styles.statLine}>
            • {t('backup.recurring', { count: restoreStats.recurringRulesRestored })}
          </Text>
        </Card>
      )}
    </>
  );
}
