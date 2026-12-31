export { StorageKeys } from './storage-keys';
export type { StorageKey } from './storage-keys';

export async function setSecureItem(key: string, value: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
  }
}

export async function getSecureItem(key: string): Promise<string | null> {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return null;
}

export async function deleteSecureItem(key: string): Promise<void> {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(key);
  }
}

export async function setBiometricProtectedItem(_key?: string, _value?: string): Promise<void> {
  throw new Error('Biometric protected storage is unavailable on web.');
}

export async function getBiometricProtectedItem(_key?: string): Promise<string | null> {
  return null;
}
