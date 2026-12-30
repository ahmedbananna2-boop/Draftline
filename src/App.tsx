import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { runBackHandlers } from './app/back.ts';
import { appStore } from './app/appStore.ts';
import { matchesShortcut } from './app/shortcuts.ts';
import { getSpellSnapshot, requestSpellSuggest } from './app/spell.ts';
import { useApp } from './app/useApp.ts';
import type { WorkspaceView } from './app/store.ts';
import type { ShortcutId } from './core/shortcuts.ts';
import { LogoMark } from './ui/Brand.tsx';
import { CommandPalette } from './ui/CommandPalette.tsx';
import { ExportModal } from './ui/ExportModal.tsx';
import { GoalModal } from './ui/GoalModal.tsx';
import { Library } from './ui/Library.tsx';
import { NewStoryModal } from './ui/NewStoryModal.tsx';
import { SettingsModal } from './ui/SettingsModal.tsx';
import { ShortcutsModal } from './ui/ShortcutsModal.tsx';
import { SnapshotsModal } from './ui/SnapshotsModal.tsx';
import { ToastHost } from './ui/ToastHost.tsx';
import { Workspace } from './ui/Workspace.tsx';

const VIEW_SHORTCUTS: { id: ShortcutId; view: WorkspaceView }[] = [
  { id: 'view-write', view: 'write' },
  { id: 'view-outline', view: 'outline' },
  { id: 'view-story', view: 'story' },
  { id: 'view-timeline', view: 'timeline' },
  { id: 'view-notes', view: 'notes' },
];

export default function App() {
  const ready = useApp((state) => state.ready);
  const hasProject = useApp((state) => state.projectId !== null);
  const modal = useApp((state) => state.modal);
  const theme = useApp((state) => state.settings.theme);
  const editorSize = useApp((state) => state.settings.editorSize);

  useEffect(() => {
    void appStore.getState().init();
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let remove: (() => void) | null = null;
    let cancelled = false;
    const onBack = async () => {
      const state = appStore.getState();
      if (state.paletteOpen) {
        state.setPaletteOpen(false);
        return;
      }
      if (runBackHandlers()) return;
      if (state.focusMode) {
        state.setFocusMode(false);
        return;
      }
      if (state.projectId) {
        await state.closeProject();
        return;
      }
      void CapacitorApp.exitApp();
    };
    void CapacitorApp.addListener('backButton', () => {
      void onBack();
    }).then((handle) => {
      if (cancelled) void handle.remove();
      else remove = () => void handle.remove();
    });
    return () => {
      cancelled = true;
      remove?.();
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const color = theme === 'paper' ? '#f3eee2' : theme === 'dusk' ? '#131019' : '#080b11';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.editorSize = editorSize;
  }, [editorSize]);

  useEffect(() => {
    const flush = () => {
      void appStore.getState().flushSaves();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = appStore.getState();

      if (matchesShortcut(event, 'palette')) {
        event.preventDefault();
        state.setPaletteOpen(!state.paletteOpen);
        return;
      }

      if (matchesShortcut(event, 'cancel')) {
        if (state.paletteOpen) {
          event.preventDefault();
          state.setPaletteOpen(false);
          return;
        }
        if (state.modal) return;
        if (state.focusMode) {
          event.preventDefault();
          state.setFocusMode(false);
        }
        return;
      }

      // Modals and the palette own the keyboard while they are open.
      if (state.modal || state.paletteOpen) return;

      if (state.projectId) {
        if (matchesShortcut(event, 'undo')) {
          event.preventDefault();
          state.undo();
          return;
        }
        if (matchesShortcut(event, 'redo')) {
          event.preventDefault();
          state.redo();
          return;
        }
        if (matchesShortcut(event, 'save')) {
          event.preventDefault();
          void state.flushSaves().then(() => {
            const after = appStore.getState();
            if (after.saveState !== 'error') after.pushToast('Saved on this device.', 'success');
          });
          return;
        }
        if (matchesShortcut(event, 'export')) {
          event.preventDefault();
          state.openModal('export');
          return;
        }
        if (matchesShortcut(event, 'focus')) {
          event.preventDefault();
          state.setFocusMode(!state.focusMode);
          return;
        }
        const viewShortcut = VIEW_SHORTCUTS.find((item) => matchesShortcut(event, item.id));
        if (viewShortcut) {
          event.preventDefault();
          if (state.focusMode) state.setFocusMode(false);
          state.setView(viewShortcut.view);
          return;
        }
        if (matchesShortcut(event, 'spell-suggest')) {
          event.preventDefault();
          if (!state.settings.spellcheck) {
            state.pushToast('English spell check is off. Turn it on in Settings → Writing.', 'info');
            return;
          }
          const ready = getSpellSnapshot().ready;
          if (!requestSpellSuggest()) {
            state.pushToast(
              ready ? 'No misspelled word at the cursor.' : 'Spell check is still loading…',
              'info',
            );
          }
          return;
        }
      }

      if (matchesShortcut(event, 'shortcuts')) {
        event.preventDefault();
        state.openModal('shortcuts');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!ready) {
    return (
      <div className="splash" role="status" aria-live="polite">
        <LogoMark size={56} />
        <p className="splash-name">Draftline</p>
        <p className="splash-sub">Opening your local library…</p>
        <span className="spinner" aria-hidden="true" />
      </div>
    );
  }

  return (
    <>
      {hasProject ? <Workspace /> : <Library />}
      {modal === 'new-story' ? <NewStoryModal /> : null}
      {modal === 'export' && hasProject ? <ExportModal /> : null}
      {modal === 'snapshots' && hasProject ? <SnapshotsModal /> : null}
      {modal === 'goal' && hasProject ? <GoalModal /> : null}
      {modal === 'settings' ? <SettingsModal /> : null}
      {modal === 'shortcuts' ? <ShortcutsModal /> : null}
      <CommandPalette />
      <ToastHost />
    </>
  );
}
