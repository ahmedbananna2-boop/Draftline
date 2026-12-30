import { useApp } from '../app/useApp.ts';
import {
  SHORTCUTS,
  SHORTCUT_CATEGORIES,
  formatShortcutParts,
  resolveShortcuts,
} from '../core/shortcuts.ts';
import { Modal } from './Modal.tsx';

export function ShortcutsModal() {
  const closeModal = useApp((state) => state.closeModal);
  const overrides = useApp((state) => state.settings.shortcuts);
  const shortcuts = resolveShortcuts(overrides);

  return (
    <Modal
      title="Keyboard shortcuts"
      eyebrow="Reference"
      onClose={closeModal}
      size="md"
      footer={
        <button type="button" className="btn btn--soft" onClick={closeModal}>
          Done
        </button>
      }
    >
      <p className="muted-text shortcut-intro">
        Draftline works with touch, mouse, or a physical keyboard — on Android, Windows, and Linux. On a
        keyboard, <kbd>Ctrl</kbd> and <kbd>⌘</kbd> do the same job. Change any shortcut in Settings.
      </p>
      <div className="shortcut-groups">
        {SHORTCUT_CATEGORIES.map((category) => (
          <section key={category} className="shortcut-group" aria-label={category}>
            <h3>{category}</h3>
            <ul>
              {SHORTCUTS.filter((shortcut) => shortcut.category === category).map((shortcut) => (
                <li key={shortcut.id} className="shortcut-row">
                  <span className="shortcut-keys">
                    {formatShortcutParts(shortcuts[shortcut.id]).map((key, index) => (
                      <kbd key={`${key}-${index}`}>{key}</kbd>
                    ))}
                  </span>
                  <span className="shortcut-label">{shortcut.label}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
