import {
  changePassword,
  deleteAccount,
  getActiveDek,
  getLastPasswordAuthTime,
  getUnlockCooldownRemainingMs,
  isAppUnlocked,
  isPasswordAuthExpired,
  lockApp,
  PASSWORD_AUTH_MAX_AGE_MS,
  recordPasswordAuthTime,
  resetUnlockThrottle,
  resumeAccountDeletion,
  unlockWithBiometrics,
  unlockWithPassword,
  verifyMasterPassword,
} from '../auth-service';
import * as cryptoModule from '../crypto';
import {
  initializeKeyEnvelope,
  isKeyEnvelopeInitialized,
  unwrapDEK,
} from '../key-manager';
import { StorageKeys } from '../secure-storage';
import { getDatabase, closeDatabase } from '@/database/database';
import {
  clearOnboardingDraft,
  getOnboardingDraft,
  setOnboardingDraft,
} from '@/features/onboarding/onboarding-draft';
import { generateUUID } from '@/shared/uuid';
import { validatePassword } from '@/shared/validators';

jest.mock('react-native', () => ({ Platform: { OS: 'web' }, AppState: { addEventListener: jest.fn() } }));
jest.mock('expo-local-authentication', () => ({}));
jest.mock('../crypto', () => jest.requireActual('../crypto.web'));
jest.mock('../secure-storage', () => jest.requireActual('../secure-storage.web'));
jest.mock('@/database/database', () => jest.requireActual('@/database/database.web'));

const values = new Map<string, string>();
const { webcrypto } = jest.requireActual('node:crypto');
const storage = {
  getItem: jest.fn((key: string) => values.get(key) ?? null),
  setItem: jest.fn((key: string, value: string) => {
    values.set(key, value);
  }),
  removeItem: jest.fn((key: string) => {
    values.delete(key);
  }),
};
const password = 'old-password-123';

beforeEach(async () => {
  jest.restoreAllMocks();
  resetUnlockThrottle();
  clearOnboardingDraft();
  await closeDatabase();
  lockApp();
  values.clear();
  storage.setItem.mockImplementation((key, value) => {
    values.set(key, value);
  });
  storage.removeItem.mockImplementation((key) => {
    values.delete(key);
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage, crypto: webcrypto },
  });
  await initializeKeyEnvelope(password);
  expect(await unlockWithPassword(password)).toBe(true);
});

test('password rotation keeps the DEK and database and rejects the old password', async () => {
  const dek = getActiveDek();
  const db = getDatabase();
  await db.runAsync('INSERT INTO accounts (id, name) VALUES (?, ?)', ['wallet', 'My wallet']);
  await changePassword(password, 'new-password-123');
  expect(await unwrapDEK('new-password-123')).toBe(dek);
  await expect(unwrapDEK(password)).rejects.toThrow();
  expect(await db.getAllAsync('SELECT * FROM accounts')).toHaveLength(1);
});

test('changePassword derives KDF once for current password and once for new password', async () => {
  const deriveSpy = jest.spyOn(cryptoModule, 'deriveKey');
  await changePassword(password, 'new-password-123');
  expect(deriveSpy).toHaveBeenCalledTimes(2);
});

test('wrong passwords cannot rotate or delete an account', async () => {
  const snapshot = new Map(values);
  await expect(changePassword('incorrect', 'new-password-123')).rejects.toThrow('incorrectPassword');
  await expect(deleteAccount('incorrect')).rejects.toThrow('incorrectPassword');
  expect(values).toEqual(snapshot);
  expect(isAppUnlocked()).toBe(true);
});

test('verifyMasterPassword returns true for active master password and false otherwise', async () => {
  expect(await verifyMasterPassword(password)).toBe(true);
  expect(await verifyMasterPassword('wrong-password')).toBe(false);

  lockApp();
  expect(await verifyMasterPassword(password)).toBe(false);
});

test('failed envelope commit leaves the old password usable', async () => {
  storage.setItem.mockImplementationOnce(() => {
    throw new Error('Storage full');
  });
  await expect(changePassword(password, 'new-password-123')).rejects.toThrow('Storage full');
  expect(await unwrapDEK(password)).toBe(getActiveDek());
  await expect(unwrapDEK('new-password-123')).rejects.toThrow();
});

