import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  Command,
  Download,
  HardDrive,
  History,
  Keyboard,
  ListTree,
  LoaderCircle,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PanelLeft,
  Search,
  Settings,
  SquarePen,
  StickyNote,
  Target,
  Undo2,
  Redo2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { registerBackHandler } from '../app/back.ts';
import { appStore } from '../app/appStore.ts';
import { matchesShortcut } from '../app/shortcuts.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import type { ModalType, SaveState, WorkspaceView } from '../app/store.ts';
import { FORMAT_META } from '../core/formats.ts';
import {
  formatShortcutLabel,
  formatShortcutParts,
  resolveShortcuts,
  type ShortcutId,
} from '../core/shortcuts.ts';
import { updateProject } from '../core/project.ts';
import { projectWordCount } from '../core/words.ts';
import { FormatGlyph, formatCount, percent } from './format.tsx';
import { NotesView } from './NotesView.tsx';
import { OutlineView } from './OutlineView.tsx';
import { StoryView } from './StoryView.tsx';
import { TimelineView } from './TimelineView.tsx';
import { WriteView } from './WriteView.tsx';

const NAV: { id: WorkspaceView; label: string; icon: LucideIcon }[] = [
  { id: 'write', label: 'Write', icon: SquarePen },
  { id: 'outline', label: 'Outline', icon: ListTree },
  { id: 'story', label: 'Story', icon: Users },
  { id: 'timeline', label: 'Timeline', icon: CalendarClock },
  { id: 'notes', label: 'Notes', icon: StickyNote },
];

const MORE_ITEMS: { modal: ModalType; label: string; icon: LucideIcon }[] = [
  { modal: 'export', label: 'Export story…', icon: Download },
  { modal: 'snapshots', label: 'Snapshots…', icon: History },
  { modal: 'goal', label: 'Word goal…', icon: Target },
  { modal: 'settings', label: 'Settings…', icon: Settings },
  { modal: 'shortcuts', label: 'Keyboard shortcuts…', icon: Keyboard },
];

function SaveBadge({ state }: { state: SaveState }) {
  const label =
    state === 'saving'
      ? 'Saving…'
      : state === 'error'
        ? 'Not saved'
        : state === 'saved'
          ? 'Saved locally'
          : 'Local only';
  const Icon = state === 'saving' ? LoaderCircle : state === 'error' ? AlertTriangle : state === 'saved' ? Check : HardDrive;
  return (
    <div
      className={`save-badge save-badge--${state}`}
      role="status"
      aria-live="polite"
      title={
        state === 'error'
          ? 'Changes could not be saved on this device'
          : state === 'saving'
            ? 'Saving to this device'
            : 'Stored on this device'
      }
    >
      <Icon size={15} className={state === 'saving' ? 'spin' : undefined} aria-hidden="true" />
      <span className="save-text">{label}</span>
    </div>
  );
}

