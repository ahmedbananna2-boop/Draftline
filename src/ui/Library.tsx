import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Copy,
  Download,
  Feather,
  Keyboard,
  MoreHorizontal,
  PenLine,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { deliverProjectBackup, importBackupWithPicker } from '../app/files.ts';
import { matchesShortcut } from '../app/shortcuts.ts';
import { useApp } from '../app/useApp.ts';
import { sortProjects } from '../app/store.ts';
import { exportFileName } from '../core/export.ts';
import { FORMAT_IDS, FORMAT_META } from '../core/formats.ts';
import { formatShortcutLabel, resolveShortcuts } from '../core/shortcuts.ts';
import { projectWordCount } from '../core/words.ts';
import { formatCount, percent, relativeTime } from './format.tsx';
import type { FormatId, Project } from '../core/types.ts';
import { Brand } from './Brand.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { FormatGlyph } from './format.tsx';

type FormatFilter = 'all' | FormatId;

function FloatingIcons() {
  return (
    <div className="library-floating" aria-hidden="true">
      <span className="floating-icon icon-1">
        <Feather />
      </span>
      <span className="floating-icon icon-2">
        <Compass />
      </span>
      <span className="floating-icon icon-3">
        <BookOpen />
      </span>
      <span className="floating-icon icon-4">
        <Sparkles />
      </span>
      <span className="floating-icon icon-5">
        <PenLine />
      </span>
    </div>
  );
}

