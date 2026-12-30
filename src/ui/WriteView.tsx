import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ListTree, NotebookPen, Plus } from 'lucide-react';
import { matchesShortcut } from '../app/shortcuts.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import { FORMATS } from '../core/formats.ts';
import {
  addSection as addSectionCommand,
  moveSection,
  updateSection,
} from '../core/project.ts';
import { sectionWordCount } from '../core/words.ts';
import { AutoTextarea } from './AutoTextarea.tsx';
import { BlockEditor } from './BlockEditor.tsx';
import { formatCount, STATUS_OPTIONS, statusLabel } from './format.tsx';

export function WriteView({
  drawerOpen,
  onDrawerOpenChange,
}: {
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
}) {
  const project = useCurrentProject();
  const activeSectionId = useApp((state) => state.activeSectionId);
  const setActiveSection = useApp((state) => state.setActiveSection);
  const mutate = useApp((state) => state.mutate);
  const focusMode = useApp((state) => state.focusMode);
  const editorSize = useApp((state) => state.settings.editorSize);

  const [autoFocusSectionId, setAutoFocusSectionId] = useState<string | null>(null);
  const [synopsisOpen, setSynopsisOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const section =
    project?.sections.find((item) => item.id === activeSectionId) ?? project?.sections[0] ?? null;
  const sectionId = section?.id ?? null;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    setSynopsisOpen(false);
  }, [sectionId]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (matchesShortcut(event, 'cancel')) onDrawerOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, onDrawerOpenChange]);

  if (!project) return null;

  const meta = FORMATS[project.format];
  const sectionWords = section ? sectionWordCount(section) : 0;

  const selectSection = (id: string) => {
    setAutoFocusSectionId(null);
    setActiveSection(id);
    onDrawerOpenChange(false);
  };

  const addSection = () => {
    let createdId: string | null = null;
    mutate((draft) => {
      const added = addSectionCommand(draft, sectionId ? { afterId: sectionId } : {});
      createdId = added.id;
    });
    if (createdId) {
      setActiveSection(createdId);
      setAutoFocusSectionId(createdId);
      onDrawerOpenChange(false);
    }
  };

  const moveActive = (direction: -1 | 1) => {
    if (!sectionId) return;
    mutate((draft) => {
      moveSection(draft, sectionId, direction);
    });
  };

  return (
    <div
      className={`write-layout${focusMode ? ' is-focus' : ''}${drawerOpen ? ' drawer-open' : ''}`}
    >
      {drawerOpen ? (
        <button
          type="button"
          className="drawer-scrim"
          aria-label="Close story structure"
          onClick={() => onDrawerOpenChange(false)}
        />
      ) : null}
      <aside className="structure-pane" aria-label="Story structure">
        <div className="structure-head">
          <div>
            <p className="eyebrow">{meta.sectionNoun}s</p>
            <p className="structure-count">
              {project.sections.length} {project.sections.length === 1 ? 'section' : 'sections'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn--accent"
            onClick={addSection}
            aria-label={`Add ${meta.sectionNoun.toLowerCase()}`}
            title={`Add ${meta.sectionNoun.toLowerCase()} (after current)`}
          >
            <Plus size={18} />
          </button>
        </div>

        <nav className="structure-list" aria-label={`${meta.sectionNoun}s`}>
          {project.sections.map((item, index) => {
            const isActive = item.id === section?.id;
            return (
              <div key={item.id} className={`structure-item${isActive ? ' is-active' : ''}`}>
                <button
                  type="button"
                  className="structure-link"
                  onClick={() => selectSection(item.id)}
                  aria-current={isActive ? 'true' : undefined}
                >
                  <span className="structure-index" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="structure-copy">
                    <span className="structure-title">{item.title.trim() || 'Untitled'}</span>
                    <span className="structure-meta">
                      <span className={`status-dot status-dot--${item.status}`} aria-hidden="true" />
                      {statusLabel(item.status)} · {formatCount(sectionWordCount(item))} words
                    </span>
                  </span>
                </button>
                {isActive && project.sections.length > 1 ? (
                  <span className="structure-moves">
                    <button
                      type="button"
                      className="structure-move"
                      onClick={() => moveActive(-1)}
                      disabled={index === 0}
                      aria-label="Move section up"
                      title="Move up"
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="structure-move"
                      onClick={() => moveActive(1)}
                      disabled={index === project.sections.length - 1}
                      aria-label="Move section down"
                      title="Move down"
                    >
                      <ChevronDown size={14} />
                    </button>
                  </span>
                ) : null}
              </div>
            );
          })}
        </nav>
      </aside>

      <section className="editor-pane" aria-label="Writing editor">
        {section ? (
          <div className="editor-scroll" ref={scrollRef}>
            <div className="editor-inner">
              <header className="editor-head">
                <input
                  className="section-title-input"
                  value={section.title}
                  onChange={(event) => {
                    const title = event.target.value;
                    mutate((draft) => {
                      updateSection(draft, section.id, { title });
                    }, `section-title:${section.id}`);
                  }}
                  placeholder="Section title"
                  aria-label="Section title"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={160}
                />
                <div className="editor-meta">
                  <label className={`status-pill status-pill--${section.status}`}>
                    <span className="status-dot" aria-hidden="true" />
                    <span className="sr-only">Section status</span>
                    <select
                      value={section.status}
                      onChange={(event) => {
                        const status = event.target.value as typeof section.status;
                        mutate((draft) => {
                          updateSection(draft, section.id, { status });
                        });
                      }}
                      aria-label="Section status"
                    >
                      {STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="editor-words">{formatCount(sectionWords)} words</span>
                  <button
                    type="button"
                    className={`meta-toggle${synopsisOpen ? ' is-open' : ''}`}
                    aria-expanded={synopsisOpen}
                    onClick={() => setSynopsisOpen((open) => !open)}
                  >
                    <NotebookPen size={14} aria-hidden="true" />
                    Synopsis
                    <ChevronDown size={13} aria-hidden="true" />
                  </button>
                </div>
                {synopsisOpen ? (
                  <AutoTextarea
                    className="section-synopsis"
                    value={section.synopsis}
                    onChange={(event) => {
                      const synopsis = event.target.value;
                      mutate((draft) => {
                        updateSection(draft, section.id, { synopsis });
                      }, `section-synopsis:${section.id}`);
                    }}
                    placeholder="What happens in this section? One or two lines."
                    aria-label="Section synopsis"
                    resizeKey={editorSize}
                  />
                ) : null}
              </header>

              <BlockEditor
                key={section.id}
                format={project.format}
                section={section}
                autoFocus={autoFocusSectionId === section.id}
              />
            </div>
          </div>
        ) : (
          <div className="view-empty">
            <ListTree size={30} aria-hidden="true" />
            <h2>No sections yet</h2>
            <p className="muted-text">
              Every story is built from {meta.sectionNoun.toLowerCase()}s. Add the first one and start
              writing.
            </p>
            <button type="button" className="btn btn--primary" onClick={addSection}>
              <Plus size={16} aria-hidden="true" />
              Add {meta.sectionNoun.toLowerCase()}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
