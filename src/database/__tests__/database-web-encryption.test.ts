import { closeDatabase, getDatabase, initDatabase, withWriteTransaction } from '../database.web';

const STORAGE_KEY = 'nuvora_web_db_tables';
const DEK = 'a'.repeat(64);
const values = new Map<string, string>();
const storage = {
  getItem: jest.fn((key: string) => values.get(key) ?? null),
  setItem: jest.fn((key: string, value: string) => { values.set(key, value); }),
  removeItem: jest.fn((key: string) => { values.delete(key); }),
};
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

beforeEach(async () => {
  await closeDatabase();
  values.clear();
  storage.setItem.mockImplementation((key, value) => { values.set(key, value); });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage, crypto: jest.requireActual('node:crypto').webcrypto },
  });
});

afterAll(async () => {
  await closeDatabase();
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});

test('persists authenticated ciphertext and restores it using the same DEK', async () => {
  const db = await initDatabase(DEK);
  await db.runAsync('INSERT INTO accounts (id, name, balance) VALUES (?, ?, ?);',
    ['wallet', 'Private household account', 123456]);
  const saved = values.get(STORAGE_KEY)!;
  expect(saved).not.toContain('Private household account');
  expect(saved).not.toContain('123456');
  expect(JSON.parse(saved)).toMatchObject({ format: 'nuvora-web-db', version: 1 });
  await closeDatabase();
  expect(() => getDatabase()).toThrow('not been initialized');
  await initDatabase(DEK);
  expect(await getDatabase().getFirstAsync('SELECT * FROM accounts WHERE id = ?;', ['wallet']))
    .toMatchObject({ name: 'Private household account', balance: 123456 });
});

test('migrates legacy plaintext after authenticated initialization without losing records', async () => {
  values.set(STORAGE_KEY, JSON.stringify({ accounts: [{ id: 'legacy', balance: 900 }] }));
  expect(() => getDatabase()).toThrow('not been initialized');
  const db = await initDatabase(DEK);
  expect(await db.getAllAsync('SELECT * FROM accounts;')).toEqual([{ id: 'legacy', balance: 900 }]);
  expect(values.get(STORAGE_KEY)).not.toContain('legacy');
  await closeDatabase();
  await initDatabase(DEK);
  expect(await getDatabase().getAllAsync('SELECT * FROM accounts;')).toHaveLength(1);
});

test('rejects wrong keys and altered ciphertext without overwriting existing data', async () => {
  const db = await initDatabase(DEK);
  await db.runAsync('INSERT INTO accounts (id) VALUES (?);', ['wallet']);
  const saved = values.get(STORAGE_KEY)!;
  await closeDatabase();
  await expect(initDatabase('b'.repeat(64))).rejects.toThrow();
  expect(values.get(STORAGE_KEY)).toBe(saved);
  const envelope = JSON.parse(saved);
  envelope.authTagHex = `${envelope.authTagHex[0] === '0' ? '1' : '0'}${envelope.authTagHex.slice(1)}`;
  const altered = JSON.stringify(envelope);
  values.set(STORAGE_KEY, altered);
  await expect(initDatabase(DEK)).rejects.toThrow();
  expect(values.get(STORAGE_KEY)).toBe(altered);
});

test('preserves legacy data when migration cannot be saved and rejects malformed stores', async () => {
  const legacy = JSON.stringify({ accounts: [{ id: 'legacy' }] });
  values.set(STORAGE_KEY, legacy);
  storage.setItem.mockImplementation(() => { throw new Error('quota exceeded'); });
  await expect(initDatabase(DEK)).rejects.toThrow('quota exceeded');
  expect(values.get(STORAGE_KEY)).toBe(legacy);
  values.set(STORAGE_KEY, '{broken');
  await expect(initDatabase(DEK)).rejects.toThrow();
  expect(values.get(STORAGE_KEY)).toBe('{broken');
});

test('rolls back memory and durable data if encrypted transaction persistence fails', async () => {
  const db = await initDatabase(DEK);
  await db.runAsync('INSERT INTO accounts (id, balance) VALUES (?, ?);', ['wallet', 100]);
  const saved = values.get(STORAGE_KEY);
  storage.setItem.mockImplementation(() => { throw new Error('quota exceeded'); });
  await expect(withWriteTransaction(async (txn) => {
    await txn.runAsync('UPDATE accounts SET balance = ? WHERE id = ?;', [500, 'wallet']);
  })).rejects.toThrow('quota exceeded');
  expect(await db.getFirstAsync('SELECT * FROM accounts WHERE id = ?;', ['wallet']))
    .toMatchObject({ balance: 100 });
  expect(values.get(STORAGE_KEY)).toBe(saved);
});

test('rolls back a standalone write when persistence fails', async () => {
  const db = await initDatabase(DEK);
  await db.runAsync('INSERT INTO accounts (id, balance) VALUES (?, ?);', ['wallet', 100]);
  storage.setItem.mockImplementation(() => { throw new Error('quota exceeded'); });
  await expect(db.runAsync('UPDATE accounts SET balance = ? WHERE id = ?;', [500, 'wallet']))
    .rejects.toThrow('quota exceeded');
  expect(await db.getFirstAsync('SELECT * FROM accounts WHERE id = ?;', ['wallet']))
    .toMatchObject({ balance: 100 });
});

test('ordinary transactions do not persist a partial write when their callback fails', async () => {
  const db = await initDatabase(DEK);
  await db.runAsync('INSERT INTO accounts (id, balance) VALUES (?, ?);', ['wallet', 100]);
  const saved = values.get(STORAGE_KEY);
  await expect(db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE accounts SET balance = ? WHERE id = ?;', [500, 'wallet']);
    throw new Error('cancelled');
  })).rejects.toThrow('cancelled');
  expect(values.get(STORAGE_KEY)).toBe(saved);
  expect(await db.getFirstAsync('SELECT * FROM accounts WHERE id = ?;', ['wallet']))
    .toMatchObject({ balance: 100 });
});

test.each(['', 'bad', 'z'.repeat(64)])('rejects invalid DEKs before touching stored data', async (key) => {
  values.set(STORAGE_KEY, 'original');
  await expect(initDatabase(key)).rejects.toThrow('Invalid or missing');
  expect(values.get(STORAGE_KEY)).toBe('original');
});
