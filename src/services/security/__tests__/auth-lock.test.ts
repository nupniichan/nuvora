import * as SecureStore from 'expo-secure-store';

import { closeDatabase, initDatabase } from '@/database/database';
import { getAppLanguage, normalizeLanguage, setAppLanguage } from '@/i18n';
import { setCurrentLanguage } from '@/i18n/language-state';
import {
  getActiveDek,
  getSessionRevision,
  isAppUnlocked,
  lockApp,
  resetUnlockThrottle,
  subscribeSessionChange,
  unlockWithPassword,
} from '../auth-service';
import {
  StorageKeys,
  getBiometricProtectedItem,
  setBiometricProtectedItem,
  setSecureItem,
} from '../secure-storage';

type AppStateHandler = (state: string) => void;
interface MockGlobalScope {
  __mockAppStateHandlers?: AppStateHandler[];
}

const mockGlobal = globalThis as unknown as MockGlobalScope;
mockGlobal.__mockAppStateHandlers = mockGlobal.__mockAppStateHandlers || [];

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: {
    currentState: 'active',
    addEventListener: jest.fn((event: string, handler: AppStateHandler) => {
      const scope = globalThis as unknown as MockGlobalScope;
      scope.__mockAppStateHandlers = scope.__mockAppStateHandlers || [];
      if (event === 'change') {
        scope.__mockAppStateHandlers.push(handler);
      }
      return {
        remove: jest.fn(() => {
          const list = scope.__mockAppStateHandlers;
          if (!list) return;
          const idx = list.indexOf(handler);
          if (idx !== -1) list.splice(idx, 1);
        }),
      };
    }),
  },
}));

jest.mock('@/services/security/crypto', () => ({
  DEFAULT_KDF_PARAMS: {
    algorithm: 'argon2id',
    memoryKb: 65536,
    iterations: 3,
    parallelism: 1,
    keyLength: 32,
  },
  validateKdfParams: jest.fn(),
  generateRandomHex: (byteCount = 32) => '0'.repeat(byteCount * 2),
  deriveKey: jest.fn().mockResolvedValue('kekhex'),
  deriveKeyArgon2id: jest.fn().mockResolvedValue('kekhex'),
  encryptAesGcm: jest.fn().mockResolvedValue({
    ciphertextHex: 'cipher',
    nonceHex: 'nonce',
    authTagHex: 'tag',
  }),
  decryptAesGcm: jest.fn().mockResolvedValue('dekhex123'),
}));

jest.mock('@/database/database', () => ({
  initDatabase: jest.fn().mockResolvedValue(undefined),
  closeDatabase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  getItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
}));

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(true),
  isEnrolledAsync: jest.fn().mockResolvedValue(true),
  authenticateAsync: jest.fn().mockResolvedValue({ success: true }),
}));

jest.mock('expo-localization', () => ({
  getLocales: jest.fn().mockReturnValue([{ languageCode: 'vi' }]),
}));

