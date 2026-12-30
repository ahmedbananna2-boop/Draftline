import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Plus, StickyNote, Trash2 } from 'lucide-react';
import { registerBackHandler } from '../app/back.ts';
import { appStore } from '../app/appStore.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import { addNote, deleteNote, updateNote } from '../core/project.ts';
import { AutoTextarea } from './AutoTextarea.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { formatDateTime } from './format.tsx';

export function NotesView() {
  const project = useCurrentProject();
  const focusTarget = useApp((state) => state.focusTarget);
  const clearFocusTarget = useApp((state) => state.clearFocusTarget);
  const mutate = useApp((state) => state.mutate);
  const editorSize = useApp((state) => state.settings.editorSize);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [focusTitleTick, setFocusTitleTick] = useState(0);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusTarget?.kind !== 'note') return;
    setSelectedId(focusTarget.id);
    clearFocusTarget();
  }, [focusTarget, clearFocusTarget]);

  useEffect(() => {
    if (focusTitleTick === 0) return;
    const input = titleRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [focusTitleTick, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    return registerBackHandler(() => {
      setSelectedId(null);
      return true;
    });
  }, [selectedId]);

  if (!project) return null;

  const selected = project.notes.find((note) => note.id === selectedId) ?? null;

  const patchNote = (noteId: string, patch: { title?: string; text?: string }, field: string) => {
    mutate((draft) => {
      updateNote(draft, noteId, patch);
    }, `note:${noteId}:${field}`);
  };

  const addNewNote = () => {
    let createdId: string | null = null;
    mutate((draft) => {
      const added = addNote(draft);
      createdId = added.id;
    });
    if (createdId) {
      setSelectedId(createdId);
      setFocusTitleTick((tick) => tick + 1);
    }
  };

  const removeSelected = () => {
    if (!selected) return;
    const { id, title } = selected;
    setConfirmDelete(false);
    setSelectedId(null);
    mutate((draft) => {
      deleteNote(draft, id);
    });
    appStore.getState().pushToast(`Deleted “${title.trim() || 'Untitled note'}”.`, 'info', {
      label: 'Undo',
      run: () => appStore.getState().undo(),
    });
  };

  return (
    <div className="view-shell notes-view">
      <header className="view-head">
        <div>
          <p className="eyebrow">Notes</p>
          <h1>Scratchpad &amp; canon</h1>
          <p className="view-sub">
            Loose notes that don’t belong to a section — rules, research, questions, fragments. They travel
            with the story and its backups.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={addNewNote}>
          <Plus size={16} aria-hidden="true" />
          Add note
        </button>
      </header>

      <div className={`story-layout notes-layout${selected ? ' has-selection' : ''}`}>
        <aside className="master-pane" aria-label="Notes">
          {project.notes.length === 0 ? (
            <div className="empty-panel empty-panel--compact">
              <StickyNote size={24} aria-hidden="true" />
              <p className="empty-title">No notes yet</p>
              <p className="muted-text">Keep a scratchpad for research, rules, and questions.</p>
              <button type="button" className="btn btn--soft btn--sm" onClick={addNewNote}>
                <Plus size={14} aria-hidden="true" />
                Add note
              </button>
            </div>
          ) : (
            <ul className="entry-list">
              {project.notes.map((note) => {
                const active = note.id === selected?.id;
                const snippet = note.text.replace(/\s+/g, ' ').trim();
                return (
                  <li key={note.id}>
                    <button
                      type="button"
                      className={`entry-item${active ? ' is-active' : ''}`}
                      onClick={() => setSelectedId(note.id)}
                      aria-current={active ? 'true' : undefined}
                    >
                      <span className="avatar avatar--note" aria-hidden="true">
                        <StickyNote size={16} />
                      </span>
                      <span className="entry-copy">
                        <span className="entry-name">{note.title.trim() || 'Untitled note'}</span>
                        <span className="entry-sub">{snippet || 'No text yet'}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="detail-pane" aria-label="Note editor">
          {selected ? (
            <div className="detail-card note-card">
              <div className="detail-top">
                <button type="button" className="detail-back" onClick={() => setSelectedId(null)}>
                  <ChevronLeft size={16} aria-hidden="true" />
                  All notes
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger detail-delete"
                  onClick={() => setConfirmDelete(true)}
                  aria-label={`Delete ${selected.title.trim() || 'note'}`}
                  title="Delete note"
                >
                  <Trash2 size={17} />
                </button>
              </div>

              <input
                ref={titleRef}
                className="note-title-input"
                value={selected.title}
                onChange={(event) => patchNote(selected.id, { title: event.target.value }, 'title')}
                placeholder="Note title"
                aria-label="Note title"
                autoComplete="off"
                maxLength={160}
              />
              <p className="note-meta">Updated {formatDateTime(selected.updatedAt) || 'just now'}</p>

              <AutoTextarea
                className="note-text"
                value={selected.text}
                onChange={(event) => patchNote(selected.id, { text: event.target.value }, 'text')}
                placeholder="Write anything — questions, rules, fragments, research…"
                aria-label="Note text"
                resizeKey={editorSize}
              />
            </div>
          ) : (
            <div className="detail-empty">
              <span className="detail-empty-icon" aria-hidden="true">
                <StickyNote size={26} />
              </span>
              <p className="empty-title">Select a note</p>
              <p className="muted-text">
                Choose a note from the list, or add a new one for the ideas you don’t want to lose.
              </p>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete && selected !== null}
        title="Delete this note?"
        message={
          <>
            <strong>{selected?.title.trim() || 'Untitled note'}</strong> will be removed from this story.
            You can undo this straight away from the toast.
          </>
        }
        confirmLabel="Delete note"
        onConfirm={removeSelected}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
