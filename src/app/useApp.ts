import { useStore } from 'zustand';
import { appStore } from './appStore.ts';
import type { AppState } from './store.ts';

export function useApp<T>(selector: (state: AppState) => T): T {
  return useStore(appStore, selector);
}

export function useCurrentProject() {
  return useApp((state) => state.projects.find((project) => project.id === state.projectId) ?? null);
}
