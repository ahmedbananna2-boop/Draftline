import { produce } from 'immer';
import { createStore } from 'zustand/vanilla';
import { parseProjectBackup } from '../core/backup.ts';
import { isFormatId } from '../core/formats.ts';
import { createProject, takeSnapshot } from '../core/project.ts';
import { createSampleProject } from '../core/sample.ts';
import {
  parseShortcutOverrides,
  type ShortcutOverrides,
} from '../core/shortcuts.ts';
import type { ProjectRepository } from '../core/storage.ts';
import type { EditorSize, FormatId, Project, ThemeId } from '../core/types.ts';

export type WorkspaceView = 'write' | 'outline' | 'story' | 'timeline' | 'notes';
export type StoryTab = 'people' | 'places';
export type ModalType = 'new-story' | 'export' | 'snapshots' | 'goal' | 'settings' | 'shortcuts';
export type ToastTone = 'info' | 'success' | 'error';
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

export interface Settings {
  theme: ThemeId;
  editorSize: EditorSize;
  spellcheck: boolean;
  customWords: string[];
  shortcuts: ShortcutOverrides;
}

export interface CreateStoryInput {
  title: string;
  author?: string;
  format: FormatId;
  goalWords?: number;
}

export interface FocusTarget {
  kind: 'person' | 'place' | 'note';
  id: string;
  nonce: number;
}

export interface AppState {
  ready: boolean;
  projects: Project[];
  projectId: string | null;
  activeSectionId: string | null;
  view: WorkspaceView;
  storyTab: StoryTab;
  focusTarget: FocusTarget | null;
  focusMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saveState: SaveState;
  settings: Settings;
  modal: ModalType | null;
  paletteOpen: boolean;
  toasts: Toast[];
  lastError: string | null;

  init: () => Promise<void>;
  createStory: (input: CreateStoryInput) => Promise<string>;
  createSample: () => Promise<string>;
  openProject: (id: string) => Promise<void>;
  closeProject: () => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<void>;
  importProjectFromText: (text: string) => Promise<Project>;
  mutate: (recipe: (draft: Project) => void, coalesceKey?: string) => void;
  undo: () => void;
  redo: () => void;
  flushSaves: () => Promise<void>;
  setView: (view: WorkspaceView) => void;
  setActiveSection: (sectionId: string, openWrite?: boolean) => void;
  setStoryTab: (tab: StoryTab) => void;
  focusEntry: (kind: 'person' | 'place' | 'note', id: string) => void;
  clearFocusTarget: () => void;
  setFocusMode: (focus: boolean) => void;
  setSettings: (patch: Partial<Settings>) => void;
  openModal: (modal: ModalType) => void;
  closeModal: () => void;
  setPaletteOpen: (open: boolean) => void;
  pushToast: (message: string, tone?: ToastTone, action?: ToastAction) => void;
  dismissToast: (id: number) => void;
  dispose: () => void;
}

export interface AppStoreOptions {
  autosaveMs?: number;
  autoSnapshotMs?: number;
  now?: () => Date;
}

const THEMES: ThemeId[] = ['obsidian', 'dusk', 'paper'];
const EDITOR_SIZES: EditorSize[] = ['comfortable', 'large'];

function parseCustomWords(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((word): word is string => typeof word === 'string')
      .map((word) => word.trim())
      .filter((word, index, list) => word.length > 0 && list.indexOf(word) === index);
  } catch {
    return [];
  }
}

export function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