test('legacy accounts can rotate without changing their DEK and clean up legacy keys', async () => {
  const envelope = JSON.parse(values.get(StorageKeys.KEY_ENVELOPE)!);
  values.set(StorageKeys.WRAPPED_DEK, envelope.ciphertextHex);
  values.set(StorageKeys.DEK_NONCE, envelope.nonceHex);
  values.set(StorageKeys.DEK_TAG, envelope.authTagHex);
  values.set(StorageKeys.KDF_SALT, envelope.saltHex);
  values.set(StorageKeys.IS_INITIALIZED, 'true');
  values.delete(StorageKeys.KEY_ENVELOPE);
  const dek = getActiveDek();
  await changePassword(password, 'new-password-123');
  expect(await unwrapDEK('new-password-123')).toBe(dek);
  await expect(unwrapDEK(password)).rejects.toThrow();
  expect(values.has(StorageKeys.WRAPPED_DEK)).toBe(false);
  expect(values.has(StorageKeys.KDF_SALT)).toBe(false);
  expect(values.has(StorageKeys.DEK_NONCE)).toBe(false);
  expect(values.has(StorageKeys.DEK_TAG)).toBe(false);
});

test('unwrapDEK rejects malformed or incomplete KEY_ENVELOPE cleanly', async () => {
  values.set(StorageKeys.KEY_ENVELOPE, '{invalid-json');
  await expect(unwrapDEK(password)).rejects.toThrow('corrupted key envelope');

  values.set(StorageKeys.KEY_ENVELOPE, JSON.stringify({ ciphertextHex: 'abc' }));
  await expect(unwrapDEK(password)).rejects.toThrow('incomplete or corrupted');
});

test('deletion removes local data and biometric keys, then permits a fresh account', async () => {
  const oldDb = getDatabase();
  await oldDb.runAsync('INSERT INTO accounts (id, name) VALUES (?, ?)', ['old', 'Old account']);
  values.set(StorageKeys.BIOMETRIC_DEK, 'biometric-key');
  values.set(StorageKeys.BIOMETRIC_ENABLED, 'true');
  values.set(StorageKeys.LANGUAGE, 'en');
  values.set('unrelated-app', 'keep');
  await deleteAccount(password);
  expect(isAppUnlocked()).toBe(false);
  expect(getActiveDek()).toBeNull();
  expect(await isKeyEnvelopeInitialized()).toBe(false);
  expect(values).toEqual(
    new Map([
      [StorageKeys.LANGUAGE, 'en'],
      ['unrelated-app', 'keep'],
    ])
  );

  await oldDb.runAsync('INSERT INTO accounts (id, name) VALUES (?, ?)', ['late', 'Late write']);
  expect(values.has('nuvora_web_db_tables')).toBe(false);
  await initializeKeyEnvelope('fresh-password');
  expect(await unlockWithPassword('fresh-password')).toBe(true);
  expect(await getDatabase().getAllAsync('SELECT * FROM accounts')).toHaveLength(0);
});

test('interrupted deletion stays blocked and resumes without requiring deleted credentials', async () => {
  storage.removeItem.mockImplementationOnce(() => {
    throw new Error('Storage unavailable');
  });
  await expect(deleteAccount(password)).rejects.toThrow('Storage unavailable');
  expect(values.get(StorageKeys.DELETION_PENDING)).toBe('true');
  expect(await unlockWithPassword(password)).toBe(false);
  expect(await isKeyEnvelopeInitialized()).toBe(true);
  await expect(initializeKeyEnvelope('replacement-password')).rejects.toThrow('already exists');
  await resumeAccountDeletion();
  expect(await isKeyEnvelopeInitialized()).toBe(false);
});

test('existing account cannot be overwritten by onboarding', async () => {
  const snapshot = new Map(values);
  await expect(initializeKeyEnvelope('replacement-password')).rejects.toThrow('already exists');
  expect(values).toEqual(snapshot);
});

test('concurrent onboarding cannot create two different key envelopes', async () => {
  await deleteAccount(password);
  const results = await Promise.allSettled([
    initializeKeyEnvelope('first-password'),
    initializeKeyEnvelope('second-password'),
  ]);
  expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected']);
  await expect(unwrapDEK('first-password')).resolves.toBeTruthy();
  await expect(unwrapDEK('second-password')).rejects.toThrow();
});

test('password validation and locked sessions prevent account changes', async () => {
  await expect(changePassword(password, 'short')).rejects.toThrow('passwordTooShort');
  await expect(changePassword(password, '        ')).rejects.toThrow('passwordTooShort');
  await expect(changePassword(password, 'a'.repeat(257))).rejects.toThrow('passwordTooLong');
  await expect(changePassword(password, password)).rejects.toThrow('samePassword');
  lockApp();
  await expect(changePassword(password, 'new-password-123')).rejects.toThrow('sessionExpired');
  await expect(deleteAccount(password)).rejects.toThrow('sessionExpired');
});

