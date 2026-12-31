import { Platform } from 'react-native';
import { pickBackupFile, writeBackupToFile } from '../backup-storage';

const mockPlatform = Platform as { OS: string };
const mockWrite = jest.fn();
const mockCreateFile = jest.fn((_name: string, _type: string) => ({ write: mockWrite }));
const mockPickDirectory = jest.fn();
const mockPickFile = jest.fn();

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('@/shared/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('expo-file-system', () => ({
  Directory: class {
    uri: string;
    name = 'Backups';
    constructor(uri: string) { this.uri = uri; }
    createFile(name: string, type: string) { return mockCreateFile(name, type); }
    static pickDirectoryAsync() { return mockPickDirectory(); }
  },
  File: { pickFileAsync: (options: unknown) => mockPickFile(options) },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockPlatform.OS = 'ios';
  mockWrite.mockReset();
  mockCreateFile.mockReset().mockReturnValue({ write: mockWrite });
  mockPickDirectory.mockReset().mockResolvedValue({
    uri: 'content://backups', name: 'Backups', createFile: mockCreateFile,
  });
  mockPickFile.mockReset();
});

test.each(['ios', 'android'])('%s backup without a saved folder writes to a user-selected destination', async (platform) => {
  mockPlatform.OS = platform;
  await expect(writeBackupToFile('encrypted payload', 'backup.json')).resolves.toMatchObject({
    success: true, destination: 'folder', folderName: 'Backups',
  });
  expect(mockPickDirectory).toHaveBeenCalledTimes(1);
  expect(mockCreateFile).toHaveBeenCalledWith('backup.json', 'application/json');
  expect(mockWrite).toHaveBeenCalledWith('encrypted payload');
});

test('a configured native folder is used directly', async () => {
  await expect(writeBackupToFile('encrypted', 'backup.json', { uri: 'content://saved', folderName: 'Saved' }))
    .resolves.toMatchObject({ success: true, destination: 'folder', folderName: 'Saved' });
  expect(mockPickDirectory).not.toHaveBeenCalled();
  expect(mockWrite).toHaveBeenCalledWith('encrypted');
});

test('an expired folder permission prompts for a new destination', async () => {
  mockCreateFile.mockImplementationOnce(() => { throw new Error('Permission expired'); });
  await expect(writeBackupToFile('encrypted', 'backup.json', { uri: 'content://expired' }))
    .resolves.toMatchObject({ success: true, destination: 'folder' });
  expect(mockPickDirectory).toHaveBeenCalledTimes(1);
  expect(mockWrite).toHaveBeenCalledTimes(1);
});

test('canceling native save reports failure without writing a hidden sandbox copy', async () => {
  mockPickDirectory.mockRejectedValue(Object.assign(new Error('Canceled'), { name: 'AbortError' }));
  await expect(writeBackupToFile('encrypted', 'backup.json')).resolves.toMatchObject({ success: false });
  expect(mockWrite).not.toHaveBeenCalled();
});

test('a failed file write never reports a saved backup', async () => {
  mockWrite.mockImplementation(() => { throw new Error('Disk full'); });
  await expect(writeBackupToFile('encrypted', 'backup.json')).resolves.toMatchObject({ success: false });
});

test('native restore reads the SDK 57 picker result', async () => {
  mockPickFile.mockResolvedValue({
    canceled: false,
    result: { name: 'backup.json', size: 2048, text: async () => 'encrypted' },
  });
  await expect(pickBackupFile()).resolves.toEqual({ name: 'backup.json', size: '2.0 KB', content: 'encrypted' });
  expect(mockPickFile).toHaveBeenCalledWith({ mimeTypes: ['application/json'] });
});

test('canceling native restore returns null', async () => {
  mockPickFile.mockResolvedValue({ canceled: true, result: null });
  await expect(pickBackupFile()).resolves.toBeNull();
});

test('canceling the browser file input settles the picker promise', async () => {
  mockPlatform.OS = 'web';
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const input: { oncancel?: () => void; click: () => void } = { click: () => input.oncancel?.() };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => input } });
  try {
    await expect(pickBackupFile()).resolves.toBeNull();
    expect(mockPickFile).not.toHaveBeenCalled();
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
