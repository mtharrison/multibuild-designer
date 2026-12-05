import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ProjectDocument } from '../domain/types';

const DB_NAME = 'multibuild-designer-db';
const DB_VERSION = 1;
const ACTIVE_PROJECT_KEY = 'active-project';

export interface StoredMeshBinary {
  id: string;
  format: 'stl' | '3mf';
  buffer: ArrayBuffer;
  updatedAt: number;
}

interface MultiBuildDbSchema extends DBSchema {
  projects: {
    key: string;
    value: ProjectDocument;
  };
  meshAssets: {
    key: string;
    value: StoredMeshBinary;
  };
}

let dbPromise: Promise<IDBPDatabase<MultiBuildDbSchema>> | null = null;

// In-memory fallback for non-browser test runtimes without IndexedDB
const memoryProjects = new Map<string, ProjectDocument>();
const memoryMeshes = new Map<string, StoredMeshBinary>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

async function getDb(): Promise<IDBPDatabase<MultiBuildDbSchema> | null> {
  if (!hasIndexedDb()) return null;
  if (!dbPromise) {
    dbPromise = openDB<MultiBuildDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects');
        }
        if (!db.objectStoreNames.contains('meshAssets')) {
          db.createObjectStore('meshAssets', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveActiveProject(doc: ProjectDocument): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryProjects.set(ACTIVE_PROJECT_KEY, structuredClone(doc));
    return;
  }
  await db.put('projects', doc, ACTIVE_PROJECT_KEY);
}

export async function loadActiveProject(): Promise<ProjectDocument | null> {
  const db = await getDb();
  if (!db) {
    return memoryProjects.get(ACTIVE_PROJECT_KEY) ?? null;
  }
  return (await db.get('projects', ACTIVE_PROJECT_KEY)) ?? null;
}

export async function saveMeshBinary(
  id: string,
  buffer: ArrayBuffer,
  format: 'stl' | '3mf'
): Promise<void> {
  // Clone buffer so callers can safely transfer/read independently
  const copy = buffer.slice(0);
  const record: StoredMeshBinary = {
    id,
    format,
    buffer: copy,
    updatedAt: Date.now(),
  };
  const db = await getDb();
  if (!db) {
    memoryMeshes.set(id, record);
    return;
  }
  await db.put('meshAssets', record);
}

export async function loadMeshBinary(id: string): Promise<StoredMeshBinary | null> {
  const db = await getDb();
  if (!db) {
    return memoryMeshes.get(id) ?? null;
  }
  return (await db.get('meshAssets', id)) ?? null;
}

export async function deleteMeshBinary(id: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    memoryMeshes.delete(id);
    return;
  }
  await db.delete('meshAssets', id);
}

export async function loadAllMeshBinaries(): Promise<Record<string, StoredMeshBinary>> {
  const db = await getDb();
  const map: Record<string, StoredMeshBinary> = {};
  if (!db) {
    for (const [k, v] of memoryMeshes.entries()) {
      map[k] = v;
    }
    return map;
  }
  const all = await db.getAll('meshAssets');
  for (const item of all) {
    map[item.id] = item;
  }
  return map;
}

export function createDebouncedAutoSaver(
  saveFn: (doc: ProjectDocument) => Promise<void>,
  delayMs = 400
): { schedule: (doc: ProjectDocument) => void; flush: () => Promise<void>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: ProjectDocument | null = null;

  const flush = async () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (pending) {
      const toSave = pending;
      pending = null;
      await saveFn(toSave);
    }
  };

  const schedule = (doc: ProjectDocument) => {
    pending = doc;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void flush();
    }, delayMs);
  };

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pending = null;
  };

  return { schedule, flush, cancel };
}
