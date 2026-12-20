import { AssistantChatMessage } from './chatContext';

export interface AskConversation {
  id: string;
  title: string;
  messages: AssistantChatMessage[];
  attachedProductId?: string;
  useProfile: boolean;
  createdAt: string;
  updatedAt: string;
}

const DB_NAME = 'labelsense_ask_chats_db';
const DB_VERSION = 1;
const STORE_NAME = 'conversations';
const LS_FALLBACK_KEY = 'labelsense_ask_conversations_fallback_v1';

function openAskDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open Ask AI IndexedDB'));
  });
}

function readLocalFallback(): AskConversation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AskConversation[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(list: AskConversation[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export async function listAskConversations(): Promise<AskConversation[]> {
  try {
    const db = await openAskDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as AskConversation[]) || [];
        rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocalFallback().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}

export async function saveAskConversation(conv: AskConversation): Promise<void> {
  const existing = readLocalFallback().filter((c) => c.id !== conv.id);
  writeLocalFallback([conv, ...existing]);

  try {
    const db = await openAskDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(conv);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // LocalStorage fallback already updated
  }
}

export async function deleteAskConversation(id: string): Promise<void> {
  writeLocalFallback(readLocalFallback().filter((c) => c.id !== id));

  try {
    const db = await openAskDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // LocalStorage fallback already updated
  }
}

export async function renameAskConversation(id: string, title: string): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) return;

  const list = await listAskConversations();
  const target = list.find((c) => c.id === id);
  if (!target) return;

  await saveAskConversation({
    ...target,
    title: trimmed,
    updatedAt: new Date().toISOString(),
  });
}
