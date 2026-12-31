import { Alert, Platform } from 'react-native';

import { getCurrentLanguage } from '@/i18n/language-state';
import { logger } from '@/shared/logger';

export function confirmAction(
  title: string,
  message: string,
  onConfirm: () => void | Promise<void>,
  confirmText?: string,
  cancelText?: string
): void {
  const isEnglish = getCurrentLanguage() === 'en';
  const resolvedConfirmText = confirmText ?? (isEnglish ? 'Confirm' : 'Xác nhận');
  const resolvedCancelText = cancelText ?? (isEnglish ? 'Cancel' : 'Hủy');

  if (Platform.OS === 'web') {
    const fullMessage = title ? `${title}\n\n${message}` : message;
    const ok = typeof window !== 'undefined' ? window.confirm(fullMessage) : true;
    if (ok) {
      Promise.resolve(onConfirm()).catch((err: unknown) => {
        logger.error('Error executing confirmed action:', err);
      });
    }
    return;
  }

  Alert.alert(title, message, [
    { text: resolvedCancelText, style: 'cancel' },
    {
      text: resolvedConfirmText,
      style: 'destructive',
      onPress: () => {
        Promise.resolve(onConfirm()).catch((err: unknown) => {
          logger.error('Error executing confirmed action:', err);
        });
      },
    },
  ]);
}

export function alertMessage(title: string, message: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.alert(`${title ? `${title}: ` : ''}${message}`);
    } else {
      logger.info(`${title}: ${message}`);
    }
    return;
  }

  Alert.alert(title, message);
}
