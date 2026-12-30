import { useEffect, useRef, useState } from 'react';
import { Check, Database, HardDrive, Keyboard, RotateCcw, Upload, WifiOff } from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import { importBackupWithPicker } from '../app/files.ts';
import { useApp } from '../app/useApp.ts';
import {
  SHORTCUTS,
  SHORTCUT_CATEGORIES,
  bindingFromEvent,
  formatShortcutParts,
  resolveShortcuts,
  setShortcutOverride,
  validateShortcutBinding,
  type ShortcutId,
} from '../core/shortcuts.ts';
import type { EditorSize, ThemeId } from '../core/types.ts';
import { Modal } from './Modal.tsx';

const THEMES: {
  id: ThemeId;
  name: string;
  description: string;
  swatches: [string, string, string];
}[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    description: 'Deep ink, cool glass, signal-lime accent',
    swatches: ['#080b11', '#131b27', '#b8f24a'],
  },
  {
    id: 'dusk',
    name: 'Dusk',
    description: 'Plum shadows with a warm amber glow',
    swatches: ['#131019', '#231d33', '#ffb86b'],
  },
  {
    id: 'paper',
    name: 'Paper',
    description: 'Warm archival paper and forest ink',
    swatches: ['#f3eee2', '#fffdf7', '#1e6e59'],
  },
];

const SIZES: { id: EditorSize; label: string; hint: string }[] = [
  { id: 'comfortable', label: 'Comfortable', hint: 'Balanced for long sessions' },
  { id: 'large', label: 'Large', hint: 'Easier on the eyes' },
];

interface RecordingState {
  id: ShortcutId;
  error: string | null;
}

