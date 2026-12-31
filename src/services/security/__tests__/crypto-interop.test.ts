import * as webCrypto from '../crypto.web';

jest.mock('react-native-quick-crypto', () => ({
  ...jest.requireActual('node:crypto'),
  Buffer: jest.requireActual('node:buffer').Buffer,
}));
jest.mock('expo-crypto', () => ({
  getRandomBytes: (size: number) => jest.requireActual('node:crypto').randomBytes(size),
}));
const nativeCrypto = jest.requireActual<typeof import('../crypto')>('../crypto');

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

beforeAll(() => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { crypto: jest.requireActual('node:crypto').webcrypto },
  });
});

afterAll(() => {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});

test('native PBKDF2 dispatch and WebCrypto derive identical keys with Unicode and password whitespace', async () => {
  const password = '  Mật khẩu thử nghiệm 🔐  ';
  const salt = 'ab'.repeat(32);
  const params = webCrypto.DEFAULT_KDF_PARAMS;
  const nativeKey = await nativeCrypto.deriveKey(password, salt, params);
  const webKey = await webCrypto.deriveKey(password, salt, params);
  expect(nativeKey).toBe(webKey);
  expect(nativeKey).toHaveLength(64);
});

test('AES-GCM envelope fields interoperate in both directions between native calls and WebCrypto', async () => {
  const plaintext = JSON.stringify({ name: 'Ví thử nghiệm', balance: 123456 });
  const key = 'cd'.repeat(32);
  const nativeEnvelope = await nativeCrypto.encryptAesGcm(plaintext, key);
  await expect(webCrypto.decryptAesGcm(
    nativeEnvelope.ciphertextHex, key, nativeEnvelope.nonceHex, nativeEnvelope.authTagHex
  )).resolves.toBe(plaintext);
  const webEnvelope = await webCrypto.encryptAesGcm(plaintext, key);
  await expect(nativeCrypto.decryptAesGcm(
    webEnvelope.ciphertextHex, key, webEnvelope.nonceHex, webEnvelope.authTagHex
  )).resolves.toBe(plaintext);
});
