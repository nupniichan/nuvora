interface ExpoCryptoLike {
  randomUUID?: () => string;
  getRandomBytes?: (byteCount: number) => Uint8Array;
}

let expoCryptoUnavailable = false;

function loadExpoCrypto(): ExpoCryptoLike | null {
  if (expoCryptoUnavailable) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-crypto') as ExpoCryptoLike;
  } catch {
    expoCryptoUnavailable = true;
    return null;
  }
}

function formatUuidV4(bytes: Uint8Array): string {
  const out = new Uint8Array(16);
  out.set(bytes.subarray(0, 16));
  out[6] = (out[6] & 0x0f) | 0x40;
  out[8] = (out[8] & 0x3f) | 0x80;
  const hex = Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function generateUUID(): string {
  const expoCrypto = loadExpoCrypto();
  if (typeof expoCrypto?.randomUUID === 'function') {
    try {
      return expoCrypto.randomUUID();
    } catch {
      // Fall through to standard Web Crypto or random bytes fallback.
    }
  }
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  if (typeof expoCrypto?.getRandomBytes === 'function') {
    return formatUuidV4(expoCrypto.getRandomBytes(16));
  }
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return formatUuidV4(bytes);
  }
  throw new Error('Cryptographically secure UUID generation is unavailable.');
}
