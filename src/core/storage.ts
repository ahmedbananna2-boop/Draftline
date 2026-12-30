import type { Project } from './types.ts';

export interface ProjectRepository {
  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project | null>;
  putProject(project: Project): Promise<void>;
  deleteProject(id: string): Promise<void>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;
}

export class MemoryRepository implements ProjectRepository {
  private projects = new Map<string, Project>();
  private meta = new Map<string, string>();

  async listProjects(): Promise<Project[]> {
    return [...this.projects.values()];
  }

  async getProject(id: string): Promise<Project | null> {
    return this.projects.get(id) ?? null;
  }

  async putProject(project: Project): Promise<void> {
    this.projects.set(project.id, project);
  }

  async deleteProject(id: string): Promise<void> {
    this.projects.delete(id);
  }

  async getMeta(key: string): Promise<string | null> {
    return this.meta.get(key) ?? null;
  }

  async setMeta(key: string, value: string): Promise<void> {
    this.meta.set(key, value);
  }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Storage request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Storage transaction aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('Storage transaction failed'));
  });
}

/**
 * IndexedDB is the single source of truth on every platform: Chromium's
 * WebView storage on Android and Chromium's profile storage in Electron. No
 * server, no account, no network.
 */
export class IndexedDbRepository implements ProjectRepository {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly dbName: string;

  constructor(dbName = 'draftline') {
    this.dbName = dbName;
  }

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => reject(request.error ?? new Error('Could not open local storage'));
      request.onblocked = () => reject(new Error('Local storage is blocked by another tab'));
    });
    return this.dbPromise;
  }

  async listProjects(): Promise<Project[]> {
    const db = await this.open();
    const tx = db.transaction('projects', 'readonly');
    return requestResult(tx.objectStore('projects').getAll() as IDBRequest<Project[]>);
  }

  async getProject(id: string): Promise<Project | null> {
    const db = await this.open();
    const tx = db.transaction('projects', 'readonly');
    const result = await requestResult(tx.objectStore('projects').get(id) as IDBRequest<Project | undefined>);
    return result ?? null;
  }

  async putProject(project: Project): Promise<void> {
    const db = await this.open();
    const tx = db.transaction('projects', 'readwrite');
    tx.objectStore('projects').put(project);
    await transactionDone(tx);
  }

  async deleteProject(id: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction('projects', 'readwrite');
    tx.objectStore('projects').delete(id);
    await transactionDone(tx);
  }

  async getMeta(key: string): Promise<string | null> {
    const db = await this.open();
    const tx = db.transaction('meta', 'readonly');
    const result = await requestResult(tx.objectStore('meta').get(key) as IDBRequest<string | undefined>);
    return result ?? null;
  }

  async setMeta(key: string, value: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put(value, key);
    await transactionDone(tx);
  }
}
