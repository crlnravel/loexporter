import type { ExportProgressMessage, StartExportResponse } from '../shared/messages';

export type PersistedExportStatus = 'exporting' | 'completed' | 'failed' | 'cancelled' | 'interrupted';

export interface PersistedExportState {
  jobId: string;
  tabId: number;
  status: PersistedExportStatus;
  progress?: ExportProgressMessage['payload'];
  result?: StartExportResponse;
  updatedAt: number;
}

const DATABASE_NAME = 'loexporter';
const DATABASE_VERSION = 1;
const STORE_NAME = 'export-state';
const STATE_KEY = 'latest';
const MAX_STATE_AGE_MS = 30 * 60 * 1000;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this extension context.'));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onerror = () => reject(request.error || new Error('Unable to open export state storage.'));
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
  });
}

export async function saveExportState(state: PersistedExportState): Promise<void> {
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(state, STATE_KEY);
      transaction.onerror = () => reject(transaction.error || new Error('Unable to save export state.'));
      transaction.oncomplete = () => resolve();
    });
    database.close();
  } catch (error) {
    console.warn('[LoExporter] Export state persistence unavailable:', error);
  }
}

export async function loadExportState(): Promise<PersistedExportState | null> {
  try {
    const database = await openDatabase();
    const state = await new Promise<PersistedExportState | undefined>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(STATE_KEY);
      request.onerror = () => reject(request.error || new Error('Unable to load export state.'));
      request.onsuccess = () => resolve(request.result as PersistedExportState | undefined);
    });
    database.close();

    if (!state || Date.now() - state.updatedAt > MAX_STATE_AGE_MS) {
      return null;
    }
    return state;
  } catch (error) {
    console.warn('[LoExporter] Export state recovery unavailable:', error);
    return null;
  }
}
