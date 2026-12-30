import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHORTCUTS,
  bindingFromEvent,
  formatShortcutLabel,
  formatShortcutParts,
  hasModifier,
  isCharacterBinding,
  isValidBinding,
  matchesBinding,
  parseShortcutOverrides,
  resetShortcutOverride,
  resolveShortcuts,
  setShortcutOverride,
  validateShortcutBinding,
  type ShortcutEventLike,
  type ShortcutId,
} from '../src/core/shortcuts.ts';

function key(
  keyName: string,
  init: Omit<ShortcutEventLike, 'key'> = {},
): ShortcutEventLike {
  return { key: keyName, ...init };
}

test('shortcut defaults are complete, unique, and include writing, editing, and studio commands', () => {
  const ids = new Set(SHORTCUTS.map((shortcut) => shortcut.id));
  assert.equal(ids.size, SHORTCUTS.length);
  const defaults = SHORTCUTS.map((shortcut) => shortcut.defaultBinding);
  assert.equal(new Set(defaults).size, defaults.length, 'default bindings must not collide');

  const byId = Object.fromEntries(SHORTCUTS.map((shortcut) => [shortcut.id, shortcut]));
  assert.equal(byId['new-block'].defaultBinding, 'Enter');
  assert.equal(byId['line-break'].defaultBinding, 'Shift+Enter');
  assert.equal(byId['merge-block'].defaultBinding, 'Backspace');
  assert.equal(byId['next-block-style'].defaultBinding, 'Tab');
  assert.equal(byId['prev-block-style'].defaultBinding, 'Shift+Tab');
  assert.equal(byId['style-paragraph'].defaultBinding, 'Mod+Digit1');
  assert.equal(byId['style-quote'].defaultBinding, 'Mod+Digit9');
  assert.equal(byId['move-block-up'].defaultBinding, 'ArrowUp');
  assert.equal(byId['move-block-down'].defaultBinding, 'ArrowDown');
  assert.equal(byId.undo.defaultBinding, 'Mod+KeyZ');
  assert.equal(byId.redo.defaultBinding, 'Mod+Shift+KeyZ');
  assert.equal(byId.save.defaultBinding, 'Mod+KeyS');
  assert.equal(byId.palette.defaultBinding, 'Mod+KeyK');
  assert.equal(byId.export.defaultBinding, 'Mod+KeyE');
  assert.equal(byId.focus.defaultBinding, 'Mod+Shift+KeyF');
  assert.equal(byId['view-write'].defaultBinding, 'Alt+Digit1');
  assert.equal(byId['view-notes'].defaultBinding, 'Alt+Digit5');
  assert.equal(byId.shortcuts.defaultBinding, '?');
  assert.equal(byId.cancel.defaultBinding, 'Escape');
  assert.equal(byId['spell-suggest'].defaultBinding, 'Mod+Shift+Period');

  for (const shortcut of SHORTCUTS) {
    assert.ok(isValidBinding(shortcut.defaultBinding), `${shortcut.id} default should be valid`);
  }
});

test('keyboard events normalize into canonical, layout-independent shortcut bindings', () => {
  assert.equal(bindingFromEvent(key('k', { ctrlKey: true, code: 'KeyK' })), 'Mod+KeyK');
  assert.equal(bindingFromEvent(key('k', { metaKey: true, code: 'KeyK' })), 'Mod+KeyK');
  assert.equal(bindingFromEvent(key('k', { ctrlKey: true })), 'Mod+KeyK');
  assert.equal(
    bindingFromEvent(key('>', { ctrlKey: true, shiftKey: true, code: 'Period' })),
    'Mod+Shift+Period',
  );
  assert.equal(bindingFromEvent(key('3', { altKey: true, code: 'Digit3' })), 'Alt+Digit3');
  assert.equal(bindingFromEvent(key('?', { shiftKey: true })), '?');
  assert.equal(bindingFromEvent(key('Enter', { shiftKey: true })), 'Shift+Enter');
  assert.equal(bindingFromEvent(key('Enter')), 'Enter');
  assert.equal(bindingFromEvent(key('ArrowUp')), 'ArrowUp');
  assert.equal(bindingFromEvent(key(' ', { ctrlKey: true, code: 'Space' })), 'Mod+Space');
  assert.equal(bindingFromEvent(key('Shift', { shiftKey: true })), null);
  assert.equal(bindingFromEvent(key('Control', { ctrlKey: true })), null);
});

test('binding matching requires the exact modifier set', () => {
  assert.equal(matchesBinding('Mod+KeyK', key('k', { ctrlKey: true, code: 'KeyK' })), true);
  assert.equal(matchesBinding('Mod+KeyK', key('k', { metaKey: true, code: 'KeyK' })), true);
  assert.equal(matchesBinding('Mod+KeyK', key('k', { ctrlKey: true, shiftKey: true })), false);
  assert.equal(matchesBinding('Mod+KeyK', key('k', { ctrlKey: true, altKey: true })), false);
  assert.equal(matchesBinding('Mod+KeyK', key('k')), false);
  assert.equal(
    matchesBinding('Mod+Shift+Period', key('>', { ctrlKey: true, shiftKey: true, code: 'Period' })),
    true,
  );
  assert.equal(
    matchesBinding('Mod+Shift+Period', key('.', { ctrlKey: true, code: 'Period' })),
    false,
  );
  assert.equal(matchesBinding('?', key('?', { shiftKey: true })), true);
  assert.equal(matchesBinding('?', key('?', { ctrlKey: true })), false);
  assert.equal(matchesBinding('Shift+Enter', key('Enter', { shiftKey: true })), true);
  assert.equal(matchesBinding('Enter', key('Enter', { shiftKey: true })), false);
  assert.equal(matchesBinding('ArrowUp', key('ArrowUp')), true);
  assert.equal(matchesBinding('Alt+ArrowUp', key('ArrowUp', { altKey: true })), true);
});

