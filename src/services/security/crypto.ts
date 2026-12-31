import * as ExpoCrypto from 'expo-crypto';
import QuickCrypto from 'react-native-quick-crypto';

export type KdfAlgorithm = 'argon2id' | 'pbkdf2-sha256';

export interface KdfParameters {
  algorithm: KdfAlgorithm;
  memoryKb: number;
  iterations: number;
  parallelism: number;
  keyLength: number;
}

export const DEFAULT_KDF_PARAMS: KdfParameters = {
  algorithm: 'argon2id',
  memoryKb: 65536,
  iterations: 3,
  parallelism: 1,
  keyLength: 32,
};

export function validateKdfParams(params: KdfParameters): void {
  if (!params || typeof params !== 'object') {
    throw new Error('Invalid KDF parameters.');
  }
  if (params.keyLength !== 32) {
    throw new Error('Invalid KDF keyLength: must be 32.');
  }
  if (params.algorithm === 'argon2id') {
    if (
      !Number.isInteger(params.memoryKb) ||
      params.memoryKb < 1024 ||
      params.memoryKb > 262144
    ) {
      throw new Error('Invalid Argon2id memoryKb parameter.');
    }
    if (
      !Number.isInteger(params.iterations) ||
      params.iterations < 1 ||
      params.iterations > 10
    ) {
      throw new Error('Invalid Argon2id iterations parameter.');
    }
    if (
      !Number.isInteger(params.parallelism) ||
      params.parallelism < 1 ||
      params.parallelism > 4
    ) {
      throw new Error('Invalid Argon2id parallelism parameter.');
    }
    return;
  }
  if (params.algorithm === 'pbkdf2-sha256') {
    if (
      !Number.isInteger(params.iterations) ||
      params.iterations < 10_000 ||
      params.iterations > 1_000_000
    ) {
      throw new Error('Invalid PBKDF2 iterations parameter.');
    }
    return;
  }
  throw new Error('Unsupported KDF algorithm.');
}

export function generateRandomHex(byteCount: number = 32): string {
  const bytes = ExpoCrypto.getRandomBytes(byteCount);
  const byteArray = Array.from(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  return byteArray.map((b: number) => b.toString(16).padStart(2, '0')).join('');
}

export async function deriveKey(
  passwordStr: string,
  saltHex: string,
  params: KdfParameters = DEFAULT_KDF_PARAMS
): Promise<string> {
  validateKdfParams(params);

  const passwordBuffer = QuickCrypto.Buffer.from(passwordStr, 'utf8');
  const saltBuffer = QuickCrypto.Buffer.from(saltHex, 'hex');

  if (params.algorithm === 'pbkdf2-sha256') {
    return new Promise((resolve, reject) => {
      try {
        QuickCrypto.pbkdf2(
          passwordBuffer,
          saltBuffer,
          params.iterations,
          params.keyLength,
          'sha256',
          (error, derivedKey) => {
            if (error || !derivedKey) {
              return reject(error ?? new Error('PBKDF2 key derivation failed.'));
            }
            resolve(derivedKey.toString('hex'));
          }
        );
      } catch (error) {
        reject(error);
      }
    });
  }

  return new Promise((resolve, reject) => {
    try {
      QuickCrypto.argon2(
        'argon2id',
        {
          message: passwordBuffer,
          nonce: saltBuffer,
          parallelism: params.parallelism,
          tagLength: params.keyLength,
          memory: params.memoryKb,
          passes: params.iterations,
          version: 0x13,
        },
        (error, derivedKey) => {
          if (error || !derivedKey) {
            return reject(error ?? new Error('Argon2id key derivation failed.'));
          }
          resolve(derivedKey.toString('hex'));
        }
      );
    } catch (error) {
      reject(error);
    }
  });
}

export async function deriveKeyArgon2id(
  passwordStr: string,
  saltHex: string,
  params: KdfParameters = DEFAULT_KDF_PARAMS
): Promise<string> {
  return deriveKey(passwordStr, saltHex, params);
}

export async function encryptAesGcm(
  plaintext: string,
  keyHex: string
): Promise<{ ciphertextHex: string; nonceHex: string; authTagHex: string }> {
  const nonceHex = generateRandomHex(12);

  const keyBuffer = QuickCrypto.Buffer.from(keyHex, 'hex');
  const nonceBuffer = QuickCrypto.Buffer.from(nonceHex, 'hex');

  const cipher = QuickCrypto.createCipheriv('aes-256-gcm', keyBuffer, nonceBuffer);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTagHex = cipher.getAuthTag().toString('hex');

  return {
    ciphertextHex: encrypted,
    nonceHex,
    authTagHex,
  };
}

export async function decryptAesGcm(
  ciphertextHex: string,
  keyHex: string,
  nonceHex: string,
  authTagHex: string
): Promise<string> {
  const keyBuffer = QuickCrypto.Buffer.from(keyHex, 'hex');
  const nonceBuffer = QuickCrypto.Buffer.from(nonceHex, 'hex');
  const authTagBuffer = QuickCrypto.Buffer.from(authTagHex, 'hex');

  const decipher = QuickCrypto.createDecipheriv('aes-256-gcm', keyBuffer, nonceBuffer);
  decipher.setAuthTag(authTagBuffer);

  let decrypted = decipher.update(ciphertextHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}