describe('Security & Manual Lock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetUnlockThrottle();
    lockApp();
    (initDatabase as jest.Mock).mockResolvedValue(undefined);
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  });

  test('lockApp clears DEK from RAM and closes database', () => {
    lockApp();
    expect(getActiveDek()).toBeNull();
    expect(isAppUnlocked()).toBe(false);
    expect(closeDatabase).toHaveBeenCalled();
  });

  test('background transition does not automatically register lock listener in auth-service', () => {
    const handlers: AppStateHandler[] = mockGlobal.__mockAppStateHandlers || [];
    expect(handlers.length).toBe(0);
  });

  test('unlockWithPassword keeps app locked and clears DEK if initDatabase fails', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === StorageKeys.KEY_ENVELOPE) {
        return JSON.stringify({
          ciphertextHex: 'cipher',
          nonceHex: 'nonce',
          authTagHex: 'tag',
          saltHex: 'salt',
        });
      }
      return null;
    });

    (initDatabase as jest.Mock).mockImplementationOnce(async () => {
      expect(isAppUnlocked()).toBe(false);
      throw new Error('SQLCipher failed');
    });

    const result = await unlockWithPassword('password-123');
    expect(result).toBe(false);
    expect(isAppUnlocked()).toBe(false);
    expect(getActiveDek()).toBeNull();
  });

  test('session change listeners and revision track unlock and lock transitions', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === StorageKeys.KEY_ENVELOPE) {
        return JSON.stringify({
          ciphertextHex: 'cipher',
          nonceHex: 'nonce',
          authTagHex: 'tag',
          saltHex: 'salt',
        });
      }
      return null;
    });

    const listener = jest.fn();
    const unsubscribe = subscribeSessionChange(listener);
    const startRev = getSessionRevision();

    expect(await unlockWithPassword('password-123')).toBe(true);
    expect(getSessionRevision()).toBe(startRev + 1);
    expect(listener).toHaveBeenCalledTimes(1);

    lockApp();
    expect(getSessionRevision()).toBe(startRev + 2);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    lockApp();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  test('a lock during database initialization cancels the pending unlock', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === StorageKeys.KEY_ENVELOPE
        ? JSON.stringify({ ciphertextHex: 'cipher', nonceHex: 'nonce', authTagHex: 'tag', saltHex: 'salt' })
        : null
    );
    let finishOpening!: () => void;
    let didStartOpening!: () => void;
    const openingStarted = new Promise<void>((resolve) => { didStartOpening = resolve; });
    (initDatabase as jest.Mock).mockImplementationOnce(() => {
      didStartOpening();
      return new Promise<void>((resolve) => { finishOpening = resolve; });
    });
    const pending = unlockWithPassword('password-123');
    await openingStarted;
    expect(isAppUnlocked()).toBe(false);
    expect(getActiveDek()).toBeNull();
    expect(await unlockWithPassword('password-123')).toBe(false);
    lockApp();
    finishOpening();
    expect(await pending).toBe(false);
    expect(isAppUnlocked()).toBe(false);
    expect(getActiveDek()).toBeNull();
    expect(closeDatabase).toHaveBeenCalled();
  });

  test('failure to persist password authentication does not leave an open session', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === StorageKeys.KEY_ENVELOPE
        ? JSON.stringify({ ciphertextHex: 'cipher', nonceHex: 'nonce', authTagHex: 'tag', saltHex: 'salt' })
        : null
    );
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(new Error('Keychain unavailable'));
    expect(await unlockWithPassword('password-123')).toBe(false);
    expect(isAppUnlocked()).toBe(false);
    expect(getActiveDek()).toBeNull();
    expect(closeDatabase).toHaveBeenCalled();
  });

  test('secure-storage uses device-only accessibility and localized biometric prompts', async () => {
    await setSecureItem('test_key', 'test_value');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('test_key', 'test_value', {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });

    setCurrentLanguage('en');
    await setBiometricProtectedItem(StorageKeys.BIOMETRIC_DEK, 'dek');
    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(StorageKeys.BIOMETRIC_DEK, 'dek', {
      requireAuthentication: true,
      authenticationPrompt: 'Authenticate to enable quick unlock for Nuvora',
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });

    await getBiometricProtectedItem(StorageKeys.BIOMETRIC_DEK);
    expect(SecureStore.getItemAsync).toHaveBeenLastCalledWith(StorageKeys.BIOMETRIC_DEK, {
      requireAuthentication: true,
      authenticationPrompt: 'Authenticate to unlock Nuvora',
    });

    setCurrentLanguage('vi');
    await getBiometricProtectedItem(StorageKeys.BIOMETRIC_DEK);
    expect(SecureStore.getItemAsync).toHaveBeenLastCalledWith(StorageKeys.BIOMETRIC_DEK, {
      requireAuthentication: true,
      authenticationPrompt: 'Xác thực để mở khóa Nuvora',
    });
  });
});

describe('i18n Language Management', () => {
  test('normalizeLanguage normalizes strings to vi or en', () => {
    expect(normalizeLanguage('en')).toBe('en');
    expect(normalizeLanguage('en-US')).toBe('en');
    expect(normalizeLanguage('EN')).toBe('en');
    expect(normalizeLanguage('vi')).toBe('vi');
    expect(normalizeLanguage('vi-VN')).toBe('vi');
    expect(normalizeLanguage('fr')).toBe('vi');
    expect(normalizeLanguage(null)).toBe('vi');
    expect(normalizeLanguage(undefined)).toBe('vi');
  });

  test('setAppLanguage switches between vi and en seamlessly', async () => {
    await setAppLanguage('en');
    expect(getAppLanguage()).toBe('en');

    await setAppLanguage('vi');
    expect(getAppLanguage()).toBe('vi');

    await setAppLanguage('en');
    expect(getAppLanguage()).toBe('en');
  });
});