test('formatting produces readable keycaps for the shortcut sheet and hints', () => {
  assert.deepEqual(formatShortcutParts('Mod+KeyK'), ['Ctrl/⌘', 'K']);
  assert.deepEqual(formatShortcutParts('Mod+Shift+Period'), ['Ctrl/⌘', 'Shift', '.']);
  assert.deepEqual(formatShortcutParts('Alt+Digit3'), ['Alt', '3']);
  assert.deepEqual(formatShortcutParts('?'), ['?']);
  assert.deepEqual(formatShortcutParts('Space'), ['Space']);
  assert.deepEqual(formatShortcutParts('Escape'), ['Esc']);
  assert.deepEqual(formatShortcutParts('ArrowUp'), ['↑']);
  assert.deepEqual(formatShortcutParts('Shift+Enter'), ['Shift', 'Enter']);
  assert.equal(formatShortcutLabel('Mod+Shift+KeyF'), 'Ctrl/⌘ + Shift + F');
  assert.equal(formatShortcutLabel('Enter'), 'Enter');
});

test('binding helpers identify typing characters and modifier combos', () => {
  assert.equal(isCharacterBinding('?'), true);
  assert.equal(isCharacterBinding('q'), true);
  assert.equal(isCharacterBinding('Space'), true);
  assert.equal(isCharacterBinding('Enter'), false);
  assert.equal(isCharacterBinding('Tab'), false);
  assert.equal(isCharacterBinding('Escape'), false);
  assert.equal(isCharacterBinding('Mod+KeyK'), false);
  assert.equal(isCharacterBinding('Alt+Digit1'), false);
  assert.equal(hasModifier('Mod+KeyK'), true);
  assert.equal(hasModifier('Alt+ArrowUp'), true);
  assert.equal(hasModifier('Shift+Enter'), true);
  assert.equal(hasModifier('Enter'), false);
  assert.equal(hasModifier('?'), false);
  assert.equal(isValidBinding('Mod+Shift+Period'), true);
  assert.equal(isValidBinding('Mod+'), false);
  assert.equal(isValidBinding('Banana+KeyK'), false);
  assert.equal(isValidBinding('Shift+A'), false);
  assert.equal(isValidBinding('KeyK+KeyK'), false);
});

test('validation rejects conflicts and plain typing keys for editor commands', () => {
  const ok = validateShortcutBinding('undo', 'Mod+KeyU', {});
  assert.equal(ok.ok, true);

  const conflict = validateShortcutBinding('redo', 'Mod+KeyZ', {});
  assert.equal(conflict.ok, false);
  if (!conflict.ok) {
    assert.equal(conflict.reason, 'conflict');
    assert.match(conflict.message, /Undo/);
  }

  const mismatch = validateShortcutBinding('redo', 'Mod+KeyZ', { undo: 'Mod+KeyU' });
  assert.equal(mismatch.ok, true, 'freeing the old binding allows reassigning it');

  const typing = validateShortcutBinding('next-block-style', 'q', {});
  assert.equal(typing.ok, false);
  if (!typing.ok) {
    assert.equal(typing.reason, 'typing');
    assert.match(typing.message, /Alt|Ctrl|control key/);
  }

  assert.equal(validateShortcutBinding('new-block', 'Enter', {}).ok, true);
  assert.equal(validateShortcutBinding('next-block-style', 'F2', {}).ok, true);
  assert.equal(validateShortcutBinding('cancel', 'q', {}).ok, true);
  assert.equal(validateShortcutBinding('spell-suggest', 'Mod+Shift+Period', {}).ok, true);

  const invalid = validateShortcutBinding('undo', 'Mod+', {});
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.reason, 'invalid');
});

test('overrides keep defaults implicit and resolve into a full map', () => {
  const undo: ShortcutId = 'undo';
  const one = setShortcutOverride({}, undo, 'Mod+KeyU');
  assert.deepEqual(one, { undo: 'Mod+KeyU' });
  assert.equal(resolveShortcuts(one).undo, 'Mod+KeyU');
  assert.equal(resolveShortcuts(one).redo, 'Mod+Shift+KeyZ');

  const backToDefault = setShortcutOverride(one, undo, 'Mod+KeyZ');
  assert.deepEqual(backToDefault, {});

  const two = setShortcutOverride(one, 'redo', 'Mod+Shift+KeyR');
  assert.deepEqual(two, { undo: 'Mod+KeyU', redo: 'Mod+Shift+KeyR' });
  assert.deepEqual(resetShortcutOverride(two, undo), { redo: 'Mod+Shift+KeyR' });
});

test('parsing stored overrides tolerates bad data and drops invalid or conflicting bindings', () => {
  assert.deepEqual(parseShortcutOverrides(null), {});
  assert.deepEqual(parseShortcutOverrides('not json'), {});
  assert.deepEqual(parseShortcutOverrides('[]'), {});
  assert.deepEqual(
    parseShortcutOverrides(
      JSON.stringify({
        undo: 'Mod+KeyU',
        redo: 'Mod+KeyK',
        save: 'Mod+',
        unknown: 'Mod+KeyX',
        cancel: 42,
        focus: 'Mod+Shift+KeyF',
      }),
    ),
    { undo: 'Mod+KeyU' },
  );
  assert.deepEqual(
    parseShortcutOverrides(JSON.stringify({ undo: 'Mod+KeyU', redo: 'Mod+KeyU' })),
    { undo: 'Mod+KeyU' },
    'later duplicate overrides are ignored',
  );
});
