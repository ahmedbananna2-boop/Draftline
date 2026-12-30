import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Copy,
  MapPin,
  Plus,
  SquarePen,
  Trash2,
  Users,
} from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import { FORMATS } from '../core/formats.ts';
import {
  addSection as addSectionCommand,
  deleteSection,
  duplicateSection,
  moveSection,
  updateSection,
} from '../core/project.ts';
import { projectWordCount, sectionWordCount } from '../core/words.ts';
import { AutoTextarea } from './AutoTextarea.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { formatCount, STATUS_OPTIONS } from './format.tsx';

export function OutlineView() {
  const project = useCurrentProject();
  const mutate = useApp((state) => state.mutate);
  const setActiveSection = useApp((state) => state.setActiveSection);
  const editorSize = useApp((state) => state.settings.editorSize);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  if (!project) return null;

  const meta = FORMATS[project.format];
  const noun = meta.sectionNoun;
  const words = projectWordCount(project);
  const target = confirmDeleteId
    ? project.sections.find((section) => section.id === confirmDeleteId)
    : undefined;

  const addSection = () => {
    let createdId: string | null = null;
    mutate((draft) => {
      const added = addSectionCommand(draft);
      createdId = added.id;
    });
    if (createdId) {
      setActiveSection(createdId, false);
      const id = createdId;
      window.requestAnimationFrame(() => {
        document.getElementById(`outline-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    }
  };

  const removeSection = () => {
    if (!target) return;
    const title = target.title.trim() || 'Untitled';
    const id = target.id;
    mutate((draft) => {
      deleteSection(draft, id);
    });
    setConfirmDeleteId(null);
    appStore.getState().pushToast(`Deleted “${title}”.`, 'info', {
      label: 'Undo',
      run: () => appStore.getState().undo(),
    });
  };

  return (
    <div className="view-shell outline-view">
      <header className="view-head">
        <div>
          <p className="eyebrow">Outline</p>
          <h1>The shape of the story</h1>
          <p className="view-sub">
            {project.sections.length} {noun.toLowerCase()}
            {project.sections.length === 1 ? '' : 's'} · {formatCount(words)} words · synopsis, status,
            and links at a glance.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={addSection}>
          <Plus size={16} aria-hidden="true" />
          Add {noun.toLowerCase()}
        </button>
      </header>

      {project.sections.length === 0 ? (
        <div className="empty-panel">
          <p className="empty-title">Nothing to outline yet</p>
          <p className="muted-text">Add the first {noun.toLowerCase()} to start mapping your story.</p>
          <button type="button" className="btn btn--primary" onClick={addSection}>
            <Plus size={16} aria-hidden="true" />
            Add {noun.toLowerCase()}
          </button>
        </div>
      ) : (
        <div className="outline-list">
          {project.sections.map((section, index) => {
            const people = project.people.filter((person) => person.sectionIds.includes(section.id));
            const places = project.places.filter((place) => place.sectionIds.includes(section.id));
            const events = project.events.filter((event) => event.sectionId === section.id);
            const hasLinks = people.length + places.length + events.length > 0;
            return (
              <article
                key={section.id}
                id={`outline-${section.id}`}
                className="outline-card"
                aria-label={`${noun} ${index + 1}: ${section.title || 'Untitled'}`}
              >
                <div className="outline-index" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </div>
                <div className="outline-body">
                  <div className="outline-top">
                    <input
                      className="outline-title"
                      value={section.title}
                      onChange={(event) => {
                        const title = event.target.value;
                        mutate((draft) => {
                          updateSection(draft, section.id, { title });
                        }, `section-title:${section.id}`);
                      }}
                      placeholder="Section title"
                      aria-label={`Title for ${noun.toLowerCase()} ${index + 1}`}
                      autoComplete="off"
                      maxLength={160}
                    />
                    <label className={`status-pill status-pill--${section.status}`}>
                      <span className="status-dot" aria-hidden="true" />
                      <span className="sr-only">Status for {section.title || 'section'}</span>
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
                    <div className="outline-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setActiveSection(section.id)}
                        title="Write this section"
                        aria-label={`Write ${section.title || 'section'}`}
                      >
                        <SquarePen size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => {
                          mutate((draft) => {
                            moveSection(draft, section.id, -1);
                          });
                        }}
                        disabled={index === 0}
                        title="Move up"
                        aria-label={`Move ${section.title || 'section'} up`}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => {
                          mutate((draft) => {
                            moveSection(draft, section.id, 1);
                          });
                        }}
                        disabled={index === project.sections.length - 1}
                        title="Move down"
                        aria-label={`Move ${section.title || 'section'} down`}
                      >
                        <ArrowDown size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => {
                          mutate((draft) => {
                            duplicateSection(draft, section.id);
                          });
                        }}
                        title="Duplicate"
                        aria-label={`Duplicate ${section.title || 'section'}`}
                      >
                        <Copy size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        onClick={() => setConfirmDeleteId(section.id)}
                        title="Delete"
                        aria-label={`Delete ${section.title || 'section'}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  <AutoTextarea
                    className="outline-synopsis"
                    value={section.synopsis}
                    onChange={(event) => {
                      const synopsis = event.target.value;
                      mutate((draft) => {
                        updateSection(draft, section.id, { synopsis });
                      }, `section-synopsis:${section.id}`);
                    }}
                    placeholder="What happens here? A sentence or two for future you."
                    aria-label={`Synopsis for ${section.title || 'section'}`}
                    resizeKey={editorSize}
                  />

                  <div className="outline-foot">
                    <span className="outline-words">{formatCount(sectionWordCount(section))} words</span>
                    {hasLinks ? (
                      <span className="outline-links">
                        {people.map((person) => (
                          <span key={person.id} className="mini-chip">
                            <Users size={12} aria-hidden="true" />
                            {person.name}
                          </span>
                        ))}
                        {places.map((place) => (
                          <span key={place.id} className="mini-chip">
                            <MapPin size={12} aria-hidden="true" />
                            {place.name}
                          </span>
                        ))}
                        {events.map((event) => (
                          <span key={event.id} className="mini-chip">
                            <CalendarClock size={12} aria-hidden="true" />
                            {event.title}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="outline-no-links">No linked story entries yet</span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={target !== undefined}
        title="Delete this section?"
        message={
          <>
            <strong>{target?.title.trim() || 'Untitled'}</strong> and everything written in it will be
            removed. You can undo this straight away with the toast button, or restore a snapshot if you
            have one.
          </>
        }
        confirmLabel="Delete section"
        onConfirm={removeSection}
        onClose={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
