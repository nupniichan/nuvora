import { Directory, File } from 'expo-file-system';
import { Platform } from 'react-native';

import { logger } from '@/shared/logger';

export interface StorageFolderInfo {
  folderName: string;
  uri?: string | null;
}

export interface RestoreFileInfo {
  content: string;
  name: string;
  size: string;
}

export type BackupSaveDestination = 'folder' | 'picker' | 'download' | 'default';

export interface WriteBackupResult {
  success: boolean;
  destination?: BackupSaveDestination;
  folderName?: string;
  filename: string;
}

type WebPermissionState = 'granted' | 'denied' | 'prompt';

interface WebFileSystemWritableFileStream {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface WebFileSystemFileHandle {
  readonly name: string;
  createWritable(): Promise<WebFileSystemWritableFileStream>;
}

export interface WebFileSystemDirectoryHandle {
  readonly name: string;
  queryPermission(descriptor: { mode: 'read' | 'readwrite' }): Promise<WebPermissionState>;
  requestPermission(descriptor: { mode: 'read' | 'readwrite' }): Promise<WebPermissionState>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<WebFileSystemFileHandle>;
}

interface WebSaveFilePickerOptions {
  suggestedName?: string;
  types?: {
    description?: string;
    accept: Record<string, string[]>;
  }[];
}

interface WebWindowWithFs extends Window {
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<WebFileSystemDirectoryHandle>;
  showSaveFilePicker?: (options?: WebSaveFilePickerOptions) => Promise<WebFileSystemFileHandle>;
}

function isAbortError(err: unknown): boolean {
  if (err instanceof Error) {
    return err.name === 'AbortError';
  }
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

function decodeFolderName(uri: string): string {
  try {
    const decoded = decodeURIComponent(uri).replace(/\/+$/, '');
    return decoded.split('/').pop() || decoded.split(':').pop() || '';
  } catch {
    return uri.split('/').pop() || '';
  }
}

function formatSizeKb(byteLength: number): string {
  return `${(Math.max(0, byteLength) / 1024).toFixed(1)} KB`;
}

function getHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      return reject(new Error('IndexedDB not supported'));
    }
    const req = window.indexedDB.open('nuvora_backup_storage', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('handles');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function storeWebDirectoryHandle(
  handle: WebFileSystemDirectoryHandle
): Promise<void> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const db = await getHandleDb();
    return await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(handle, 'backup_dir');
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch (err) {
    logger.warn('Could not store directory handle in IndexedDB:', err);
  }
}

export async function getWebDirectoryHandle(): Promise<WebFileSystemDirectoryHandle | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('indexedDB' in window)) {
    return null;
  }
  try {
    const db = await getHandleDb();
    return await new Promise<WebFileSystemDirectoryHandle | null>((resolve) => {
      const tx = db.transaction('handles', 'readonly');
      const req = tx.objectStore('handles').get('backup_dir');
      req.onsuccess = () => {
        db.close();
        const result = req.result as WebFileSystemDirectoryHandle | undefined;
        resolve(result ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch (err) {
    logger.warn('Could not read directory handle from IndexedDB:', err);
    return null;
  }
}

export async function pickStorageFolder(): Promise<StorageFolderInfo | null> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const webWindow = window as WebWindowWithFs;
    if (typeof webWindow.showDirectoryPicker === 'function') {
      try {
        const handle = await webWindow.showDirectoryPicker({ mode: 'readwrite' });
        if (handle) {
          await storeWebDirectoryHandle(handle);
          return { folderName: handle.name || '', uri: null };
        }
      } catch (err: unknown) {
        if (isAbortError(err)) return null;
        throw err;
      }
    }
    return null;
  }

  try {
    const dir = await Directory.pickDirectoryAsync();
    if (!dir?.uri) {
      return null;
    }
    return {
      folderName: dir.name || decodeFolderName(dir.uri),
      uri: dir.uri,
    };
  } catch (err) {
    logger.warn('Failed to pick backup directory:', err);
    return null;
  }
}

export async function writeBackupToFile(
  data: string,
  filename: string,
  folderInfo?: { folderName?: string | null; uri?: string | null } | null
): Promise<WriteBackupResult> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const webWindow = window as WebWindowWithFs;
    const dirHandle = await getWebDirectoryHandle();
    if (dirHandle) {
      try {
        let perm = await dirHandle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') {
          perm = await dirHandle.requestPermission({ mode: 'readwrite' });
        }
        if (perm === 'granted') {
          const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
          const writable = await fileHandle.createWritable();
          await writable.write(data);
          await writable.close();
          return {
            success: true,
            destination: 'folder',
            folderName: dirHandle.name,
            filename,
          };
        }
      } catch (err) {
        logger.warn('Directory handle write failed, falling back to picker/download:', err);
      }
    }

    if (typeof webWindow.showSaveFilePicker === 'function') {
      try {
        const handle = await webWindow.showSaveFilePicker({
          suggestedName: filename,
          types: [
            {
              description: 'JSON Backup File',
              accept: { 'application/json': ['.json'] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(data);
        await writable.close();
        return {
          success: true,
          destination: 'picker',
          filename,
        };
      } catch (err: unknown) {
        if (isAbortError(err)) {
          return { success: false, filename };
        }
        logger.warn('Save file picker failed, falling back to browser download:', err);
      }
    }

    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
    return {
      success: true,
      destination: 'download',
      filename,
    };
  }

  if (folderInfo?.uri) {
    try {
      const dir = new Directory(folderInfo.uri);
      const file = dir.createFile(filename, 'application/json');
      file.write(data);
      return {
        success: true,
        destination: 'folder',
        folderName: folderInfo.folderName || dir.name || decodeFolderName(folderInfo.uri),
        filename,
      };
    } catch (err) {
      logger.warn('Failed to write backup to selected folder; requesting a new destination:', err);
    }
  }

  try {
    // A backup must survive app deletion. Let the user select an external destination
    // rather than reporting success for an inaccessible file in the app sandbox.
    const directory = await Directory.pickDirectoryAsync();
    if (!directory?.uri) return { success: false, filename };
    const file = directory.createFile(filename, 'application/json');
    file.write(data);
    return {
      success: true,
      destination: 'folder',
      folderName: directory.name || decodeFolderName(directory.uri),
      filename,
    };
  } catch (err) {
    if (!isAbortError(err)) logger.warn('Failed to save backup to the selected destination:', err);
    return {
      success: false,
      filename,
    };
  }
}

export async function pickBackupFile(): Promise<RestoreFileInfo | null> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.oncancel = () => resolve(null);
      input.onchange = (event: Event) => {
        const target = event.target as HTMLInputElement | null;
        const file = target?.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        const sizeKb = formatSizeKb(file.size);
        const reader = new FileReader();
        reader.onload = (loadEvent: ProgressEvent<FileReader>) => {
          const content = loadEvent.target?.result;
          if (typeof content !== 'string') {
            resolve(null);
            return;
          }
          resolve({
            content,
            name: file.name,
            size: sizeKb,
          });
        };
        reader.onerror = () => resolve(null);
        reader.readAsText(file);
      };
      input.click();
    });
  }

  const picked = await File.pickFileAsync({ mimeTypes: ['application/json'] });
  if (picked.canceled || !picked.result) {
    return null;
  }

  try {
    const content = await picked.result.text();
    const sizeBytes = picked.result.size > 0 ? picked.result.size : content.length;
    return {
      content,
      name: picked.result.name,
      size: formatSizeKb(sizeBytes),
    };
  } catch (err) {
    logger.warn('Failed to read selected backup file:', err);
    throw err;
  }
}