export function SettingsModal() {
  const settings = useApp((state) => state.settings);
  const closeModal = useApp((state) => state.closeModal);
  const openModal = useApp((state) => state.openModal);
  const setSettings = useApp((state) => state.setSettings);
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const recordingRef = useRef<RecordingState | null>(null);
  recordingRef.current = recording;

  const shortcuts = resolveShortcuts(settings.shortcuts);
  const customizedCount = Object.keys(settings.shortcuts).length;

  useEffect(() => {
    const recordingId = recording?.id;
    if (!recordingId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      const binding = bindingFromEvent(event);
      if (!binding) return;
      const current = recordingRef.current;
      if (!current) return;
      const overrides = appStore.getState().settings.shortcuts;
      const validation = validateShortcutBinding(current.id, binding, overrides);
      if (!validation.ok) {
        setRecording({ id: current.id, error: validation.message });
        return;
      }
      setSettings({ shortcuts: setShortcutOverride(overrides, current.id, binding) });
      setRecording(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recording?.id, setSettings]);

  const handleImport = () => {
    closeModal();
    void importBackupWithPicker();
  };

  return (
    <Modal
      title="Settings"
      eyebrow="Draftline"
      onClose={closeModal}
      size="md"
      footer={
        <button type="button" className="btn btn--soft" onClick={closeModal}>
          Done
        </button>
      }
    >
      <section className="settings-section" aria-labelledby="settings-theme">
        <div className="settings-head">
          <h3 id="settings-theme">Theme</h3>
          <p className="muted-text">Changes the whole studio immediately.</p>
        </div>
        <div className="theme-grid" role="radiogroup" aria-label="Theme">
          {THEMES.map((theme) => {
            const active = settings.theme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`theme-card${active ? ' is-active' : ''}`}
                onClick={() => setSettings({ theme: theme.id })}
              >
                <span className="theme-swatch" aria-hidden="true">
                  {theme.swatches.map((color) => (
                    <span key={color} style={{ background: color }} />
                  ))}
                </span>
                <span className="theme-card-copy">
                  <span className="theme-card-name">
                    {theme.name}
                    {active ? <Check size={15} aria-hidden="true" /> : null}
                  </span>
                  <span className="theme-card-sub">{theme.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-size">
        <div className="settings-head">
          <h3 id="settings-size">Editor text size</h3>
          <p className="muted-text">Applies to writing and reading surfaces.</p>
        </div>
        <div className="segmented" role="radiogroup" aria-label="Editor text size">
          {SIZES.map((size) => (
            <button
              key={size.id}
              type="button"
              role="radio"
              aria-checked={settings.editorSize === size.id}
              className={`segmented-item${settings.editorSize === size.id ? ' is-active' : ''}`}
              onClick={() => setSettings({ editorSize: size.id })}
            >
              <span className="segmented-label">{size.label}</span>
              <span className="segmented-sub">{size.hint}</span>
            </button>
          ))}
        </div>
        <div className="size-preview" data-preview-size={settings.editorSize}>
          <p className="size-preview-text">
            The last train to Bellwether left before dawn, carrying three passengers and a storm that had
            not been forecast.
          </p>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-writing">
        <div className="settings-head">
          <h3 id="settings-writing">Writing</h3>
          <p className="muted-text">Helpers that run entirely on this device.</p>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <span className="setting-title">English spell check</span>
            <span className="setting-sub">
              Underline misspelled words as you write. Tap an underlined word for suggestions.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.spellcheck}
            aria-label="English spell check"
            className={`switch${settings.spellcheck ? ' is-on' : ''}`}
            onClick={() => setSettings({ spellcheck: !settings.spellcheck })}
          >
            <span className="switch-thumb" aria-hidden="true" />
          </button>
        </div>
        {settings.customWords.length > 0 ? (
          <p className="setting-note">
            {settings.customWords.length} custom {settings.customWords.length === 1 ? 'word' : 'words'} on
            this device: {settings.customWords.join(', ')}
          </p>
        ) : null}
      </section>

      <section className="settings-section" aria-labelledby="settings-shortcuts">
        <div className="settings-head settings-head--split">
          <div>
            <h3 id="settings-shortcuts">Keyboard shortcuts</h3>
            <p className="muted-text">
              Change any app, writing, or suggestion shortcut. Select Change, then press the new keys.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => openModal('shortcuts')}
          >
            <Keyboard size={15} aria-hidden="true" />
            View all
          </button>
        </div>

        <div className="shortcut-editor">
          {SHORTCUT_CATEGORIES.map((category) => (
            <div key={category} className="shortcut-editor-group">
              <h4>{category}</h4>
              <ul>
                {SHORTCUTS.filter((shortcut) => shortcut.category === category).map((shortcut) => {
                  const binding = shortcuts[shortcut.id];
                  const customized = settings.shortcuts[shortcut.id] !== undefined;
                  const isRecording = recording?.id === shortcut.id;
                  return (
                    <li
                      key={shortcut.id}
                      className={`shortcut-editor-row${isRecording ? ' is-recording' : ''}`}
                      data-shortcut={shortcut.id}
                    >
                      <div className="shortcut-editor-copy">
                        <span className="shortcut-editor-label">{shortcut.label}</span>
                        {isRecording && recording.error ? (
                          <span className="shortcut-editor-error" role="alert">
                            {recording.error}
                          </span>
                        ) : null}
                      </div>
                      {isRecording ? (
                        <>
                          <span className="shortcut-editor-keys is-recording" aria-live="polite">
                            Press new keys…
                          </span>
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => setRecording(null)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="shortcut-editor-keys">
                            {formatShortcutParts(binding).map((key, index) => (
                              <kbd key={`${key}-${index}`}>{key}</kbd>
                            ))}
                          </span>
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => setRecording({ id: shortcut.id, error: null })}
                          >
                            Change
                          </button>
                          {customized ? (
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() =>
                                setSettings({
                                  shortcuts: Object.fromEntries(
                                    Object.entries(settings.shortcuts).filter(
                                      ([key]) => key !== shortcut.id,
                                    ),
                                  ),
                                })
                              }
                            >
                              Reset
                            </button>
                          ) : null}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="shortcut-editor-footer">
          <span className="muted-text">
            {customizedCount === 0
              ? 'All shortcuts are at their defaults.'
              : `${customizedCount} ${customizedCount === 1 ? 'shortcut' : 'shortcuts'} customized on this device.`}
          </span>
          <button
            type="button"
            className="btn btn--soft btn--sm"
            disabled={customizedCount === 0}
            onClick={() => {
              setRecording(null);
              setSettings({ shortcuts: {} });
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset all
          </button>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-data">
        <div className="settings-head">
          <h3 id="settings-data">Your data</h3>
        </div>
        <div className="settings-actions">
          <button type="button" className="btn btn--soft" onClick={handleImport}>
            <Upload size={16} aria-hidden="true" />
            Import a .draftline backup
          </button>
        </div>
        <ul className="privacy-list">
          <li>
            <HardDrive size={16} aria-hidden="true" />
            <span>
              <strong>Stored on this device.</strong> Stories live in your browser or app storage
              (IndexedDB). Clearing app data removes them, so export backups.
            </span>
          </li>
          <li>
            <WifiOff size={16} aria-hidden="true" />
            <span>
              <strong>No network, ever.</strong> Draftline has no accounts, no cloud, no AI, and no
              telemetry.
            </span>
          </li>
          <li>
            <Database size={16} aria-hidden="true" />
            <span>
              <strong>Plain, lasting formats.</strong> Export to PDF, DOCX, Markdown, or text at any
              time — your words are never locked in.
            </span>
          </li>
        </ul>
        <p className="settings-version">Draftline 0.1.0 · local-first story studio</p>
      </section>
    </Modal>
  );
}