test('password auth expiration enforces 3-day window for biometrics', async () => {
  const now = Date.now();
  const lastTime = await getLastPasswordAuthTime();
  expect(lastTime).not.toBeNull();
  expect(typeof lastTime).toBe('number');

  const twoDaysLater = (lastTime ?? now) + 2 * 24 * 60 * 60 * 1000;
  expect(await isPasswordAuthExpired(twoDaysLater)).toBe(false);

  const threeDaysLater = (lastTime ?? now) + PASSWORD_AUTH_MAX_AGE_MS;
  expect(await isPasswordAuthExpired(threeDaysLater)).toBe(true);

  const fourDaysLater = (lastTime ?? now) + 4 * 24 * 60 * 60 * 1000;
  expect(await isPasswordAuthExpired(fourDaysLater)).toBe(true);
});

test('isPasswordAuthExpired returns true if no timestamp exists or timestamp is invalid or future-skewed', async () => {
  values.delete(StorageKeys.LAST_PASSWORD_AUTH_TIME);
  expect(await isPasswordAuthExpired()).toBe(true);

  values.set(StorageKeys.LAST_PASSWORD_AUTH_TIME, 'invalid-nan');
  expect(await isPasswordAuthExpired()).toBe(true);

  const farFuture = Date.now() + 10 * 60 * 1000;
  values.set(StorageKeys.LAST_PASSWORD_AUTH_TIME, farFuture.toString());
  expect(await isPasswordAuthExpired()).toBe(true);
});

test('unlockWithBiometrics is blocked when password auth is expired', async () => {
  values.set(StorageKeys.BIOMETRIC_ENABLED, 'true');
  values.set(StorageKeys.BIOMETRIC_DEK, getActiveDek()!);

  const expiredTime = Date.now() - PASSWORD_AUTH_MAX_AGE_MS - 1000;
  await recordPasswordAuthTime(expiredTime);
  expect(await isPasswordAuthExpired()).toBe(true);

  lockApp();
  expect(await unlockWithBiometrics()).toBe(false);
  expect(isAppUnlocked()).toBe(false);

  expect(await unlockWithPassword(password)).toBe(true);
  expect(isAppUnlocked()).toBe(true);
  expect(await isPasswordAuthExpired()).toBe(false);
});

test('changePassword refreshes password auth timestamp', async () => {
  const oldTime = Date.now() - 100000;
  await recordPasswordAuthTime(oldTime);
  expect(await getLastPasswordAuthTime()).toBe(oldTime);

  await changePassword(password, 'new-password-123');
  const refreshedTime = await getLastPasswordAuthTime();
  expect(refreshedTime).toBeGreaterThanOrEqual(oldTime + 100000);
});

test('failed password unlock enforces exponential backoff after 5 consecutive failures and resets on success', async () => {
  lockApp();
  let fakeNow = 1_700_000_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => fakeNow);

  for (let i = 1; i <= 4; i++) {
    expect(await unlockWithPassword('wrong-password')).toBe(false);
    expect(getUnlockCooldownRemainingMs(fakeNow)).toBe(0);
  }

  // 5th consecutive failure triggers 5s cooldown
  expect(await unlockWithPassword('wrong-password')).toBe(false);
  expect(getUnlockCooldownRemainingMs(fakeNow)).toBe(5_000);

  // Even the correct password is rejected during cooldown without running KDF
  const deriveSpy = jest.spyOn(cryptoModule, 'deriveKey');
  expect(await unlockWithPassword(password)).toBe(false);
  expect(deriveSpy).not.toHaveBeenCalled();

  // After 5s cooldown expires, a 6th failure triggers 10s cooldown
  fakeNow += 5_000;
  expect(getUnlockCooldownRemainingMs(fakeNow)).toBe(0);
  expect(await unlockWithPassword('wrong-password')).toBe(false);
  expect(getUnlockCooldownRemainingMs(fakeNow)).toBe(10_000);

  // After 10s cooldown expires, valid unlock succeeds and resets throttle
  fakeNow += 10_000;
  expect(await unlockWithPassword(password)).toBe(true);
  expect(getUnlockCooldownRemainingMs(fakeNow)).toBe(0);

  // Next single failure does not immediately trigger cooldown again
  lockApp();
  expect(await unlockWithPassword('wrong-password')).toBe(false);
  expect(getUnlockCooldownRemainingMs(fakeNow)).toBe(0);
});

