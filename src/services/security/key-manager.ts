import { logger } from '@/shared/logger';

import {
  DEFAULT_KDF_PARAMS,
  decryptAesGcm,
  deriveKey,
  encryptAesGcm,
  generateRandomHex,
} from './crypto';
import { StorageKeys, deleteSecureItem, getSecureItem, setSecureItem } from './secure-storage';

export interface SecuritySetupResult {
  dekHex: string;
  saltHex: string;
}

interface StoredKeyEnvelope {
  ciphertextHex: string;
  nonceHex: string;
  authTagHex: string;
  saltHex: string;
}

const LEGACY_ENVELOPE_KEYS = [
  StorageKeys.WRAPPED_DEK,
  StorageKeys.KDF_SALT,
  StorageKeys.DEK_NONCE,
  StorageKeys.DEK_TAG,
] as const;

let initializing = false;

function parseKeyEnvelope(raw: string): StoredKeyEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Incorrect password or corrupted key envelope.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Key envelope is incomplete or corrupted.');
  }

  const { ciphertextHex, nonceHex, authTagHex, saltHex } = parsed as Record<string, unknown>;
  if (
    typeof ciphertextHex !== 'string' ||
    !ciphertextHex ||
    typeof nonceHex !== 'string' ||
    !nonceHex ||
    typeof authTagHex !== 'string' ||
    !authTagHex ||
    typeof saltHex !== 'string' ||
    !saltHex
  ) {
    throw new Error('Key envelope is incomplete or corrupted.');
  }

  return { ciphertextHex, nonceHex, authTagHex, saltHex };
}

export async function initializeKeyEnvelope(masterPassword: string): Promise<SecuritySetupResult> {
  if (initializing) throw new Error('Account creation is already in progress.');
  initializing = true;
  try {
    return await createKeyEnvelope(masterPassword);
  } finally {
    initializing = false;
  }
}

async function createKeyEnvelope(masterPassword: string): Promise<SecuritySetupResult> {
  if (await isKeyEnvelopeInitialized()) {
    throw new Error('An account already exists.');
  }
  const dekHex = generateRandomHex(32);
  const saltHex = generateRandomHex(32);

  const kekHex = await deriveKey(masterPassword, saltHex, DEFAULT_KDF_PARAMS);
  const wrapped = await encryptAesGcm(dekHex, kekHex);

  await setSecureItem(StorageKeys.KEY_ENVELOPE, JSON.stringify({ ...wrapped, saltHex }));

  return { dekHex, saltHex };
}

export async function unwrapDEK(masterPassword: string): Promise<string> {
  const envelope = await getSecureItem(StorageKeys.KEY_ENVELOPE);
  if (envelope) {
    const { ciphertextHex, nonceHex, authTagHex, saltHex } = parseKeyEnvelope(envelope);
    const kekHex = await deriveKey(masterPassword, saltHex, DEFAULT_KDF_PARAMS);
    try {
      return await decryptAesGcm(ciphertextHex, kekHex, nonceHex, authTagHex);
    } catch {
      throw new Error('Incorrect password or corrupted key envelope.');
    }
  }

  const wrappedHex = await getSecureItem(StorageKeys.WRAPPED_DEK);
  const nonceHex = await getSecureItem(StorageKeys.DEK_NONCE);
  const authTagHex = await getSecureItem(StorageKeys.DEK_TAG);
  const saltHex = await getSecureItem(StorageKeys.KDF_SALT);

  if (!wrappedHex || !nonceHex || !authTagHex || !saltHex) {
    throw new Error('Key envelope is incomplete or missing.');
  }

  const kekHex = await deriveKey(masterPassword, saltHex, DEFAULT_KDF_PARAMS);

  try {
    const dekHex = await decryptAesGcm(wrappedHex, kekHex, nonceHex, authTagHex);
    return dekHex;
  } catch {
    throw new Error('Incorrect password or corrupted key envelope.');
  }
}

export async function rewrapDekWithActiveDek(dekHex: string, newPassword: string): Promise<void> {
  if (!dekHex) {
    throw new Error('Active DEK is missing.');
  }

  const newSaltHex = generateRandomHex(32);
  const newKekHex = await deriveKey(newPassword, newSaltHex, DEFAULT_KDF_PARAMS);
  const newWrapped = await encryptAesGcm(dekHex, newKekHex);

  await setSecureItem(
    StorageKeys.KEY_ENVELOPE,
    JSON.stringify({ ...newWrapped, saltHex: newSaltHex })
  );

  for (const key of LEGACY_ENVELOPE_KEYS) {
    try {
      await deleteSecureItem(key);
    } catch (error) {
      logger.warn(`Failed to clean up legacy key ${key}:`, error);
    }
  }
}

export async function rewrapDEK(oldPassword: string, newPassword: string): Promise<void> {
  const dekHex = await unwrapDEK(oldPassword);
  await rewrapDekWithActiveDek(dekHex, newPassword);
}

export async function isKeyEnvelopeInitialized(): Promise<boolean> {
  const initialized = await getSecureItem(StorageKeys.IS_INITIALIZED);
  return (
    initialized === 'true' ||
    Boolean(await getSecureItem(StorageKeys.KEY_ENVELOPE)) ||
    (await getSecureItem(StorageKeys.DELETION_PENDING)) === 'true'
  );
}