export function Workspace() {
  const project = useCurrentProject();
  const view = useApp((state) => state.view);
  const setView = useApp((state) => state.setView);
  const projectId = useApp((state) => state.projectId);
  const focusMode = useApp((state) => state.focusMode);
  const setFocusMode = useApp((state) => state.setFocusMode);
  const saveState = useApp((state) => state.saveState);
  const canUndo = useApp((state) => state.canUndo);
  const canRedo = useApp((state) => state.canRedo);
  const mutate = useApp((state) => state.mutate);
  const openModal = useApp((state) => state.openModal);
  const setPaletteOpen = useApp((state) => state.setPaletteOpen);
  const shortcutOverrides = useApp((state) => state.settings.shortcuts);
  const shortcuts = useMemo(() => resolveShortcuts(shortcutOverrides), [shortcutOverrides]);
  const shortcutLabel = (id: ShortcutId) => formatShortcutLabel(shortcuts[id]);
  const shortcutKeys = (id: ShortcutId) => formatShortcutParts(shortcuts[id]).join(' ');
  const viewIds: ShortcutId[] = ['view-write', 'view-outline', 'view-story', 'view-timeline', 'view-notes'];

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
    setMoreOpen(false);
  }, [view, projectId]);

  useEffect(() => {
    if (focusMode) {
      setDrawerOpen(false);
      setMoreOpen(false);
    }
  }, [focusMode]);

  useEffect(() => {
    if (!drawerOpen && !moreOpen) return;
    return registerBackHandler(() => {
      if (moreOpen) {
        setMoreOpen(false);
        return true;
      }
      if (drawerOpen) {
        setDrawerOpen(false);
        return true;
      }
      return false;
    });
  }, [drawerOpen, moreOpen]);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('.topbar-more-wrap')) return;
      setMoreOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!matchesShortcut(event, 'cancel')) return;
      event.preventDefault();
      event.stopPropagation();
      setMoreOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [moreOpen]);

  if (!project) return null;

  const words = projectWordCount(project);
  const progress = percent(words, project.goalWords);
  const meta = FORMAT_META[project.format];

  const openView = (next: WorkspaceView) => {
    setMoreOpen(false);
    setDrawerOpen(false);
    setView(next);
  };

  const closeMoreAndOpen = (modal: ModalType) => {
    setMoreOpen(false);
    openModal(modal);
  };

  return (
    <div className={`workspace${focusMode ? ' is-focus' : ''}`} data-view={view}>
      {!focusMode ? (
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn"
              onClick={() => void appStore.getState().closeProject()}
              aria-label="Back to library"
              title="Back to library"
            >
              <ArrowLeft size={19} />
            </button>
            {view === 'write' ? (
              <button
                type="button"
                className={`structure-toggle${drawerOpen ? ' is-active' : ''}`}
                onClick={() => setDrawerOpen((open) => !open)}
                aria-label="Toggle story structure"
                aria-expanded={drawerOpen}
                title="Story structure"
              >
                <PanelLeft size={17} aria-hidden="true" />
                <span>Structure</span>
              </button>
            ) : null}
            <span className="topbar-format">
              <FormatGlyph format={project.format} size={14} />
              <span>{meta.name}</span>
            </span>
            <input
              className="topbar-title"
              value={project.title}
              onChange={(event) => {
                const title = event.target.value;
                mutate((draft) => {
                  updateProject(draft, { title });
                }, 'project-title');
              }}
              placeholder="Untitled Story"
              aria-label="Story title"
              autoComplete="off"
              spellCheck={false}
              maxLength={160}
            />
          </div>

          <div className="topbar-right">
            <SaveBadge state={saveState} />
            <div className="topbar-history">
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => appStore.getState().undo()}
                disabled={!canUndo}
                aria-label="Undo"
                title={`Undo (${shortcutLabel('undo')})`}
              >
                <Undo2 size={16} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => appStore.getState().redo()}
                disabled={!canRedo}
                aria-label="Redo"
                title={`Redo (${shortcutLabel('redo')})`}
              >
                <Redo2 size={16} />
              </button>
            </div>
            <button
              type="button"
              className="word-chip"
              onClick={() => openModal('goal')}
              title={`${formatCount(words)} of ${formatCount(project.goalWords)} words — set a goal`}
              aria-label={`${formatCount(words)} words written of ${formatCount(project.goalWords)} goal. Open word goal`}
            >
              <span className="word-chip-text">
                <strong>{formatCount(words)}</strong>
                <span className="word-chip-goal"> / {formatCount(project.goalWords)} words</span>
              </span>
              <span className="word-chip-bar" aria-hidden="true">
                <span style={{ width: `${progress}%` }} />
              </span>
            </button>
            <button
              type="button"
              className="palette-trigger"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              title={`Search and commands (${shortcutLabel('palette')})`}
            >
              <Command size={16} className="palette-icon-desktop" aria-hidden="true" />
              <Search size={17} className="palette-icon-mobile" aria-hidden="true" />
              <span className="palette-trigger-label">Commands</span>
              <kbd>{shortcutKeys('palette')}</kbd>
            </button>
            <button
              type="button"
              className="btn btn--soft btn--sm topbar-export"
              onClick={() => openModal('export')}
            >
              <Download size={15} aria-hidden="true" />
              Export
            </button>
            <button
              type="button"
              className="icon-btn topbar-focus"
              onClick={() => setFocusMode(true)}
              aria-label="Enter focus mode"
              title={`Focus mode (${shortcutLabel('focus')})`}
            >
              <Maximize2 size={17} />
            </button>
            <div className="topbar-more-wrap">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setMoreOpen((open) => !open)}
                aria-label="More actions"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                title="More actions"
              >
                <MoreHorizontal size={19} />
              </button>
              {moreOpen ? (
                <div className="popover-menu topbar-menu" role="menu" aria-label="More actions">
                  {MORE_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.modal}
                        type="button"
                        role="menuitem"
                        className="popover-item"
                        onClick={() => closeMoreAndOpen(item.modal)}
                      >
                        <Icon size={16} aria-hidden="true" />
                        {item.label}
                      </button>
                    );
                  })}
                  <div className="popover-divider" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="popover-item"
                    onClick={() => {
                      setMoreOpen(false);
                      setFocusMode(true);
                    }}
                  >
                    <Maximize2 size={16} aria-hidden="true" />
                    Focus mode
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="popover-item"
                    onClick={() => {
                      setMoreOpen(false);
                      void appStore.getState().closeProject();
                    }}
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    Back to library
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
      ) : null}

      <div className="workspace-body">
        {!focusMode ? (
          <nav className="rail" aria-label="Story tools">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`rail-item${active ? ' is-active' : ''}`}
                  onClick={() => openView(item.id)}
                  aria-current={active ? 'page' : undefined}
                  title={`${item.label} (${shortcutLabel(viewIds.find((id) => id.endsWith(item.id)) ?? 'view-write')})`}
                >
                  <Icon size={19} aria-hidden="true" strokeWidth={active ? 2.1 : 1.8} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        ) : null}

        <main className="workspace-main" aria-label={`${meta.name} workspace — ${NAV.find((entry) => entry.id === view)?.label ?? ''}`}>
          {view === 'write' ? (
            <WriteView drawerOpen={drawerOpen} onDrawerOpenChange={setDrawerOpen} />
          ) : view === 'outline' ? (
            <OutlineView />
          ) : view === 'story' ? (
            <StoryView />
          ) : view === 'timeline' ? (
            <TimelineView />
          ) : (
            <NotesView />
          )}
        </main>
      </div>

      {!focusMode ? (
        <nav className="bottom-nav" aria-label="Story tools">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`bottom-nav-item${active ? ' is-active' : ''}`}
                onClick={() => openView(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={19} aria-hidden="true" strokeWidth={active ? 2.1 : 1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      ) : null}

      {focusMode ? (
        <>
          <div className="focus-exit">
            <span className="focus-save">
              {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : 'Saved locally'}
            </span>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => setFocusMode(false)}
            >
              <Minimize2 size={15} aria-hidden="true" />
              Exit focus
              <kbd>Esc</kbd>
            </button>
          </div>
          <div className="focus-meter" aria-hidden="true">
            {formatCount(words)} words · {progress}% of {formatCount(project.goalWords)} goal
          </div>
        </>
      ) : null}
    </div>
  );
}
