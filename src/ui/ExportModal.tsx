import { useState } from 'react';
import {
  AlignLeft,
  Archive,
  Braces,
  Download,
  FileText,
  FileType,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { deliverFile, deliverProjectBackup } from '../app/files.ts';
import { useApp, useCurrentProject } from '../app/useApp.ts';
import { buildExport, exportFileName, type ExportKind } from '../core/export.ts';
import { projectWordCount } from '../core/words.ts';
import { formatCount } from './format.tsx';
import { Modal } from './Modal.tsx';

const OPTIONS: {
  kind: ExportKind;
  label: string;
  description: string;
  icon: typeof FileText;
}[] = [
  {
    kind: 'pdf',
    label: 'PDF',
    description: 'Print-ready pages, laid out for prose or script.',
    icon: FileText,
  },
  {
    kind: 'docx',
    label: 'Word',
    description: 'Editable in Word, LibreOffice, and Google Docs.',
    icon: FileType,
  },
  {
    kind: 'markdown',
    label: 'Markdown',
    description: 'Headings, quotes, and emphasis kept intact.',
    icon: Braces,
  },
  {
    kind: 'text',
    label: 'Plain text',
    description: 'Clean, portable text that opens anywhere.',
    icon: AlignLeft,
  },
];

export function ExportModal() {
  const project = useCurrentProject();
  const closeModal = useApp((state) => state.closeModal);
  const [kind, setKind] = useState<ExportKind>('pdf');
  const [busy, setBusy] = useState<ExportKind | 'backup' | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!project) return null;

  const words = projectWordCount(project);

  const exportStory = async () => {
    if (busy) return;
    setBusy(kind);
    setError(null);
    try {
      const { blob, filename, mime } = await buildExport(project, kind);
      const result = await deliverFile(blob, filename, mime);
      if (result === 'canceled') return;
      appStore.getState().pushToast(`Exported ${filename}`, 'success');
      closeModal();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'The export could not be created.';
      setError(message);
      appStore.getState().pushToast('Export failed. Try a different format.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const saveBackup = async () => {
    if (busy) return;
    setBusy('backup');
    setError(null);
    try {
      const result = await deliverProjectBackup(project);
      if (result === 'canceled') return;
      appStore
        .getState()
        .pushToast(`Backup saved: ${exportFileName(project, 'draftline')}`, 'success');
      closeModal();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'The backup could not be saved.';
      setError(message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      title="Export your story"
      eyebrow="Export"
      onClose={closeModal}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={closeModal}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void exportStory()}
            disabled={busy !== null}
          >
            {busy === kind ? (
              <LoaderCircle size={16} className="spin" aria-hidden="true" />
            ) : (
              <Download size={16} aria-hidden="true" />
            )}
            {busy === kind ? 'Preparing…' : `Export ${OPTIONS.find((o) => o.kind === kind)?.label}`}
          </button>
        </>
      }
    >
      <div className="export-summary">
        <div>
          <p className="eyebrow">Exporting</p>
          <h3 className="export-title">{project.title.trim() || 'Untitled Story'}</h3>
          <p className="muted-text">
            by {project.author.trim() || 'Unknown author'} · {formatCount(words)} words ·{' '}
            {project.sections.length} {project.sections.length === 1 ? 'section' : 'sections'}
          </p>
        </div>
      </div>

      <div className="export-grid" role="radiogroup" aria-label="Export format">
        {OPTIONS.map((option) => {
          const Icon = option.icon;
          const active = kind === option.kind;
          return (
            <button
              key={option.kind}
              type="button"
              role="radio"
              aria-checked={active}
              className={`export-option${active ? ' is-active' : ''}`}
              onClick={() => setKind(option.kind)}
              disabled={busy !== null}
            >
              <span className="export-option-icon">
                <Icon size={20} aria-hidden="true" />
              </span>
              <span className="export-option-copy">
                <span className="export-option-name">{option.label}</span>
                <span className="export-option-sub">{option.description}</span>
              </span>
              <span className="export-option-ext">.{option.kind === 'markdown' ? 'md' : option.kind === 'text' ? 'txt' : option.kind === 'docx' ? 'docx' : 'pdf'}</span>
            </button>
          );
        })}
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="export-backup">
        <div className="export-backup-copy">
          <span className="export-backup-title">
            <Archive size={16} aria-hidden="true" /> Full backup
          </span>
          <span className="muted-text">
            A .draftline file with every section, person, place, note, and snapshot. Restore it on any
            device running Draftline.
          </span>
        </div>
        <button
          type="button"
          className="btn btn--soft"
          onClick={() => void saveBackup()}
          disabled={busy !== null}
        >
          {busy === 'backup' ? (
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
          ) : (
            <Download size={16} aria-hidden="true" />
          )}
          Save backup
        </button>
      </div>

      <p className="modal-footnote">
        <ShieldCheck size={15} aria-hidden="true" /> Files are built and saved on this device. Nothing is
        uploaded.
      </p>
    </Modal>
  );
}
