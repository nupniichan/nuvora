import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

import { closeDatabase, deleteDatabase, initDatabase } from '@/database/database';
import { logger } from '@/shared/logger';
import { validatePassword } from '@/shared/validators';

import { rewrapDekWithActiveDek, unwrapDEK } from './key-manager';
import {
  StorageKeys,
  deleteSecureItem,
  getBiometricProtectedItem,
  getSecureItem,
  setBiometricProtectedItem,
  setSecureItem,
} from './secure-storage';

let activeDekInMemory: string | null = null;
let isUnlockedState: boolean = false;
let unlockInProgress = false;
let sessionGeneration = 0;

const MAX_FREE_UNLOCK_ATTEMPTS = 5;
const BASE_UNLOCK_COOLDOWN_MS = 5_000;
const MAX_UNLOCK_COOLDOWN_MS = 300_000;

let consecutiveUnlockFailures = 0;
let unlockLockedUntilMs = 0;

let sessionRevision = 0;
const sessionListeners = new Set<() => void>();

function notifySessionChange(): void {
  sessionRevision += 1;
  for (const listener of sessionListeners) {
    try {
      listener();
    } catch (error) {
      logger.error('Session change listener failed:', error);
    }
  }
}

export function getSessionRevision(): number {
  return sessionRevision;
}

export function subscribeSessionChange(listener: () => void): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function getUnlockCooldownRemainingMs(now: number = Date.now()): number {
  if (unlockLockedUntilMs <= now) {
    return 0;
  }
  return unlockLockedUntilMs - now;
}

export function resetUnlockThrottle(): void {
  consecutiveUnlockFailures = 0;
  unlockLockedUntilMs = 0;
}

export async function isBiometricsAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return hasHardware && isEnrolled;
  } catch (error) {
    logger.warn('Failed to check biometric hardware availability:', error);
    return false;
  }
}

export async function isBiometricsEnabled(): Promise<boolean> {
  const enabled = await getSecureItem(StorageKeys.BIOMETRIC_ENABLED);
  return enabled === 'true';
}

export async function setBiometricsEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    if (!activeDekInMemory) {
      throw new Error('Unlock the app before enabling biometric access.');
    }
    await setBiometricProtectedItem(StorageKeys.BIOMETRIC_DEK, activeDekInMemory);
  } else {
    await deleteSecureItem(StorageKeys.BIOMETRIC_DEK);
  }
  await setSecureItem(StorageKeys.BIOMETRIC_ENABLED, enabled ? 'true' : 'false');
}

export const PASSWORD_AUTH_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

export async function recordPasswordAuthTime(timestamp: number = Date.now()): Promise<void> {
  await setSecureItem(StorageKeys.LAST_PASSWORD_AUTH_TIME, timestamp.toString());
}

export async function getLastPasswordAuthTime(): Promise<number | null> {
  const val = await getSecureItem(StorageKeys.LAST_PASSWORD_AUTH_TIME);
  if (!val) return null;
  const num = parseInt(val, 10);
  return Number.isFinite(num) ? num : null;
}

export async function isPasswordAuthExpired(now: number = Date.now()): Promise<boolean> {
  const lastAuthTime = await getLastPasswordAuthTime();
  if (lastAuthTime === null || lastAuthTime <= 0) {
    return true;
  }
  if (lastAuthTime > now + 5 * 60 * 1000) {
    return true;
  }
  return now - lastAuthTime >= PASSWORD_AUTH_MAX_AGE_MS;
}

export async function unlockWithPassword(password: string): Promise<boolean> {
  if (unlockInProgress || getUnlockCooldownRemainingMs() > 0) {
    return false;
  }
  unlockInProgress = true;
  const generation = sessionGeneration;
  try {
    if ((await getSecureItem(StorageKeys.DELETION_PENDING)) === 'true') {
      return false;
    }
    const dekHex = await unwrapDEK(password);
    if (generation !== sessionGeneration) return false;
    await initDatabase(dekHex);
    if (generation !== sessionGeneration) {
      await closeDatabase();
      return false;
    }
    await recordPasswordAuthTime();
    if (generation !== sessionGeneration) {
      await closeDatabase();
      return false;
    }
    activeDekInMemory = dekHex;
    isUnlockedState = true;
    resetUnlockThrottle();
    notifySessionChange();
    return true;
  } catch {
    activeDekInMemory = null;
    isUnlockedState = false;
    await closeDatabase().catch(() => undefined);
    consecutiveUnlockFailures += 1;
    if (consecutiveUnlockFailures >= MAX_FREE_UNLOCK_ATTEMPTS) {
      const backoffMs = Math.min(
        MAX_UNLOCK_COOLDOWN_MS,
        BASE_UNLOCK_COOLDOWN_MS * 2 ** (consecutiveUnlockFailures - MAX_FREE_UNLOCK_ATTEMPTS)
      );
      unlockLockedUntilMs = Date.now() + backoffMs;
    }
    return false;
  } finally {
    unlockInProgress = false;
  }
}

