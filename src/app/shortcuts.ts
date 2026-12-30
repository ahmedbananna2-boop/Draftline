import {
  isCharacterBinding,
  matchesBinding,
  resolveShortcuts,
  type ShortcutId,
} from '../core/shortcuts.ts';
import { appStore } from './appStore.ts';

function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.tagName !== 'string') return false;
  if (element.isContentEditable) return true;
  return (
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT'
  );
}

export function currentShortcut(id: ShortcutId): string {
  return resolveShortcuts(appStore.getState().settings.shortcuts)[id];
}

/**
 * Checks a keyboard event against the user's current binding. Printable keys
 * never steal typing from an input or text area.
 */
export function matchesShortcut(event: KeyboardEvent, id: ShortcutId): boolean {
  const binding = currentShortcut(id);
  if (!matchesBinding(binding, event)) return false;
  if (isCharacterBinding(binding) && isTypingTarget(event.target)) return false;
  return true;
}