test('KDF parameter validation and web crypto dispatch enforce safe bounds', async () => {
  expect(cryptoModule.DEFAULT_KDF_PARAMS.algorithm).toBe('pbkdf2-sha256');
  expect(cryptoModule.DEFAULT_KDF_PARAMS.iterations).toBe(310_000);

  expect(() =>
    cryptoModule.validateKdfParams({
      algorithm: 'argon2id',
      memoryKb: 65536,
      iterations: 3,
      parallelism: 1,
      keyLength: 32,
    })
  ).not.toThrow();

  expect(() =>
    cryptoModule.validateKdfParams({
      algorithm: 'pbkdf2-sha256',
      memoryKb: 65536,
      iterations: 310_000,
      parallelism: 1,
      keyLength: 32,
    })
  ).not.toThrow();

  expect(() =>
    cryptoModule.validateKdfParams({
      algorithm: 'argon2id',
      memoryKb: 512,
      iterations: 3,
      parallelism: 1,
      keyLength: 32,
    })
  ).toThrow();

  expect(() =>
    cryptoModule.validateKdfParams({
      algorithm: 'argon2id',
      memoryKb: 65536,
      iterations: 11,
      parallelism: 1,
      keyLength: 32,
    })
  ).toThrow();

  expect(() =>
    cryptoModule.validateKdfParams({
      algorithm: 'argon2id',
      memoryKb: 65536,
      iterations: 3,
      parallelism: 5,
      keyLength: 32,
    })
  ).toThrow();

  expect(() =>
    cryptoModule.validateKdfParams({
      algorithm: 'pbkdf2-sha256',
      memoryKb: 65536,
      iterations: 9_999,
      parallelism: 1,
      keyLength: 32,
    })
  ).toThrow();

  expect(() =>
    cryptoModule.validateKdfParams({
      algorithm: 'pbkdf2-sha256',
      memoryKb: 65536,
      iterations: 310_000,
      parallelism: 1,
      keyLength: 16,
    })
  ).toThrow();

  const saltHex = cryptoModule.generateRandomHex(16);
  const derivedCurrent = await cryptoModule.deriveKey(
    'secret-passphrase',
    saltHex,
    cryptoModule.DEFAULT_KDF_PARAMS
  );
  const derivedLegacy = await cryptoModule.deriveKey('secret-passphrase', saltHex, {
    algorithm: 'pbkdf2-sha256',
    memoryKb: 65536,
    iterations: 3,
    parallelism: 1,
    keyLength: 32,
  });
  expect(derivedLegacy).toBe(derivedCurrent);

  await expect(
    cryptoModule.deriveKey('secret-passphrase', saltHex, {
      algorithm: 'argon2id',
      memoryKb: 65536,
      iterations: 3,
      parallelism: 1,
      keyLength: 32,
    })
  ).rejects.toThrow('UNSUPPORTED_KDF_ON_WEB');
});

test('validatePassword, generateUUID, and onboarding draft store enforce hardening rules', () => {
  expect(validatePassword('')).toEqual({ isValid: false, errorKey: 'onboarding.passwordTooShort' });
  expect(validatePassword('       ')).toEqual({
    isValid: false,
    errorKey: 'onboarding.passwordTooShort',
  });
  expect(validatePassword('   1234567   ')).toEqual({
    isValid: false,
    errorKey: 'onboarding.passwordTooShort',
  });
  expect(validatePassword('12345678')).toEqual({ isValid: true });
  expect(validatePassword('a'.repeat(256))).toEqual({ isValid: true });
  expect(validatePassword('a'.repeat(257))).toEqual({
    isValid: false,
    errorKey: 'onboarding.passwordTooLong',
  });

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const id1 = generateUUID();
  const id2 = generateUUID();
  expect(id1).toMatch(uuidRegex);
  expect(id2).toMatch(uuidRegex);
  expect(id1).not.toBe(id2);

  setOnboardingDraft({ lang: 'en', masterPassword: 'secret-password-123' });
  setOnboardingDraft({ currency: 'USD', templateOption: 'empty' });
  expect(getOnboardingDraft()).toEqual({
    lang: 'en',
    masterPassword: 'secret-password-123',
    currency: 'USD',
    templateOption: 'empty',
  });
  clearOnboardingDraft();
  expect(getOnboardingDraft()).toEqual({});
});
