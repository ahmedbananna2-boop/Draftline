import { createAppStore } from './store.ts';
import { IndexedDbRepository } from '../core/storage.ts';

export const appStore = createAppStore(new IndexedDbRepository());