export function createAppStore(repo: ProjectRepository, options: AppStoreOptions = {}) {
  const autosaveMs = options.autosaveMs ?? 350;
  const autoSnapshotMs = options.autoSnapshotMs ?? 10 * 60_000;
  const clock = options.now ?? (() => new Date());

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let saveChain: Promise<void> = Promise.resolve();
  let initPromise: Promise<void> | null = null;
  let toastSeq = 0;
  let focusSeq = 0;
  const pending = new Map<string, Project>();
  const past: Project[] = [];
  const future: Project[] = [];
  let lastCoalesce: { key: string; time: number } | null = null;
  const HISTORY_LIMIT = 60;

  const store = createStore<AppState>()((set, get) => {
    const resetHistory = () => {
      past.length = 0;
      future.length = 0;
      lastCoalesce = null;
    };

    const applyProject = (previous: Project) => {
      const state = get();
      const keepsActive =
        state.activeSectionId !== null &&
        previous.sections.some((section) => section.id === state.activeSectionId);
      set({
        projects: state.projects.map((project) =>
          project.id === previous.id ? previous : project,
        ),
        activeSectionId: keepsActive ? state.activeSectionId : (previous.sections[0]?.id ?? null),
        canUndo: past.length > 0,
        canRedo: future.length > 0,
      });
      queueSave(previous);
    };

    const queueSave = (project: Project) => {
      pending.set(project.id, project);
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = null;
        void get().flushSaves();
      }, autosaveMs);
      (saveTimer as { unref?: () => void }).unref?.();
      if (get().saveState !== 'saving') set({ saveState: 'saving' });
    };

    const openProjectState = (project: Project) => {
      resetHistory();
      set({
        projectId: project.id,
        activeSectionId: project.sections[0]?.id ?? null,
        view: 'write',
        storyTab: 'people',
        focusTarget: null,
        focusMode: false,
        canUndo: false,
        canRedo: false,
        modal: null,
        paletteOpen: false,
        lastError: null,
      });
    };

    const addAndOpen = async (project: Project) => {
      await repo.putProject(project);
      set((state) => ({
        projects: [...state.projects, project],
        saveState: 'saved',
      }));
      openProjectState(project);
    };

    return {
      ready: false,
      projects: [],
      projectId: null,
      activeSectionId: null,
      view: 'write',
      storyTab: 'people',
      focusTarget: null,
      focusMode: false,
      canUndo: false,
      canRedo: false,
      saveState: 'idle',
      settings: {
        theme: 'obsidian',
        editorSize: 'comfortable',
        spellcheck: true,
        customWords: [],
        shortcuts: {},
      },
      modal: null,
      paletteOpen: false,
      toasts: [],
      lastError: null,

      init: () => {
        if (initPromise) return initPromise;
        initPromise = (async () => {
          try {
            const [projects, theme, editorSize, spellcheck, customWords, shortcuts] =
              await Promise.all([
                repo.listProjects(),
                repo.getMeta('theme'),
                repo.getMeta('editorSize'),
                repo.getMeta('spellcheck'),
                repo.getMeta('customWords'),
                repo.getMeta('shortcuts'),
              ]);
            const settings: Settings = {
              theme: THEMES.includes(theme as ThemeId) ? (theme as ThemeId) : 'obsidian',
              editorSize: EDITOR_SIZES.includes(editorSize as EditorSize)
                ? (editorSize as EditorSize)
                : 'comfortable',
              spellcheck: spellcheck !== '0' && spellcheck !== 'false',
              customWords: parseCustomWords(customWords),
              shortcuts: parseShortcutOverrides(shortcuts),
            };
            set({
              projects,
              settings,
              ready: true,
              saveState: projects.length > 0 ? 'saved' : 'idle',
            });
          } catch (error) {
            set({ ready: true, lastError: errorMessage(error) });
            get().pushToast('Could not open local storage on this device.', 'error');
          }
        })();
        return initPromise;
      },

      createStory: async (input) => {
        await get().flushSaves();
        const project = createProject({
          title: input.title,
          author: input.author,
          format: input.format,
          goalWords: input.goalWords,
          now: clock().toISOString(),
        });
        await addAndOpen(project);
        return project.id;
      },

      createSample: async () => {
        await get().flushSaves();
        const base = createSampleProject();
        const now = clock().toISOString();
        const project: Project = {
          ...base,
          id: `${base.id}_${Date.now().toString(36)}`,
          createdAt: now,
          updatedAt: now,
        };
        await addAndOpen(project);
        return project.id;
      },

      openProject: async (id) => {
        await get().flushSaves();
        let project = get().projects.find((item) => item.id === id);
        if (!project) {
          try {
            project = (await repo.getProject(id)) ?? undefined;
          } catch (error) {
            set({ lastError: errorMessage(error) });
          }
        }
        if (!project) {
          get().pushToast('That story could not be found on this device.', 'error');
          return;
        }
        if (!get().projects.some((item) => item.id === id)) {
          set((state) => ({ projects: [...state.projects, project as Project] }));
        }
        openProjectState(project);
      },

      closeProject: async () => {
        await get().flushSaves();
        resetHistory();
        set({
          projectId: null,
          activeSectionId: null,
          view: 'write',
          focusMode: false,
          canUndo: false,
          canRedo: false,
          modal: null,
          paletteOpen: false,
          storyTab: 'people',
        });
      },

      deleteProject: async (id) => {
        pending.delete(id);
        if (pending.size === 0 && saveTimer) {
          clearTimeout(saveTimer);
          saveTimer = null;
        }
        await saveChain;
        try {
          await repo.deleteProject(id);
        } catch (error) {
          set({ lastError: errorMessage(error) });
          get().pushToast('Could not delete that story.', 'error');
          return;
        }
        set((state) => {
          const wasOpen = state.projectId === id;
          if (wasOpen) resetHistory();
          return {
            projects: state.projects.filter((project) => project.id !== id),
            ...(wasOpen
              ? {
                  projectId: null,
                  activeSectionId: null,
                  view: 'write' as const,
                  focusMode: false,
                  canUndo: false,
                  canRedo: false,
                  modal: null,
                  paletteOpen: false,
                }
              : {}),
            saveState: pending.size === 0 ? 'saved' : state.saveState,
          };
        });
      },

      duplicateProject: async (id) => {
        const source = get().projects.find((project) => project.id === id);
        if (!source) return;
        const copy = structuredClone(source) as Project;
        const now = clock().toISOString();
        copy.id = `${source.id}_copy_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        copy.title = `${source.title} (copy)`;
        copy.createdAt = now;
        copy.updatedAt = now;
        try {
          await repo.putProject(copy);
          set((state) => ({ projects: [...state.projects, copy] }));
          get().pushToast('Created a local copy of the story.', 'success');
        } catch (error) {
          set({ lastError: errorMessage(error) });
          get().pushToast('Could not duplicate that story.', 'error');
        }
      },

      importProjectFromText: async (text) => {
        const project = parseProjectBackup(text);
        await repo.putProject(project);
        set((state) => ({
          projects: [...state.projects, project],
          saveState: 'saved',
        }));
        openProjectState(project);
        return project;
      },

      mutate: (recipe, coalesceKey) => {
        const { projectId, projects, activeSectionId } = get();
        if (!projectId) return;
        const current = projects.find((project) => project.id === projectId);
        if (!current) return;
        const nowDate = clock();
        const nextProjects = produce(projects, (draft) => {
          const project = draft.find((item) => item.id === projectId);
          if (!project) return;
          if (autoSnapshotMs > 0) {
            const lastSnapshot = project.snapshots[project.snapshots.length - 1];
            const lastAt = Date.parse(lastSnapshot?.createdAt ?? project.createdAt);
            const hasWords = project.sections.some((section) =>
              section.blocks.some((block) => block.text.trim().length > 0),
            );
            if (hasWords && Number.isFinite(lastAt) && nowDate.getTime() - lastAt >= autoSnapshotMs) {
              takeSnapshot(project as Project, 'auto', nowDate.toISOString());
            }
          }
          recipe(project as Project);
        });
        if (nextProjects === projects) return;
        const nowMs = nowDate.getTime();
        const coalesces =
          coalesceKey !== undefined &&
          coalesceKey !== null &&
          lastCoalesce !== null &&
          lastCoalesce.key === coalesceKey &&
          nowMs - lastCoalesce.time < 900;
        if (!coalesces) {
          past.push(current);
          if (past.length > HISTORY_LIMIT) past.shift();
          future.length = 0;
        }
        lastCoalesce = coalesceKey ? { key: coalesceKey, time: nowMs } : null;
        set({
          projects: nextProjects,
          canUndo: past.length > 0,
          canRedo: future.length > 0,
        });
        const updated = nextProjects.find((project) => project.id === projectId);
        if (!updated) return;
        if (activeSectionId && !updated.sections.some((section) => section.id === activeSectionId)) {
          set({ activeSectionId: updated.sections[0]?.id ?? null });
        }
        queueSave(updated);
      },

      undo: () => {
        const { projectId, projects } = get();
        const current = projects.find((project) => project.id === projectId);
        const previous = past.pop();
        if (!current || !previous) return;
        future.push(current);
        lastCoalesce = null;
        applyProject(previous);
      },

      redo: () => {
        const { projectId, projects } = get();
        const current = projects.find((project) => project.id === projectId);
        const next = future.pop();
        if (!current || !next) return;
        past.push(current);
        lastCoalesce = null;
        applyProject(next);
      },

      flushSaves: () => {
        if (saveTimer) {
          clearTimeout(saveTimer);
          saveTimer = null;
        }
        const run = async () => {
          if (pending.size === 0) return;
          const batch = [...pending.values()];
          pending.clear();
          try {
            for (const project of batch) await repo.putProject(project);
            if (pending.size === 0) set({ saveState: 'saved', lastError: null });
          } catch (error) {
            set({ saveState: 'error', lastError: errorMessage(error) });
            get().pushToast('Changes could not be saved to this device.', 'error');
          }
        };
        saveChain = saveChain.then(run, run);
        return saveChain;
      },

      setView: (view) => set({ view }),
      setActiveSection: (sectionId, openWrite = true) =>
        set((state) => ({
          activeSectionId: sectionId,
          ...(openWrite ? { view: 'write' as const } : {}),
          ...(state.projectId ? {} : {}),
        })),
      setStoryTab: (storyTab) => set({ storyTab }),
      focusEntry: (kind, id) => {
        focusSeq += 1;
        set({
          view: kind === 'note' ? 'notes' : 'story',
          ...(kind === 'person' ? { storyTab: 'people' as const } : {}),
          ...(kind === 'place' ? { storyTab: 'places' as const } : {}),
          focusTarget: { kind, id, nonce: focusSeq },
          focusMode: false,
        });
      },
      clearFocusTarget: () => set({ focusTarget: null }),
      setFocusMode: (focusMode) =>
        set(focusMode ? { focusMode: true, view: 'write' as const } : { focusMode: false }),
      setSettings: (patch) => {
        const next = { ...get().settings, ...patch };
        set({ settings: next });
        if (patch.theme !== undefined) void repo.setMeta('theme', next.theme);
        if (patch.editorSize !== undefined) void repo.setMeta('editorSize', next.editorSize);
        if (patch.spellcheck !== undefined) void repo.setMeta('spellcheck', next.spellcheck ? '1' : '0');
        if (patch.customWords !== undefined) {
          void repo.setMeta('customWords', JSON.stringify(next.customWords));
        }
        if (patch.shortcuts !== undefined) {
          void repo.setMeta('shortcuts', JSON.stringify(next.shortcuts));
        }
      },
      openModal: (modal) => set({ modal, paletteOpen: false }),
      closeModal: () => set({ modal: null }),
      setPaletteOpen: (paletteOpen) => set({ paletteOpen, ...(paletteOpen ? { modal: null } : {}) }),
      pushToast: (message, tone = 'info', action) => {
        toastSeq += 1;
        const toast: Toast = { id: toastSeq, message, tone, action };
        set((state) => ({ toasts: [...state.toasts.slice(-3), toast] }));
      },
      dismissToast: (id) =>
        set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
      dispose: () => {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = null;
        pending.clear();
      },
    };
  });

  return store;
}

export type AppStore = ReturnType<typeof createAppStore>;

export function isKnownFormat(value: unknown): value is FormatId {
  return isFormatId(value);
}
