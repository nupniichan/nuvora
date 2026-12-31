import * as SecureStore from 'expo-secure-store';

import { getCurrentLanguage } from '@/i18n/language-state';

export { StorageKeys } from './storage-keys';
export type { StorageKey } from './storage-keys';

function getBiometricPrompt(mode: 'enable' | 'unlock'): string {
  const isEnglish = getCurrentLanguage() === 'en';
  if (mode === 'enable') {
    return isEnglish
      ? 'Authenticate to enable quick unlock for Nuvora'
      : 'Xác thực để bật mở khóa nhanh Nuvora';
  }
  return isEnglish
    ? 'Authenticate to unlock Nuvora'
    : 'Xác thực để mở khóa Nuvora';
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible:
      SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY ?? SecureStore.AFTER_FIRST_UNLOCK,
  });
}

export async function getSecureItem(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key);
}

export async function deleteSecureItem(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}

export async function setBiometricProtectedItem(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value, {
    requireAuthentication: true,
    authenticationPrompt: getBiometricPrompt('enable'),
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getBiometricProtectedItem(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key, {
    requireAuthentication: true,
    authenticationPrompt: getBiometricPrompt('unlock'),
  });
}
