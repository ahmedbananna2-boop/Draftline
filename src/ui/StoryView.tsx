import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, MapPin, Plus, Trash2, UserRound, Users } from 'lucide-react';
import { registerBackHandler } from '../app/back.ts';
import { appStore } from '../app/appStore.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import {
  addPerson,
  addPlace,
  deletePerson,
  deletePlace,
  linkPerson,
  linkPlace,
  updatePerson,
  updatePlace,
} from '../core/project.ts';
import type { Person, Place } from '../core/types.ts';
import { AutoTextarea } from './AutoTextarea.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { initials } from './format.tsx';

export function StoryView() {
  const project = useCurrentProject();
  const storyTab = useApp((state) => state.storyTab);
  const setStoryTab = useApp((state) => state.setStoryTab);
  const focusTarget = useApp((state) => state.focusTarget);
  const clearFocusTarget = useApp((state) => state.clearFocusTarget);
  const mutate = useApp((state) => state.mutate);
  const editorSize = useApp((state) => state.settings.editorSize);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [focusNameTick, setFocusNameTick] = useState(0);
  const nameRef = useRef<HTMLInputElement>(null);

  const isPeople = storyTab === 'people';

  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.kind === 'person' && isPeople) {
      setSelectedId(focusTarget.id);
      clearFocusTarget();
    } else if (focusTarget.kind === 'place' && !isPeople) {
      setSelectedId(focusTarget.id);
      clearFocusTarget();
    }
  }, [focusTarget, isPeople, clearFocusTarget]);

  useEffect(() => {
    if (focusNameTick === 0) return;
    const input = nameRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [focusNameTick, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    return registerBackHandler(() => {
      setSelectedId(null);
      return true;
    });
  }, [selectedId]);

  if (!project) return null;

  const items: (Person | Place)[] = isPeople ? project.people : project.places;
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const singular = isPeople ? 'person' : 'place';
  const plural = isPeople ? 'people' : 'places';
  const palette = isPeople
    ? { add: addPerson, link: linkPerson, remove: deletePerson }
    : { add: addPlace, link: linkPlace, remove: deletePlace };

  const roleOf = (item: Person | Place): string =>
    isPeople ? (item as Person).role : (item as Place).kind;

  const patchItem = (
    itemId: string,
    patch: { name?: string; role?: string; description?: string },
  ) => {
    mutate((draft) => {
      if (isPeople) {
        updatePerson(draft, itemId, {
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.role !== undefined ? { role: patch.role } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
        });
      } else {
        updatePlace(draft, itemId, {
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.role !== undefined ? { kind: patch.role } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
        });
      }
    }, `story:${isPeople ? 'person' : 'place'}:${itemId}:${Object.keys(patch).join(',')}`);
  };

  const switchTab = (tab: 'people' | 'places') => {
    if (tab === storyTab) return;
    setStoryTab(tab);
    setSelectedId(null);
    clearFocusTarget();
  };

  const addItem = () => {
    let createdId: string | null = null;
    mutate((draft) => {
      const added = isPeople ? addPerson(draft) : addPlace(draft);
      createdId = added.id;
    });
    if (createdId) {
      setSelectedId(createdId);
      setFocusNameTick((tick) => tick + 1);
    }
  };

  const toggleLink = (itemId: string, sectionId: string, linked: boolean) => {
    mutate((draft) => {
      palette.link(draft, itemId, sectionId, !linked);
    });
  };

  const removeSelected = () => {
    if (!selected) return;
    const { id, name } = selected;
    setConfirmDelete(false);
    setSelectedId(null);
    mutate((draft) => {
      palette.remove(draft, id);
    });
    appStore.getState().pushToast(`Deleted “${name.trim() || `Unnamed ${singular}`}”.`, 'info', {
      label: 'Undo',
      run: () => appStore.getState().undo(),
    });
  };

  return (
    <div className="view-shell story-view">
      <header className="view-head">
        <div>
          <p className="eyebrow">Story</p>
          <h1>People &amp; places</h1>
          <p className="view-sub">
            Keep who and where close at hand, with notes and the sections they appear in. Everything stays
            with this story.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={addItem}>
          <Plus size={16} aria-hidden="true" />
          Add {singular}
        </button>
      </header>

      <div className="tabs" role="tablist" aria-label="Story entries">
        <button
          type="button"
          role="tab"
          aria-selected={isPeople}
          className={`tab${isPeople ? ' is-active' : ''}`}
          onClick={() => switchTab('people')}
        >
          <Users size={16} aria-hidden="true" />
          People
          <span className="tab-count">{project.people.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isPeople}
          className={`tab${!isPeople ? ' is-active' : ''}`}
          onClick={() => switchTab('places')}
        >
          <MapPin size={16} aria-hidden="true" />
          Places
          <span className="tab-count">{project.places.length}</span>
        </button>
      </div>

      <div className={`story-layout${selected ? ' has-selection' : ''}`}>
        <aside className="master-pane" aria-label={isPeople ? 'People' : 'Places'}>
          {items.length === 0 ? (
            <div className="empty-panel empty-panel--compact">
              {isPeople ? <Users size={24} aria-hidden="true" /> : <MapPin size={24} aria-hidden="true" />}
              <p className="empty-title">No {plural} yet</p>
              <p className="muted-text">
                {isPeople
                  ? 'Add the first character so you can link them to scenes.'
                  : 'Add the first location so you can link it to scenes.'}
              </p>
              <button type="button" className="btn btn--soft btn--sm" onClick={addItem}>
                <Plus size={14} aria-hidden="true" />
                Add {singular}
              </button>
            </div>
          ) : (
            <ul className="entry-list">
              {items.map((item) => {
                const active = item.id === selected?.id;
                const role = roleOf(item).trim();
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`entry-item${active ? ' is-active' : ''}`}
                      onClick={() => setSelectedId(item.id)}
                      aria-current={active ? 'true' : undefined}
                    >
                      <span className="avatar" aria-hidden="true">
                        {isPeople ? (
                          initials(item.name)
                        ) : (
                          <MapPin size={16} />
                        )}
                      </span>
                      <span className="entry-copy">
                        <span className="entry-name">
                          {item.name.trim() || (isPeople ? 'Unnamed character' : 'Unnamed place')}
                        </span>
                        <span className="entry-sub">
                          {role || (isPeople ? 'No role yet' : 'No type yet')} · {item.sectionIds.length}{' '}
                          {item.sectionIds.length === 1 ? 'appearance' : 'appearances'}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <section className="detail-pane" aria-label={`${singular} details`}>
          {selected ? (
            <div className="detail-card">
              <div className="detail-top">
                <button
                  type="button"
                  className="detail-back"
                  onClick={() => setSelectedId(null)}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  All {plural}
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger detail-delete"
                  onClick={() => setConfirmDelete(true)}
                  aria-label={`Delete ${selected.name.trim() || singular}`}
                  title={`Delete ${singular}`}
                >
                  <Trash2 size={17} />
                </button>
              </div>

              <div className="detail-identity">
                <span className="avatar avatar--lg" aria-hidden="true">
                  {isPeople ? initials(selected.name) : <MapPin size={22} />}
                </span>
                <div>
                  <p className="eyebrow">{isPeople ? 'Character' : 'Place'}</p>
                  <h2>{selected.name.trim() || (isPeople ? 'Unnamed character' : 'Unnamed place')}</h2>
                </div>
              </div>

              <div className="form-row">
                <label className="field field--grow">
                  <span className="field-label">Name</span>
                  <input
                    ref={nameRef}
                    className="input"
                    value={selected.name}
                    onChange={(event) => patchItem(selected.id, { name: event.target.value })}
                    placeholder={isPeople ? 'Character name' : 'Place name'}
                    autoComplete="off"
                    maxLength={120}
                  />
                </label>
                <label className="field field--grow">
                  <span className="field-label">{isPeople ? 'Role' : 'Type of place'}</span>
                  <input
                    className="input"
                    value={roleOf(selected)}
                    onChange={(event) => patchItem(selected.id, { role: event.target.value })}
                    placeholder={isPeople ? 'Protagonist, rival, mentor…' : 'City, station, forest…'}
                    autoComplete="off"
                    maxLength={120}
                  />
                </label>
              </div>

              <label className="field">
                <span className="field-label">Notes</span>
                <AutoTextarea
                  className="detail-description"
                  value={selected.description}
                  onChange={(event) => patchItem(selected.id, { description: event.target.value })}
                  placeholder={
                    isPeople
                      ? 'What do they want? What are they hiding? How do they speak?'
                      : 'What does it look like, sound like, and mean to the story?'
                  }
                  resizeKey={editorSize}
                />
              </label>

              <fieldset className="field field--fieldset">
                <legend className="field-label">Appears in</legend>
                {project.sections.length === 0 ? (
                  <p className="muted-text">No sections yet — add some in Write or Outline.</p>
                ) : (
                  <div className="check-grid">
                    {project.sections.map((section, index) => {
                      const linked = selected.sectionIds.includes(section.id);
                      return (
                        <label key={section.id} className={`check-item${linked ? ' is-checked' : ''}`}>
                          <input
                            type="checkbox"
                            checked={linked}
                            onChange={() => toggleLink(selected.id, section.id, linked)}
                          />
                          <span className="check-index" aria-hidden="true">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="check-label">{section.title.trim() || 'Untitled'}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </fieldset>
            </div>
          ) : (
            <div className="detail-empty">
              <span className="detail-empty-icon" aria-hidden="true">
                {isPeople ? <UserRound size={26} /> : <MapPin size={26} />}
              </span>
              <p className="empty-title">Select a {singular}</p>
              <p className="muted-text">
                Choose a {singular} from the list to edit notes and link the sections where they appear.
              </p>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete && selected !== null}
        title={`Delete this ${singular}?`}
        message={
          <>
            <strong>{selected?.name.trim() || `Unnamed ${singular}`}</strong> will be removed from this
            story and unlinked from its sections. You can undo this straight away from the toast.
          </>
        }
        confirmLabel={`Delete ${singular}`}
        onConfirm={removeSelected}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
