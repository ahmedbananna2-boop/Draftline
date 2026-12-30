import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Command,
  Download,
  History,
  Keyboard,
  ListTree,
  MapPin,
  Maximize2,
  Palette,
  Plus,
  Search,
  Settings,
  SquarePen,
  StickyNote,
  Target,
  Upload,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { deliverProjectBackup, importBackupWithPicker } from '../app/files.ts';
import { matchesShortcut } from '../app/shortcuts.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import { exportFileName } from '../core/export.ts';
import { FORMAT_META } from '../core/formats.ts';
import {
  formatShortcutParts,
  resolveShortcuts,
  type ShortcutId,
} from '../core/shortcuts.ts';
import { sectionWordCount } from '../core/words.ts';
import type { ThemeId } from '../core/types.ts';
import { formatCount } from './format.tsx';

interface PaletteEntry {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  accent?: string;
  keywords?: string;
  keepFocus?: boolean;
  run: () => void;
}

const THEME_LABEL: Record<ThemeId, string> = {
  obsidian: 'Obsidian',
  dusk: 'Dusk',
  paper: 'Paper',
};

const NEXT_THEME: Record<ThemeId, ThemeId> = {
  obsidian: 'dusk',
  dusk: 'paper',
  paper: 'obsidian',
};

export function CommandPalette() {
  const open = useApp((state) => state.paletteOpen);
  const shortcutOverrides = useApp((state) => state.settings.shortcuts);
  const shortcuts = useMemo(() => resolveShortcuts(shortcutOverrides), [shortcutOverrides]);
  const hint = (id: ShortcutId) => formatShortcutParts(shortcuts[id]).join(' ');
  const project = useCurrentProject();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setIndex(0);
    document.body.classList.add('palette-open');
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.classList.remove('palette-open');
    };
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const list: PaletteEntry[] = [];
    const openModal = (modal: Parameters<ReturnType<typeof appStore.getState>['openModal']>[0]) => () =>
      appStore.getState().openModal(modal);
    const go = (view: 'write' | 'outline' | 'story' | 'timeline' | 'notes') => () => {
      appStore.getState().setView(view);
    };

    if (project) {
      list.push(
        {
          id: 'view-write',
          group: 'Go to',
          label: 'Write',
          hint: hint('view-write'),
          icon: SquarePen,
          run: go('write'),
        },
        {
          id: 'view-outline',
          group: 'Go to',
          label: 'Outline',
          hint: hint('view-outline'),
          icon: ListTree,
          run: go('outline'),
        },
        {
          id: 'view-story',
          group: 'Go to',
          label: 'Story — people & places',
          hint: hint('view-story'),
          icon: Users,
          run: go('story'),
        },
        {
          id: 'view-timeline',
          group: 'Go to',
          label: 'Timeline',
          hint: hint('view-timeline'),
          icon: CalendarClock,
          run: go('timeline'),
        },
        {
          id: 'view-notes',
          group: 'Go to',
          label: 'Notes',
          hint: hint('view-notes'),
          icon: StickyNote,
          run: go('notes'),
        },
        {
          id: 'action-export',
          group: 'Actions',
          label: 'Export story…',
          hint: hint('export'),
          icon: Download,
          keywords: 'pdf docx word markdown text save',
          run: openModal('export'),
        },
        {
          id: 'action-snapshots',
          group: 'Actions',
          label: 'Snapshots & history…',
          icon: History,
          keywords: 'restore backup version',
          run: openModal('snapshots'),
        },
        {
          id: 'action-goal',
          group: 'Actions',
          label: 'Word goal…',
          icon: Target,
          keywords: 'target words progress',
          run: openModal('goal'),
        },
        {
          id: 'action-backup',
          group: 'Actions',
          label: 'Save backup (.draftline)',
          icon: Archive,
          keywords: 'download export file',
          run: () => {
            const current = appStore.getState().projects.find((item) => item.id === project.id);
            if (!current) return;
            void deliverProjectBackup(current)
              .then((result) => {
                if (result === 'canceled') return;
                appStore
                  .getState()
                  .pushToast(`Backup saved: ${exportFileName(current, 'draftline')}`, 'success');
              })
              .catch(() => {
                appStore.getState().pushToast('Could not save the backup on this device.', 'error');
              });
          },
        },
        {
          id: 'action-focus',
          group: 'Actions',
          label: 'Focus mode',
          hint: hint('focus'),
          icon: Maximize2,
          keepFocus: true,
          keywords: 'zen distraction free fullscreen',
          run: () => appStore.getState().setFocusMode(!appStore.getState().focusMode),
        },
      );

      for (const section of project.sections) {
        list.push({
          id: `section-${section.id}`,
          group: `${FORMAT_META[project.format].sectionNoun}s`,
          label: section.title.trim() || 'Untitled',
          hint: `${formatCount(sectionWordCount(section))} words`,
          icon: BookOpen,
          keywords: `${section.synopsis} section chapter scene`,
          keepFocus: true,
          run: () => appStore.getState().setActiveSection(section.id),
        });
      }
      for (const person of project.people) {
        list.push({
          id: `person-${person.id}`,
          group: 'People',
          label: person.name.trim() || 'Unnamed character',
          hint: person.role.trim() || 'Character',
          icon: UserRound,
          keywords: 'character person cast',
          keepFocus: true,
          run: () => appStore.getState().focusEntry('person', person.id),
        });
      }
      for (const place of project.places) {
        list.push({
          id: `place-${place.id}`,
          group: 'Places',
          label: place.name.trim() || 'Unnamed place',
          hint: place.kind.trim() || 'Location',
          icon: MapPin,
          keywords: 'location setting world',
          keepFocus: true,
          run: () => appStore.getState().focusEntry('place', place.id),
        });
      }
      for (const event of project.events) {
        list.push({
          id: `event-${event.id}`,
          group: 'Timeline',
          label: event.title.trim() || 'Untitled event',
          hint: event.when.trim() || 'Event',
          icon: CalendarClock,
          keywords: 'event beat plot',
          run: go('timeline'),
        });
      }
      for (const note of project.notes) {
        list.push({
          id: `note-${note.id}`,
          group: 'Notes',
          label: note.title.trim() || 'Untitled note',
          hint: note.text.replace(/\s+/g, ' ').trim().slice(0, 48) || 'Note',
          icon: StickyNote,
          keywords: 'scratchpad research',
          keepFocus: true,
          run: () => appStore.getState().focusEntry('note', note.id),
        });
      }
    }

    list.push(
      {
        id: 'action-new',
        group: 'Actions',
        label: 'New story…',
        icon: Plus,
        keywords: 'create start begin draft novel screenplay',
        keepFocus: true,
        run: openModal('new-story'),
      },
      {
        id: 'action-import',
        group: 'Actions',
        label: 'Import backup…',
        icon: Upload,
        keywords: 'open draftline file json restore',
        keepFocus: true,
        run: () => void importBackupWithPicker(),
      },
      {
        id: 'action-theme',
        group: 'Actions',
        label: 'Switch theme',
        hint: `Now: ${THEME_LABEL[appStore.getState().settings.theme]}`,
        icon: Palette,
        keywords: `theme colors dark light obsidian dusk paper appearance`,
        keepFocus: true,
        run: () => {
          const state = appStore.getState();
          state.setSettings({ theme: NEXT_THEME[state.settings.theme] });
          state.pushToast(`Theme: ${THEME_LABEL[NEXT_THEME[state.settings.theme]]}`, 'info');
        },
      },
      {
        id: 'action-settings',
        group: 'Actions',
        label: 'Settings…',
        icon: Settings,
        keywords: 'theme text size preferences import',
        keepFocus: true,
        run: openModal('settings'),
      },
      {
        id: 'action-shortcuts',
        group: 'Actions',
        label: 'Keyboard shortcuts…',
        hint: '?',
        icon: Keyboard,
        keywords: 'keys hotkeys help',
        keepFocus: true,
        run: openModal('shortcuts'),
      },
    );

    if (project) {
      list.push({
        id: 'action-library',
        group: 'Actions',
        label: 'Back to library',
        icon: ArrowLeft,
        keywords: 'close stories shelf home',
        run: () => void appStore.getState().closeProject(),
      });
    }

    return list;
  }, [project, shortcuts]);

  const visible = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = entries.filter((entry) => {
      if (tokens.length === 0) return true;
      const haystack = `${entry.label} ${entry.group} ${entry.hint ?? ''} ${entry.keywords ?? ''}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
    if (!tokens.length) return matches.slice(0, 48);
    const firstToken = tokens[0];
    const scored = matches.map((entry, position) => {
      const label = entry.label.toLowerCase();
      const score = label.startsWith(firstToken) ? 0 : label.includes(firstToken) ? 1 : 2;
      return { entry, position, score };
    });
    scored.sort((a, b) => a.score - b.score || a.position - b.position);
    return scored.slice(0, 48).map((item) => item.entry);
  }, [entries, query]);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const active = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    active?.scrollIntoView({ block: 'nearest' });
  }, [index, query, open]);

  if (!open) return null;

  const close = () => appStore.getState().setPaletteOpen(false);

  const choose = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    const state = appStore.getState();
    state.setPaletteOpen(false);
    if (state.focusMode && !entry.keepFocus) state.setFocusMode(false);
    entry.run();
  };

  let lastGroup = '';
  const rows: ReactNode[] = [];
  visible.forEach((entry, position) => {
    if (entry.group !== lastGroup) {
      lastGroup = entry.group;
      rows.push(
        <p key={`group-${entry.group}-${position}`} className="palette-group" aria-hidden="true">
          {entry.group}
        </p>,
      );
    }
    const Icon = entry.icon;
    const active = position === index;
    rows.push(
      <button
        key={entry.id}
        type="button"
        role="option"
        aria-selected={active}
        data-active={active ? 'true' : undefined}
        className={`palette-item${active ? ' is-active' : ''}`}
        onMouseMove={() => {
          if (index !== position) setIndex(position);
        }}
        onClick={() => choose(entry)}
      >
        <span className="palette-item-icon" aria-hidden="true">
          <Icon size={17} />
        </span>
        <span className="palette-item-label">{entry.label}</span>
        {entry.hint ? <span className="palette-item-hint">{entry.hint}</span> : null}
      </button>,
    );
  });

  return createPortal(
    <div
      className="palette-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className="palette-search">
          <Search size={19} aria-hidden="true" className="palette-search-icon" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sections, people, places, notes, or run a command…"
            aria-label="Search stories and commands"
            aria-controls="palette-results"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                if (visible.length > 0) setIndex((current) => (current + 1) % visible.length);
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                if (visible.length > 0) setIndex((current) => (current - 1 + visible.length) % visible.length);
              } else if (event.key === 'Enter') {
                event.preventDefault();
                choose(visible[index]);
              } else if (matchesShortcut(event.nativeEvent, 'cancel')) {
                event.preventDefault();
                event.stopPropagation();
                close();
              }
            }}
          />
          {query ? (
            <button type="button" className="palette-clear" onClick={() => setQuery('')} aria-label="Clear search">
              Clear
            </button>
          ) : (
            <kbd className="palette-kbd">Esc</kbd>
          )}
        </div>
        <div className="palette-results" id="palette-results" role="listbox" aria-label="Results" ref={listRef}>
          {visible.length === 0 ? (
            <div className="palette-empty">
              <p className="empty-title">Nothing matches “{query.trim()}”</p>
              <p className="muted-text">Try a section title, a character, a place, or a command like “export”.</p>
            </div>
          ) : (
            rows
          )}
        </div>
        <footer className="palette-foot" aria-hidden="true">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>↵</kbd> open
          </span>
          <span>
            <kbd>Esc</kbd> close
          </span>
          <span className="palette-foot-brand">
            <Command size={13} /> Draftline
          </span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
