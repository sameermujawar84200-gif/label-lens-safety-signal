import { ProductAnalysis } from '../types/ingredient';
import { compressImageToJpeg } from './imageCompression';
import { normalizeLegacyDemoImageUrl } from './openFoodFacts';
import { loadHistory, saveHistory } from './storage';

const DB_NAME = 'labelsense_db';
const DB_VERSION = 1;
const STORE_NAME = 'scans';

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('scannedAt', 'scannedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export function normalizeScanRecord(scan: ProductAnalysis): ProductAnalysis {
  const normalizedUrl = normalizeLegacyDemoImageUrl(scan.imageUrl);
  const imageSource =
    scan.imageSource ||
    (normalizedUrl.startsWith('/demo/')
      ? 'demo'
      : normalizedUrl.startsWith('data:image/')
        ? 'user-upload'
        : normalizedUrl.includes('openfoodfacts.org')
          ? 'openfoodfacts'
          : normalizedUrl
            ? 'user-upload'
            : 'placeholder');
  if (normalizedUrl === scan.imageUrl && imageSource === scan.imageSource) {
    return scan;
  }
  return {
    ...scan,
    imageUrl: normalizedUrl,
    imageSource,
  };
}

export async function prepareScanForStorage(scan: ProductAnalysis): Promise<ProductAnalysis> {
  const normalized = normalizeScanRecord(scan);
  if (
    typeof window !== 'undefined' &&
    normalized.imageUrl.startsWith('data:image/') &&
    normalized.imageUrl.length > 90_000
  ) {
    try {
      const compressed = await compressImageToJpeg(normalized.imageUrl, 480, 0.68);
      return { ...normalized, imageUrl: compressed.previewDataUrl, imageSource: 'user-upload' };
    } catch {
      return normalized;
    }
  }
  return normalized;
}

export async function getAllScansFromDb(seed: ProductAnalysis[]): Promise<ProductAnalysis[]> {
  if (!isIndexedDbSupported()) {
    return loadHistory(seed).map(normalizeScanRecord);
  }

  try {
    const db = await openDatabase();
    const items = await new Promise<ProductAnalysis[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as ProductAnalysis[]) || []);
      req.onerror = () => reject(req.error);
    });

    if (items.length === 0) {
      const legacy = loadHistory(seed).map(normalizeScanRecord);
      if (legacy.length > 0) {
        await putManyScansInDb(legacy);
      }
      db.close();
      return legacy;
    }

    db.close();
    return items
      .map(normalizeScanRecord)
      .sort((a, b) => new Date(b.scannedAt).getTime() - new Date(a.scannedAt).getTime());
  } catch {
    return loadHistory(seed).map(normalizeScanRecord);
  }
}

export async function putScanInDb(scan: ProductAnalysis): Promise<ProductAnalysis> {
  const prepared = await prepareScanForStorage(scan);
  if (!isIndexedDbSupported()) return prepared;

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(prepared);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback handled by localStorage mirror in hook
  }
  return prepared;
}

export async function putManyScansInDb(scans: ProductAnalysis[]): Promise<void> {
  if (!isIndexedDbSupported()) return;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const scan of scans) {
        store.put(scan);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Silent fallback
  }
}

export async function deleteScanFromDb(id: string): Promise<void> {
  if (!isIndexedDbSupported()) return;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Silent fallback
  }
}

export async function clearScansDb(): Promise<void> {
  if (!isIndexedDbSupported()) {
    saveHistory([]);
    return;
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    saveHistory([]);
  } catch {
    saveHistory([]);
  }
}