export function Library() {
  const projects = useApp((state) => state.projects);
  const ready = useApp((state) => state.ready);
  const openProject = useApp((state) => state.openProject);
  const createSample = useApp((state) => state.createSample);
  const deleteProject = useApp((state) => state.deleteProject);
  const duplicateProject = useApp((state) => state.duplicateProject);
  const openModal = useApp((state) => state.openModal);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FormatFilter>('all');
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirmProject, setConfirmProject] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    if (!menuFor) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest(`[data-card-menu="${menuFor}"]`)) return;
      setMenuFor(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (matchesShortcut(event, 'cancel')) setMenuFor(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuFor]);

  const normalizedQuery = query.trim().toLowerCase();
  const sorted = useMemo(() => sortProjects(projects), [projects]);
  const visible = sorted.filter((project) => {
    if (filter !== 'all' && project.format !== filter) return false;
    if (!normalizedQuery) return true;
    const formatName = FORMAT_META[project.format]?.name ?? '';
    const haystack = `${project.title} ${project.author} ${formatName}`.toLowerCase();
    return normalizedQuery.split(/\s+/).every((token) => haystack.includes(token));
  });

  const presentFormats = useMemo(() => {
    const counts = new Map<FormatId, number>();
    for (const project of projects) counts.set(project.format, (counts.get(project.format) ?? 0) + 1);
    return FORMAT_IDS.filter((id) => (counts.get(id) ?? 0) > 0).map((id) => ({
      id,
      count: counts.get(id) ?? 0,
    }));
  }, [projects]);

  const trySample = async () => {
    try {
      await createSample();
      appStore.getState().pushToast('Opened "The Glass Observatory" sample story.', 'success');
    } catch (error) {
      appStore
        .getState()
        .pushToast(error instanceof Error ? error.message : 'Could not open the sample.', 'error');
    }
  };

  const saveBackup = async (project: Project) => {
    try {
      const result = await deliverProjectBackup(project);
      if (result === 'canceled') return;
      appStore
        .getState()
        .pushToast(`Backup saved: ${exportFileName(project, 'draftline')}`, 'success');
    } catch {
      appStore.getState().pushToast('Could not save the backup on this device.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!confirmProject) return;
    const { id, title } = confirmProject;
    setConfirmProject(null);
    await deleteProject(id);
    if (!appStore.getState().projects.some((project) => project.id === id)) {
      appStore.getState().pushToast(`Deleted "${title}".`, 'info');
    }
  };

  return (
    <div className="library">
      <FloatingIcons />
      <header className="library-top">
        <Brand subtitle />
        <div className="library-top-actions">
          <button
            type="button"
            className="btn btn--ghost btn--sm library-import"
            onClick={() => void importBackupWithPicker()}
            title="Import a .draftline backup"
          >
            <Upload size={16} aria-hidden="true" />
            <span>Import</span>
          </button>
          <button
            type="button"
            className="icon-btn library-shortcuts"
            onClick={() => openModal('shortcuts')}
            aria-label="Keyboard shortcuts"
            title={`Keyboard shortcuts (${formatShortcutLabel(
              resolveShortcuts(appStore.getState().settings.shortcuts).shortcuts,
            )})`}
          >
            <Keyboard size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => openModal('settings')}
            aria-label="Settings"
            title="Settings"
          >
            <Settings size={18} />
          </button>
          <button
            type="button"
            className="btn btn--primary btn--sm library-new"
            onClick={() => openModal('new-story')}
          >
            <Plus size={16} aria-hidden="true" />
            New story
          </button>
        </div>
      </header>

      {!ready && projects.length === 0 ? (
        <div className="library-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          Opening your library…
        </div>
      ) : projects.length === 0 ? (
        <section className="starter-section" aria-labelledby="starter-title">
          <div className="section-head">
            <div>
              <p className="eyebrow">Start here</p>
              <h2 id="starter-title">Your shelf is ready</h2>
            </div>
          </div>
          <div className="starter-grid">
            <button
              type="button"
              className="starter-card starter-card--primary"
              onClick={() => openModal('new-story')}
            >
              <span className="starter-icon">
                <Plus size={22} aria-hidden="true" />
              </span>
              <span className="starter-copy">
                <span className="starter-title">Blank story</span>
                <span className="starter-sub">Pick a format and start writing on an empty page.</span>
              </span>
              <ArrowRight size={18} className="starter-arrow" aria-hidden="true" />
            </button>
            <button type="button" className="starter-card" onClick={() => void trySample()}>
              <span className="starter-icon">
                <BookOpen size={22} aria-hidden="true" />
              </span>
              <span className="starter-copy">
                <span className="starter-title">Explore the sample</span>
                <span className="starter-sub">
                  Open "The Glass Observatory" — a complete story showing people, places, timeline,
                  and notes.
                </span>
              </span>
              <ArrowRight size={18} className="starter-arrow" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="starter-card"
              onClick={() => void importBackupWithPicker()}
            >
              <span className="starter-icon">
                <Upload size={22} aria-hidden="true" />
              </span>
              <span className="starter-copy">
                <span className="starter-title">Import a backup</span>
                <span className="starter-sub">
                  Open a .draftline file from this device or bring one over from another.
                </span>
              </span>
              <ArrowRight size={18} className="starter-arrow" aria-hidden="true" />
            </button>
          </div>
        </section>
      ) : (
        <section className="library-section" aria-labelledby="library-title">
          <div className="section-head library-head">
            <div>
              <p className="eyebrow">On this device</p>
              <h2 id="library-title">Your library</h2>
            </div>
          </div>

          <div className="library-tools">
            <label className="search-field">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Search your stories</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search titles, authors, formats…"
                autoComplete="off"
                spellCheck={false}
              />
              {query ? (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              ) : null}
            </label>
            <div className="chip-row filter-row" role="group" aria-label="Filter by format">
              <button
                type="button"
                className={`chip${filter === 'all' ? ' is-active' : ''}`}
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                All <span className="chip-count">{projects.length}</span>
              </button>
              {presentFormats.map(({ id, count }) => (
                <button
                  key={id}
                  type="button"
                  className={`chip${filter === id ? ' is-active' : ''}`}
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                >
                  <FormatGlyph format={id} size={14} />
                  {FORMAT_META[id].name}
                  <span className="chip-count">{count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="story-grid">
            {visible.map((project) => {
              const meta = FORMAT_META[project.format];
              const words = projectWordCount(project);
              const progress = percent(words, project.goalWords);
              const title = project.title.trim() || 'Untitled Story';
              return (
                <article key={project.id} className="story-card">
                  <button
                    type="button"
                    className="story-open"
                    onClick={() => void openProject(project.id)}
                    aria-label={`Open ${title}`}
                  >
                    <span className="story-card-top">
                      <span className={`format-badge format-badge--${project.format}`}>
                        <FormatGlyph format={project.format} size={14} />
                        {meta.name}
                      </span>
                      <span className="story-card-percent">{progress}%</span>
                    </span>
                    <span className="story-card-title">{title}</span>
                    <span className="story-card-author">
                      {project.author.trim() ? `by ${project.author.trim()}` : ''}
                    </span>
                    <span className="story-card-bar" aria-hidden="true">
                      <span style={{ width: `${progress}%` }} />
                    </span>
                    <span className="story-card-stats">
                      <span>
                        <strong>{formatCount(words)}</strong> words
                      </span>
                      <span>
                        {project.sections.length} {meta.sectionNoun.toLowerCase()}
                        {project.sections.length === 1 ? '' : 's'}
                      </span>
                      <span>goal {formatCount(project.goalWords)}</span>
                    </span>
                  </button>
                  <footer className="story-card-foot">
                    <span className="story-updated" title="Last edited">
                      Edited {relativeTime(project.updatedAt)}
                    </span>
                    <div className="card-menu-wrap" data-card-menu={project.id}>
                      <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        onClick={() => setMenuFor(menuFor === project.id ? null : project.id)}
                        aria-label={`More actions for ${title}`}
                        aria-haspopup="menu"
                        aria-expanded={menuFor === project.id}
                        title="More actions"
                      >
                        <MoreHorizontal size={17} />
                      </button>
                      {menuFor === project.id ? (
                        <div className="popover-menu card-menu" role="menu" aria-label={`Actions for ${title}`}>
                          <button
                            type="button"
                            role="menuitem"
                            className="popover-item"
                            onClick={() => {
                              setMenuFor(null);
                              void duplicateProject(project.id);
                            }}
                          >
                            <Copy size={15} aria-hidden="true" />
                            Duplicate
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="popover-item"
                            onClick={() => {
                              setMenuFor(null);
                              void saveBackup(project);
                            }}
                          >
                            <Download size={15} aria-hidden="true" />
                            Save backup (.draftline)
                          </button>
                          <div className="popover-divider" role="separator" />
                          <button
                            type="button"
                            role="menuitem"
                            className="popover-item popover-item--danger"
                            onClick={() => {
                              setMenuFor(null);
                              setConfirmProject({ id: project.id, title });
                            }}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                            Delete story…
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <footer className="library-foot">
        <span>Draftline 0.1.0</span>
      </footer>

      <ConfirmDialog
        open={confirmProject !== null}
        title="Delete this story?"
        message={
          <>
            <strong>{confirmProject?.title}</strong> and all of its sections, story notes, and snapshots
            will be removed from this device. This cannot be undone. Save a backup first if you might want
            it later.
          </>
        }
        confirmLabel="Delete story"
        onConfirm={() => void confirmDelete()}
        onClose={() => setConfirmProject(null)}
      />
    </div>
  );
}
