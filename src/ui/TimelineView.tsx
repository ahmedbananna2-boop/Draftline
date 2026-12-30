import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Clock, Milestone, Plus, Trash2 } from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import {
  addEvent,
  deleteEvent,
  linkEvent,
  moveEvent,
  updateEvent,
} from '../core/project.ts';
import type { TimelineEvent } from '../core/types.ts';
import { AutoTextarea } from './AutoTextarea.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

export function TimelineView() {
  const project = useCurrentProject();
  const mutate = useApp((state) => state.mutate);
  const editorSize = useApp((state) => state.settings.editorSize);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [focusEventId, setFocusEventId] = useState<string | null>(null);

  useEffect(() => {
    if (!focusEventId) return;
    const input = document.getElementById(`event-title-${focusEventId}`);
    if (input instanceof HTMLInputElement) {
      input.focus();
      input.select();
    }
    setFocusEventId(null);
  }, [focusEventId]);

  if (!project) return null;

  const target = confirmDeleteId
    ? project.events.find((event) => event.id === confirmDeleteId)
    : undefined;

  const patchEvent = (
    eventId: string,
    patch: Partial<Pick<TimelineEvent, 'title' | 'when' | 'description'>>,
  ) => {
    const field = Object.keys(patch).join(',');
    mutate((draft) => {
      updateEvent(draft, eventId, patch);
    }, `event:${eventId}:${field}`);
  };

  const addTimelineEvent = () => {
    let createdId: string | null = null;
    mutate((draft) => {
      const added = addEvent(draft);
      createdId = added.id;
    });
    if (createdId) setFocusEventId(createdId);
  };

  const removeEvent = () => {
    if (!target) return;
    const { id, title } = target;
    mutate((draft) => {
      deleteEvent(draft, id);
    });
    setConfirmDeleteId(null);
    appStore.getState().pushToast(`Deleted “${title.trim() || 'event'}”.`, 'info', {
      label: 'Undo',
      run: () => appStore.getState().undo(),
    });
  };

  const linkedCount = project.events.filter((event) => event.sectionId !== null).length;

  return (
    <div className="view-shell timeline-view">
      <header className="view-head">
        <div>
          <p className="eyebrow">Timeline</p>
          <h1>What happens, in order</h1>
          <p className="view-sub">
            {project.events.length} {project.events.length === 1 ? 'event' : 'events'} · {linkedCount}{' '}
            tied to a section. Order events by when they happen in the story, not by when you wrote them.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={addTimelineEvent}>
          <Plus size={16} aria-hidden="true" />
          Add event
        </button>
      </header>

      {project.events.length === 0 ? (
        <div className="empty-panel">
          <Milestone size={26} aria-hidden="true" />
          <p className="empty-title">No events yet</p>
          <p className="muted-text">
            Track beats, backstory, and turning points. Move them up or down until the order feels right.
          </p>
          <button type="button" className="btn btn--primary" onClick={addTimelineEvent}>
            <Plus size={16} aria-hidden="true" />
            Add first event
          </button>
        </div>
      ) : (
        <div className="timeline-wrap">
          <ol className="timeline-list">
            {project.events.map((event, index) => (
              <li key={event.id} className="timeline-item">
                <div className="timeline-rail" aria-hidden="true">
                  <span className="timeline-dot" />
                  <span className="timeline-line" />
                </div>
                <article className="timeline-card" aria-label={`Event ${index + 1}: ${event.title || 'Untitled'}`}>
                  <div className="timeline-card-head">
                    <span className="timeline-index" aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <input
                      id={`event-title-${event.id}`}
                      className="timeline-title"
                      value={event.title}
                      onChange={(changeEvent) => patchEvent(event.id, { title: changeEvent.target.value })}
                      placeholder="Event title"
                      aria-label="Event title"
                      autoComplete="off"
                      maxLength={140}
                    />
                    <div className="timeline-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => {
                          mutate((draft) => {
                            moveEvent(draft, event.id, -1);
                          });
                        }}
                        disabled={index === 0}
                        title="Move earlier"
                        aria-label={`Move ${event.title || 'event'} earlier`}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => {
                          mutate((draft) => {
                            moveEvent(draft, event.id, 1);
                          });
                        }}
                        disabled={index === project.events.length - 1}
                        title="Move later"
                        aria-label={`Move ${event.title || 'event'} later`}
                      >
                        <ArrowDown size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        onClick={() => setConfirmDeleteId(event.id)}
                        title="Delete event"
                        aria-label={`Delete ${event.title || 'event'}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="timeline-fields">
                    <label className="timeline-when">
                      <Clock size={14} aria-hidden="true" />
                      <span className="sr-only">When</span>
                      <input
                        value={event.when}
                        onChange={(changeEvent) => patchEvent(event.id, { when: changeEvent.target.value })}
                        placeholder="When? Day 1 · Dusk, or a date"
                        aria-label="When this happens"
                        autoComplete="off"
                        maxLength={160}
                      />
                    </label>
                    <label className="timeline-section">
                      <span className="sr-only">Linked section</span>
                      <select
                        value={event.sectionId ?? ''}
                        onChange={(changeEvent) => {
                          const sectionId = changeEvent.target.value || null;
                          mutate((draft) => {
                            linkEvent(draft, event.id, sectionId);
                          });
                        }}
                        aria-label="Linked section"
                      >
                        <option value="">Not tied to a section</option>
                        {project.sections.map((section, sectionIndex) => (
                          <option key={section.id} value={section.id}>
                            {String(sectionIndex + 1).padStart(2, '0')} · {section.title.trim() || 'Untitled'}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <AutoTextarea
                    className="timeline-description"
                    value={event.description}
                    onChange={(changeEvent) =>
                      patchEvent(event.id, { description: changeEvent.target.value })
                    }
                    placeholder="What happens, and why does it matter?"
                    aria-label="Event description"
                    resizeKey={editorSize}
                  />
                </article>
              </li>
            ))}
          </ol>
        </div>
      )}

      <ConfirmDialog
        open={target !== undefined}
        title="Delete this event?"
        message={
          <>
            <strong>{target?.title.trim() || 'Untitled event'}</strong> will be removed from the timeline.
            Sections and other entries are not affected. You can undo this from the toast.
          </>
        }
        confirmLabel="Delete event"
        onConfirm={removeEvent}
        onClose={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