export async function unlockWithBiometrics(): Promise<boolean> {
  if (unlockInProgress) return false;
  unlockInProgress = true;
  const generation = sessionGeneration;
  try {
    if ((await getSecureItem(StorageKeys.DELETION_PENDING)) === 'true') return false;
    const canUseBio = (await isBiometricsAvailable()) && (await isBiometricsEnabled());
    if (!canUseBio || await isPasswordAuthExpired()) return false;

    const dekHex = await getBiometricProtectedItem(StorageKeys.BIOMETRIC_DEK);
    if (!dekHex || generation !== sessionGeneration) return false;

    await initDatabase(dekHex);
    if (generation !== sessionGeneration) {
      await closeDatabase();
      return false;
    }
    activeDekInMemory = dekHex;
    isUnlockedState = true;
    resetUnlockThrottle();
    notifySessionChange();
    return true;
  } catch {
    activeDekInMemory = null;
    isUnlockedState = false;
    await closeDatabase().catch(() => undefined);
    return false;
  } finally {
    unlockInProgress = false;
  }
}

export function lockApp(): void {
  sessionGeneration += 1;
  activeDekInMemory = null;
  isUnlockedState = false;
  notifySessionChange();
  void closeDatabase().catch((error) => {
    logger.warn('Failed to close database during lockApp:', error);
  });
}

export function isAppUnlocked(): boolean {
  return isUnlockedState && activeDekInMemory !== null;
}

export function getActiveDek(): string | null {
  return activeDekInMemory;
}

let accountOperation = false;
let deletionOperation: Promise<void> | null = null;

async function verifyCurrentPassword(password: string): Promise<string> {
  const activeDek = getActiveDek();
  if (!activeDek || !isAppUnlocked()) throw new Error('accountSecurity.sessionExpired');
  let dek: string;
  try {
    dek = await unwrapDEK(password);
  } catch {
    throw new Error('accountSecurity.incorrectPassword');
  }
  if (dek !== activeDek || getActiveDek() !== activeDek || !isAppUnlocked()) {
    throw new Error('accountSecurity.sessionExpired');
  }
  return dek;
}

export async function verifyMasterPassword(password: string): Promise<boolean> {
  try {
    const activeDek = getActiveDek();
    if (!activeDek || !isAppUnlocked()) return false;
    const dek = await unwrapDEK(password);
    return dek === activeDek && getActiveDek() === activeDek && isAppUnlocked();
  } catch {
    return false;
  }
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (accountOperation) throw new Error('accountSecurity.busy');
  const validation = validatePassword(newPassword);
  if (!validation.isValid) throw new Error(validation.errorKey);
  if (currentPassword === newPassword) throw new Error('accountSecurity.samePassword');
  accountOperation = true;
  try {
    const dek = await verifyCurrentPassword(currentPassword);
    await rewrapDekWithActiveDek(dek, newPassword);
    await recordPasswordAuthTime();
  } finally {
    accountOperation = false;
  }
}

export async function resumeAccountDeletion(): Promise<void> {
  if (deletionOperation) return deletionOperation;
  deletionOperation = (async () => {
    if ((await getSecureItem(StorageKeys.DELETION_PENDING)) !== 'true') return;
    sessionGeneration += 1;
    activeDekInMemory = null;
    isUnlockedState = false;
    resetUnlockThrottle();
    notifySessionChange();
    await deleteDatabase();
    for (const key of Object.values(StorageKeys)) {
      if (key !== StorageKeys.LANGUAGE && key !== StorageKeys.DELETION_PENDING) {
        await deleteSecureItem(key);
      }
    }
    await deleteSecureItem(StorageKeys.DELETION_PENDING);
  })();
  try {
    await deletionOperation;
  } finally {
    deletionOperation = null;
  }
}

export async function deleteAccount(password: string): Promise<void> {
  if (accountOperation) throw new Error('accountSecurity.busy');
  accountOperation = true;
  try {
    if ((await getSecureItem(StorageKeys.DELETION_PENDING)) === 'true') {
      await resumeAccountDeletion();
      return;
    }
    await verifyCurrentPassword(password);
    await setSecureItem(StorageKeys.DELETION_PENDING, 'true');
    await resumeAccountDeletion();
  } finally {
    accountOperation = false;
  }
}
