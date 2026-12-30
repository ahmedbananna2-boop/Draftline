import { useState, type CSSProperties, type FormEvent } from 'react';
import { Target } from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import { updateProject } from '../core/project.ts';
import { projectWordCount } from '../core/words.ts';
import { formatCount, percent } from './format.tsx';
import { Modal } from './Modal.tsx';

const PRESETS = [1000, 5000, 10000, 25000, 50000, 80000, 100000];

export function GoalModal() {
  const project = useCurrentProject();
  const closeModal = useApp((state) => state.closeModal);
  const [goal, setGoal] = useState(String(project?.goalWords ?? 50000));
  if (!project) return null;

  const words = projectWordCount(project);
  const parsedGoal = Math.max(0, Math.round(Number(goal) || 0));
  const progress = percent(words, parsedGoal);
  const remaining = Math.max(0, parsedGoal - words);
  const reached = parsedGoal > 0 && words >= parsedGoal;

  const save = (event?: FormEvent) => {
    event?.preventDefault();
    appStore.getState().mutate((draft) => {
      updateProject(draft, { goalWords: parsedGoal });
    });
    appStore
      .getState()
      .pushToast(
        parsedGoal > 0 ? `Word goal set to ${formatCount(parsedGoal)}.` : 'Word goal cleared.',
        'success',
      );
    closeModal();
  };

  const pick = (value: number) => {
    setGoal(String(value));
  };

  return (
    <Modal
      title="Word goal"
      eyebrow="Progress"
      onClose={closeModal}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={closeModal}>
            Cancel
          </button>
          <button type="submit" form="goal-form" className="btn btn--primary">
            Save goal
          </button>
        </>
      }
    >
      <form id="goal-form" className="goal-form" onSubmit={save}>
        <div className="goal-hero">
          <div className="goal-ring" style={{ '--progress': `${progress * 3.6}deg` } as CSSProperties}>
            <div className="goal-ring-inner">
              <strong>{reached ? '✓' : `${progress}%`}</strong>
              <span>{formatCount(words)} words</span>
            </div>
          </div>
          <div className="goal-hero-copy">
            <p className="goal-status">
              {parsedGoal === 0
                ? 'No goal set — write at your own pace.'
                : reached
                  ? 'Goal reached. Keep going as far as the story wants.'
                  : `${formatCount(remaining)} words to go.`}
            </p>
            <p className="muted-text">
              {formatCount(words)} written of {parsedGoal > 0 ? formatCount(parsedGoal) : 'no'} goal
            </p>
          </div>
        </div>

        <label className="field">
          <span className="field-label">Target word count</span>
          <div className="goal-input-row">
            <Target size={17} aria-hidden="true" />
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              step={500}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              data-autofocus
              aria-label="Target word count"
            />
          </div>
        </label>

        <div className="chip-row" aria-label="Goal presets">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`chip${parsedGoal === preset ? ' is-active' : ''}`}
              aria-pressed={parsedGoal === preset}
              onClick={() => pick(preset)}
            >
              {formatCount(preset)}
            </button>
          ))}
          <button
            type="button"
            className={`chip${parsedGoal === 0 ? ' is-active' : ''}`}
            aria-pressed={parsedGoal === 0}
            onClick={() => pick(0)}
          >
            No goal
          </button>
        </div>

        <div className="progress-track" role="presentation">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <p className="field-hint">
          Word counts update as you write and include every section of this story.
        </p>
      </form>
    </Modal>
  );
}
