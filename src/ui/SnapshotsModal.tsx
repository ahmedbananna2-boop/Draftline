import { useState } from 'react';
import { Camera, History, RotateCcw, Trash2 } from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import { deleteSnapshot, restoreSnapshot, takeSnapshot } from '../core/project.ts';
import { projectWordCount } from '../core/words.ts';
import { formatCount, formatDateTime } from './format.tsx';
import { Modal } from './Modal.tsx';

export function SnapshotsModal() {
  const project = useCurrentProject();
  const closeModal = useApp((state) => state.closeModal);
  const [label, setLabel] = useState('');
  if (!project) return null;

  const snapshots = [...project.snapshots].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const capture = () => {
    const cleanLabel = label.trim();
    appStore.getState().mutate((draft) => {
      takeSnapshot(draft, 'manual', undefined, cleanLabel || undefined);
    });
    setLabel('');
    appStore.getState().pushToast('Snapshot saved inside this story.', 'success');
  };

  const restore = (snapshotId: string, snapshotLabel: string) => {
    appStore.getState().mutate((draft) => {
      restoreSnapshot(draft, snapshotId);
    });
    appStore.getState().pushToast(`Restored “${snapshotLabel}”. Your previous draft was snapshotted first.`, 'success');
  };

  const remove = (snapshotId: string, snapshotLabel: string) => {
    appStore.getState().mutate((draft) => {
      deleteSnapshot(draft, snapshotId);
    });
    appStore.getState().pushToast(`Deleted snapshot “${snapshotLabel}”.`, 'info');
  };

  return (
    <Modal
      title="Snapshots"
      eyebrow="History"
      onClose={closeModal}
      size="md"
      footer={
        <button type="button" className="btn btn--soft" onClick={closeModal}>
          Done
        </button>
      }
    >
      <div className="snapshot-create">
        <label className="field field--grow">
          <span className="field-label">Name this moment</span>
          <input
            className="input"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="e.g. Before the rewrite"
            maxLength={80}
          />
        </label>
        <button type="button" className="btn btn--primary snapshot-save" onClick={capture}>
          <Camera size={16} aria-hidden="true" />
          Take snapshot
        </button>
      </div>

      <p className="muted-text snapshot-hint">
        Snapshots are stored inside this story and stay on this device. The latest 12 are kept; Draftline
        also captures one every ten minutes while you write. Restoring always saves your current draft
        first.
      </p>

      {snapshots.length === 0 ? (
        <div className="empty-panel empty-panel--compact">
          <History size={22} aria-hidden="true" />
          <p className="empty-title">No snapshots yet</p>
          <p className="muted-text">Take one before a big change — you can always come back to it.</p>
        </div>
      ) : (
        <ul className="snapshot-list">
          {snapshots.map((snapshot, index) => (
            <li key={snapshot.id} className="snapshot-item">
              <div className="snapshot-main">
                <div className="snapshot-title-row">
                  <span className="snapshot-label">{snapshot.label}</span>
                  <span className={`badge badge--${snapshot.reason}`}>
                    {snapshot.reason === 'auto' ? 'Auto' : 'Manual'}
                  </span>
                  {index === 0 ? <span className="badge badge--latest">Latest</span> : null}
                </div>
                <span className="snapshot-meta">
                  {formatDateTime(snapshot.createdAt)} · {formatCount(projectWordCount(snapshot.data))} words
                  · {snapshot.data.sections.length} sections
                </span>
              </div>
              <div className="snapshot-actions">
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => restore(snapshot.id, snapshot.label)}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Restore
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger"
                  onClick={() => remove(snapshot.id, snapshot.label)}
                  aria-label={`Delete snapshot ${snapshot.label}`}
                  title="Delete snapshot"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
