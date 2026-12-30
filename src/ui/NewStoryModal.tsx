import { useState, type FormEvent } from 'react';
import { PenLine } from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { useApp } from '../app/useApp.ts';
import { FORMAT_IDS, FORMAT_META } from '../core/formats.ts';
import type { FormatId } from '../core/types.ts';
import { FormatGlyph } from './format.tsx';
import { Modal } from './Modal.tsx';

export function NewStoryModal() {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [format, setFormat] = useState<FormatId>('novel');
  const [goal, setGoal] = useState('50000');
  const [busy, setBusy] = useState(false);
  const closeModal = useApp((state) => state.closeModal);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const goalNumber = Number(goal);
      await appStore.getState().createStory({
        title: title.trim() || 'Untitled Story',
        author: author.trim(),
        format,
        goalWords: Number.isFinite(goalNumber) && goalNumber >= 0 ? Math.round(goalNumber) : 50000,
      });
    } catch (error) {
      appStore
        .getState()
        .pushToast(error instanceof Error ? error.message : 'Could not create the story.', 'error');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Start a new story"
      eyebrow="New story"
      onClose={closeModal}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={closeModal}>
            Cancel
          </button>
          <button type="submit" form="new-story-form" className="btn btn--primary" disabled={busy}>
            <PenLine size={16} aria-hidden="true" />
            {busy ? 'Creating…' : 'Create story'}
          </button>
        </>
      }
    >
      <form id="new-story-form" className="form-stack" onSubmit={submit}>
        <div className="form-row">
          <label className="field field--grow">
            <span className="field-label">Title</span>
            <input
              className="input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Untitled Story"
              autoComplete="off"
              maxLength={140}
              data-autofocus
            />
          </label>
          <label className="field">
            <span className="field-label">
              Author <span className="field-optional">optional</span>
            </span>
            <input
              className="input"
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
              placeholder="Your name"
              autoComplete="off"
              maxLength={100}
            />
          </label>
        </div>

        <fieldset className="field field--fieldset">
          <legend className="field-label">What are you writing?</legend>
          <div className="format-grid" role="group" aria-label="Story format">
            {FORMAT_IDS.map((id) => {
              const meta = FORMAT_META[id];
              const active = format === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`format-option${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setFormat(id)}
                >
                  <span className="format-option-icon">
                    <FormatGlyph format={id} size={20} />
                  </span>
                  <span className="format-option-copy">
                    <span className="format-option-name">{meta.name}</span>
                    <span className="format-option-sub">{meta.tagline}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="field-hint">{FORMAT_META[format].description} You can mix any block style later.</p>
        </fieldset>

        <div className="form-row form-row--narrow">
          <label className="field">
            <span className="field-label">Word goal</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              step={1000}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
          </label>
          <div className="field field--note">
            <span className="field-label">Where it lives</span>
            <p className="local-note">
              Only on this device. No account, no cloud, no telemetry — Draftline works entirely offline.
            </p>
          </div>
        </div>
      </form>
    </Modal>
  );
}
