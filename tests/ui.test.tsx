import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import 'fake-indexeddb/auto';
import { act, createElement } from 'react';
import type { Root } from 'react-dom/client';

const dom = new JSDOM('<!doctype html><html lang="en" data-theme="obsidian"><head></head><body><div id="root"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});

const globals: Record<string, unknown> = {
  IS_REACT_ACT_ENVIRONMENT: true,
  window: dom.window,
  document: dom.window.document,
  navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  HTMLSelectElement: dom.window.HTMLSelectElement,
  SVGElement: dom.window.SVGElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  Event: dom.window.Event,
  InputEvent: dom.window.InputEvent,
  KeyboardEvent: dom.window.KeyboardEvent,
  MouseEvent: dom.window.MouseEvent,
  PointerEvent: dom.window.MouseEvent,
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  requestAnimationFrame: (callback: FrameRequestCallback) => dom.window.setTimeout(() => callback(Date.now()), 16),
  cancelAnimationFrame: (handle: number) => dom.window.clearTimeout(handle),
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
};
for (const [key, value] of Object.entries(globals)) {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}
Object.defineProperty(dom.window, 'indexedDB', { value: globalThis.indexedDB, configurable: true });
dom.window.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};
dom.window.HTMLElement.prototype.scrollTo = function scrollTo() {};

const { createRoot } = await import('react-dom/client');
const { appStore } = await import('../src/app/appStore.ts');
const { setSpellChecker } = await import('../src/app/spell.ts');
const { createSpellChecker } = await import('../src/core/spellcheck.ts');
const { default: App } = await import('../src/App.tsx');

setSpellChecker(
  createSpellChecker(
    readFileSync(new URL('../node_modules/dictionary-en/index.aff', import.meta.url), 'utf8'),
    readFileSync(new URL('../node_modules/dictionary-en/index.dic', import.meta.url), 'utf8'),
  ),
);

let root: Root | null = null;

async function flush(ms = 0) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function waitFor(check: () => boolean, label: string, timeout = 4000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeout) {
      const state = appStore.getState();
      throw new Error(
        `Timed out waiting for ${label}. Toasts: ${JSON.stringify(state.toasts)}; lastError: ${state.lastError}; projects: ${state.projects.length}; text: ${document.body.textContent?.slice(0, 200)}`,
      );
    }
    await flush(20);
  }
}

async function click(element: Element | null | undefined) {
  assert.ok(element, 'element to click exists');
  await act(async () => {
    (element as HTMLElement).click();
  });
  await flush(10);
}

function byText<T extends Element = HTMLElement>(selector: string, text: string): T | undefined {
  return [...document.querySelectorAll<T>(selector)].find((node) => node.textContent?.includes(text));
}

function button(text: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) =>
    node.textContent?.includes(text),
  );
}

async function setValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype =
    element.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  assert.ok(setter);
  await act(async () => {
    setter.call(element, value);
    element.dispatchEvent(new dom.window.InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
  });
}

async function pressKey(target: Element, key: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  });
}

async function submitForm(form: HTMLFormElement | null) {
  assert.ok(form, 'form exists');
  await act(async () => {
    form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  });
}

test('renders the library, opens the sample, and walks through every main tool', async () => {
  const container = document.getElementById('root');
  assert.ok(container);
  await act(async () => {
    root = createRoot(container);
    root.render(createElement(App));
  });
  await waitFor(() => appStore.getState().ready, 'store init');
  await waitFor(() => document.body.textContent?.includes('Your shelf is ready') ?? false, 'library');
  assert.ok(document.body.textContent?.includes('Explore the sample'));
  assert.equal(document.querySelectorAll('.floating-icon').length, 5);
  assert.ok(document.querySelector('.library-floating'));

  // Open the sample story from the starter card.
  await click(button('Explore the sample'));
  await waitFor(() => appStore.getState().projectId !== null, 'project opens');
  await waitFor(() => document.querySelectorAll('textarea.block-input').length > 0, 'editor blocks');
  assert.equal(appStore.getState().projects[0].title, 'The Glass Observatory');
  assert.ok(document.querySelector('.structure-item'));
  assert.ok(document.querySelector('.block-gutter'));
  assert.equal(document.querySelectorAll('.bottom-nav-item').length, 5);

  // Edit the first block through React's controlled textarea.
  const firstBlock = appStore.getState().projects[0].sections[0].blocks[0];
  const firstInput = document.querySelector<HTMLTextAreaElement>('textarea.block-input');
  assert.ok(firstInput);
  await setValue(firstInput, `${firstBlock.text} A new line.`);
  assert.ok(appStore.getState().projects[0].sections[0].blocks[0].text.includes('A new line.'));
  assert.equal(appStore.getState().canUndo, true);

  // Undo the edit with the topbar button, then redo it.
  const undoButton = document.querySelector<HTMLButtonElement>('button[aria-label="Undo"]');
  assert.ok(undoButton);
  assert.equal(undoButton.disabled, false);
  await click(undoButton);
  assert.equal(appStore.getState().projects[0].sections[0].blocks[0].text, firstBlock.text);
  const redoButton = document.querySelector<HTMLButtonElement>('button[aria-label="Redo"]');
  assert.ok(redoButton);
  await click(redoButton);
  assert.ok(appStore.getState().projects[0].sections[0].blocks[0].text.includes('A new line.'));

  // Spell check: misspelled words are underlined, tapping opens suggestions, and replacing updates text.
  const spellInput = document.querySelector<HTMLTextAreaElement>('textarea.block-input');
  assert.ok(spellInput);
  assert.equal(spellInput.getAttribute('spellcheck'), 'false');
  await setValue(spellInput, 'The teh fox jumps.');
  await waitFor(() => document.querySelector('.spell-mark') !== null, 'spell mark');
  assert.equal(document.querySelector('.spell-mark')?.textContent, 'teh');
  await act(async () => {
    spellInput.focus();
    spellInput.setSelectionRange(5, 5);
    spellInput.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await waitFor(() => document.querySelector('.spell-popover') !== null, 'spell popover');
  const suggestion = [...document.querySelectorAll<HTMLButtonElement>('.spell-suggestion')].find(
    (node) => node.textContent?.trim() === 'the',
  );
  assert.ok(suggestion);
  await click(suggestion);
  await waitFor(
    () => appStore.getState().projects[0].sections[0].blocks[0].text === 'The the fox jumps.',
    'spell replacement',
  );
  await waitFor(() => document.querySelector('.spell-popover') === null, 'spell popover closes');
  assert.equal(spellInput.value, 'The the fox jumps.');
  assert.equal(spellInput.selectionStart, 7);

  // The spell-check shortcut opens suggestions for the misspelled word at the cursor.
  await setValue(spellInput, 'The teh fox.');
  await waitFor(() => document.querySelector('.spell-mark')?.textContent === 'teh', 'shortcut spell mark');
  await act(async () => {
    spellInput.focus();
    spellInput.setSelectionRange(5, 5);
  });
  await pressKey(spellInput, '>', { ctrlKey: true, shiftKey: true, code: 'Period' });
  await waitFor(() => document.querySelector('.spell-popover') !== null, 'shortcut spell popover');
  assert.equal(document.querySelector('.spell-word')?.textContent, 'teh');
  await pressKey(spellInput, 'Escape');
  await waitFor(() => document.querySelector('.spell-popover') === null, 'shortcut popover closes');

  // With no misspelled word at the cursor the shortcut explains itself.
  await setValue(spellInput, 'The fox.');
  await act(async () => {
    spellInput.focus();
    spellInput.setSelectionRange(5, 5);
  });
  await pressKey(spellInput, '>', { ctrlKey: true, shiftKey: true, code: 'Period' });
  await waitFor(
    () => appStore.getState().toasts.some((toast) => /No misspelled word/.test(toast.message)),
    'no misspelled word toast',
  );

  // Add to dictionary accepts the word and removes its underline.
  await setValue(spellInput, 'Draftline');
  await waitFor(() => document.querySelector('.spell-mark')?.textContent === 'Draftline', 'custom word flagged');
  await act(async () => {
    spellInput.focus();
    spellInput.setSelectionRange(3, 3);
    spellInput.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await waitFor(() => document.querySelector('.spell-popover') !== null, 'custom spell popover');
  await click(button('Add to dictionary'));
  await waitFor(() => document.querySelector('.spell-mark') === null, 'custom word accepted');
  assert.deepEqual(appStore.getState().settings.customWords, ['Draftline']);

  // Ignore dismisses a word for the session.
  await setValue(spellInput, 'The zzzqx fox.');
  await waitFor(() => document.querySelector('.spell-mark')?.textContent === 'zzzqx', 'ignored word flagged');
  await act(async () => {
    spellInput.focus();
    spellInput.setSelectionRange(6, 6);
    spellInput.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await waitFor(() => document.querySelector('.spell-popover') !== null, 'ignore popover');
  await click(button('Ignore'));
  await waitFor(() => document.querySelector('.spell-mark') === null, 'ignored word dismissed');

  // Settings toggle disables and re-enables spell check immediately.
  await setValue(spellInput, 'The teh fox.');
  await waitFor(() => document.querySelector('.spell-mark')?.textContent === 'teh', 'mark before toggle');
  await click(document.querySelector('button[title="More actions"]'));
  await waitFor(() => document.querySelector('.topbar-menu') !== null, 'more menu for settings');
  await click(byText('.popover-item', 'Settings'));
  const spellToggle = () =>
    document.querySelector<HTMLButtonElement>('button[role="switch"][aria-label="English spell check"]');
  await waitFor(() => spellToggle() !== null, 'spell toggle');
  assert.equal(spellToggle()?.getAttribute('aria-checked'), 'true');
  await click(spellToggle());
  assert.equal(appStore.getState().settings.spellcheck, false);
  assert.equal(document.querySelector('.spell-mark'), null);
  assert.equal(document.querySelector('.spell-mirror'), null);
  await click(spellToggle());
  assert.equal(appStore.getState().settings.spellcheck, true);
  await waitFor(() => document.querySelector('.spell-mark') !== null, 'mark after re-enabling');
  await click(button('Done'));
  await flush(10);
  assert.equal(document.querySelector('.modal-card'), null);

  // Shortcut customization: record a new spell-check binding, reject conflicts, and reset.
  const openSettings = async () => {
    await click(document.querySelector('button[title="More actions"]'));
    await waitFor(() => document.querySelector('.topbar-menu') !== null, 'more menu for shortcut settings');
    await click(byText('.popover-item', 'Settings'));
    await waitFor(() => document.querySelector('#settings-shortcuts') !== null, 'shortcut settings section');
  };
  const shortcutRow = (id: string) => document.querySelector<HTMLElement>(`[data-shortcut="${id}"]`);
  const rowButton = (row: HTMLElement | null, text: string) =>
    [...(row?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((node) =>
      node.textContent?.includes(text),
    );

  await openSettings();
  assert.ok(shortcutRow('spell-suggest'));
  assert.ok(shortcutRow('new-block'));
  assert.ok(shortcutRow('style-paragraph'));
  assert.ok(shortcutRow('cancel'));
  await click(rowButton(shortcutRow('spell-suggest'), 'Change'));
  await waitFor(
    () => shortcutRow('spell-suggest')?.textContent?.includes('Press new keys') ?? false,
    'shortcut recorder',
  );
  await pressKey(document.body, 'j', { ctrlKey: true, shiftKey: true, code: 'KeyJ' });
  await waitFor(
    () => appStore.getState().settings.shortcuts['spell-suggest'] === 'Mod+Shift+KeyJ',
    'recorded spell shortcut',
  );
  assert.ok(rowButton(shortcutRow('spell-suggest'), 'Reset'));
  await click(button('Done'));
  await flush(10);

  // The custom binding replaces the default, and the shortcut sheet shows it.
  await setValue(spellInput, 'The teh fox.');
  await waitFor(() => document.querySelector('.spell-mark')?.textContent === 'teh', 'remapped spell mark');
  await act(async () => {
    spellInput.focus();
    spellInput.setSelectionRange(5, 5);
  });
  await pressKey(spellInput, '>', { ctrlKey: true, shiftKey: true, code: 'Period' });
  await flush(20);
  assert.equal(document.querySelector('.spell-popover'), null, 'old shortcut no longer opens suggestions');
  await pressKey(spellInput, 'j', { ctrlKey: true, shiftKey: true, code: 'KeyJ' });
  await waitFor(() => document.querySelector('.spell-popover') !== null, 'custom spell shortcut popover');
  await pressKey(spellInput, 'Escape');
  await waitFor(() => document.querySelector('.spell-popover') === null, 'custom popover closes');
  await pressKey(document.body, '?');
  await waitFor(() => document.body.textContent?.includes('Suggest spelling at cursor') ?? false, 'shortcut sheet');
  const spellRow = [...document.querySelectorAll('.shortcut-row')].find((row) =>
    row.textContent?.includes('Suggest spelling at cursor'),
  );
  assert.ok(spellRow?.textContent?.includes('J'));
  await click(button('Done'));
  await flush(10);

  // Conflicting bindings are rejected with a clear message, and resetting restores defaults.
  await openSettings();
  await click(rowButton(shortcutRow('undo'), 'Change'));
  await pressKey(document.body, 'k', { ctrlKey: true, code: 'KeyK' });
  await waitFor(
    () => shortcutRow('undo')?.textContent?.includes('Open the command palette') ?? false,
    'shortcut conflict message',
  );
  assert.equal(appStore.getState().settings.shortcuts.undo, undefined);
  await click(rowButton(shortcutRow('undo'), 'Cancel'));
  await click(rowButton(shortcutRow('spell-suggest'), 'Reset'));
  assert.equal(appStore.getState().settings.shortcuts['spell-suggest'], undefined);

  // Writing keys are customizable too: move New block off Enter.
  await click(rowButton(shortcutRow('new-block'), 'Change'));
  await pressKey(document.body, 'Enter', { ctrlKey: true, code: 'Enter' });
  await waitFor(
    () => appStore.getState().settings.shortcuts['new-block'] === 'Mod+Enter',
    'recorded new-block shortcut',
  );
  await click(button('Done'));
  await flush(10);
  const remappedInput = document.querySelector<HTMLTextAreaElement>('textarea.block-input');
  assert.ok(remappedInput);
  await act(async () => {
    remappedInput.focus();
    remappedInput.setSelectionRange(0, 0);
  });
  const remappedCount = document.querySelectorAll('textarea.block-input').length;
  await pressKey(remappedInput, 'Enter');
  await flush(20);
  assert.equal(document.querySelectorAll('textarea.block-input').length, remappedCount);
  await pressKey(remappedInput, 'Enter', { ctrlKey: true, code: 'Enter' });
  await flush(20);
  assert.equal(document.querySelectorAll('textarea.block-input').length, remappedCount + 1);

  // Reset all shortcuts restores every default.
  await openSettings();
  await click(button('Reset all'));
  await waitFor(
    () => Object.keys(appStore.getState().settings.shortcuts).length === 0,
    'all shortcuts reset',
  );
  await click(button('Done'));
  await flush(10);
  assert.equal(document.querySelector('.modal-card'), null);

  // Enter splits the block into a new one below it.
  const currentInput = document.querySelector<HTMLTextAreaElement>('textarea.block-input');
  assert.ok(currentInput);
  const blockCount = document.querySelectorAll('textarea.block-input').length;
  await pressKey(currentInput, 'Enter');
  await flush(20);
  assert.equal(document.querySelectorAll('textarea.block-input').length, blockCount + 1);

  // The block style menu opens from the gutter and lists prose and script styles.
  const gutter = document.querySelector<HTMLButtonElement>('.block-gutter');
  await click(gutter);
  await waitFor(() => document.querySelector('.type-menu') !== null, 'type menu');
  assert.ok(document.querySelectorAll('.type-menu-item').length >= 10);
  await pressKey(document.activeElement ?? document.body, 'Escape');
  await flush(10);
  assert.equal(document.querySelector('.type-menu'), null);

  // Command palette searches sections and switches views.
  await pressKey(document.body, 'k', { ctrlKey: true });
  await waitFor(() => document.querySelector('.palette') !== null, 'palette open');
  const paletteInput = document.querySelector<HTMLInputElement>('.palette-search input');
  assert.ok(paletteInput);
  await setValue(paletteInput, 'outline');
  await flush(10);
  await pressKey(paletteInput, 'Enter');
  await flush(20);
  assert.equal(appStore.getState().view, 'outline');
  await waitFor(() => document.body.textContent?.includes('The shape of the story') ?? false, 'outline view');

  // Story view: select a person and edit their notes.
  const storyNav = [...document.querySelectorAll<HTMLButtonElement>('.bottom-nav-item')].find((node) =>
    node.textContent?.includes('Story'),
  );
  await click(storyNav);
  await waitFor(() => document.body.textContent?.includes('People & places') ?? false, 'story view');
  const personEntry = document.querySelector<HTMLButtonElement>('.entry-item');
  assert.ok(personEntry);
  await click(personEntry);
  await waitFor(() => document.querySelector('.detail-card') !== null, 'person detail');
  assert.ok(document.querySelector<HTMLInputElement>('.detail-card input.input'));

  // Timeline view.
  const timelineNav = [...document.querySelectorAll<HTMLButtonElement>('.rail-item')].find((node) =>
    node.textContent?.includes('Timeline'),
  );
  await click(timelineNav);
  await waitFor(() => document.body.textContent?.includes('What happens, in order') ?? false, 'timeline view');
  assert.ok(document.querySelector('.timeline-card'));

  // Notes view.
  const notesNav = [...document.querySelectorAll<HTMLButtonElement>('.rail-item')].find((node) =>
    node.textContent?.includes('Notes'),
  );
  await click(notesNav);
  await waitFor(() => document.body.textContent?.includes('Scratchpad & canon') ?? false, 'notes view');
  assert.ok(document.querySelector('.entry-item'));

  // Write view + structure drawer toggle.
  const writeNav = [...document.querySelectorAll<HTMLButtonElement>('.rail-item')].find((node) =>
    node.textContent?.includes('Write'),
  );
  await click(writeNav);
  await waitFor(() => document.querySelector('.write-layout') !== null, 'write view');
  const structureToggle = document.querySelector<HTMLButtonElement>('.structure-toggle');
  assert.ok(structureToggle);
  await click(structureToggle);
  assert.ok(document.querySelector('.write-layout.drawer-open'));
  const scrim = document.querySelector<HTMLButtonElement>('.drawer-scrim');
  assert.ok(scrim);
  await click(scrim);
  assert.ok(!document.querySelector('.write-layout.drawer-open'));

  // Export dialog opens and closes.
  await click(button('Export'));
  await waitFor(() => document.body.textContent?.includes('Export your story') ?? false, 'export modal');
  assert.equal(document.querySelectorAll('.export-option').length, 4);
  await click(button('Cancel'));
  await flush(10);
  assert.equal(document.querySelector('.modal-card'), null);

  // Goal dialog saves a new target.
  await click(document.querySelector('.word-chip'));
  await waitFor(() => document.body.textContent?.includes('Target word count') ?? false, 'goal modal');
  const goalInput = document.querySelector<HTMLInputElement>('.goal-form input[type="number"]');
  assert.ok(goalInput);
  await setValue(goalInput, '12345');
  await submitForm(document.querySelector<HTMLFormElement>('#goal-form'));
  await flush(10);
  assert.equal(appStore.getState().projects[0].goalWords, 12345);

  // Settings dialog switches theme and closes.
  await click(document.querySelector('button[title="More actions"]'));
  await waitFor(() => document.querySelector('.topbar-menu') !== null, 'more menu');
  await click(byText('.popover-item', 'Settings'));
  await waitFor(() => document.body.textContent?.includes('Editor text size') ?? false, 'settings modal');
  await click(byText('.theme-card', 'Paper'));
  assert.equal(document.documentElement.dataset.theme, 'paper');
  await click(button('Done'));
  await flush(10);

  // Snapshots dialog creates a manual snapshot.
  await click(document.querySelector('button[title="More actions"]'));
  await click(byText('.popover-item', 'Snapshots'));
  await waitFor(() => document.body.textContent?.includes('Snapshot') ?? false, 'snapshots modal');
  const snapshotInput = document.querySelector<HTMLInputElement>('.snapshot-create input');
  assert.ok(snapshotInput);
  await setValue(snapshotInput, 'Smoke check');
  await click(button('Take snapshot'));
  await flush(10);
  assert.ok(
    appStore.getState().projects[0].snapshots.some((snapshot) => snapshot.label === 'Smoke check'),
    'manual snapshot saved',
  );
  await click(button('Done'));
  await flush(10);
  assert.equal(document.querySelector('.modal-card'), null);

  // Shortcuts dialog via '?' key.
  await pressKey(document.body, '?');
  await waitFor(() => document.body.textContent?.includes('Keyboard shortcuts') ?? false, 'shortcuts modal');
  await click(button('Done'));
  await flush(10);
  assert.equal(document.querySelector('.modal-card'), null);

  // Focus mode enters and exits with Escape.
  await click(document.querySelector('.topbar-focus'));
  await flush(10);
  assert.equal(appStore.getState().focusMode, true);
  assert.ok(document.querySelector('.workspace.is-focus'));
  await pressKey(document.body, 'Escape');
  await flush(10);
  assert.equal(appStore.getState().focusMode, false);

  // Back to library, card shows; duplicate then delete the copy.
  await click(document.querySelector('button[aria-label="Back to library"]'));
  await waitFor(() => document.body.textContent?.includes('Your library') ?? false, 'library again');
  assert.equal(document.querySelectorAll('.story-card').length, 1);
  await click(document.querySelector('.card-menu-wrap button'));
  await waitFor(() => document.querySelector('.card-menu') !== null, 'card menu');
  await click(byText('.popover-item', 'Duplicate'));
  await flush(40);
  await waitFor(() => document.querySelectorAll('.story-card').length === 2, 'duplicate card');
  assert.equal(appStore.getState().projectId, null);
  const menus = document.querySelectorAll<HTMLButtonElement>('.card-menu-wrap > button');
  await click(menus[1]);
  await click(byText('.popover-item', 'Delete story'));
  await waitFor(() => document.querySelector('.modal-card') !== null, 'delete confirm');
  await click(button('Delete story'));
  await flush(40);
  await waitFor(() => document.querySelectorAll('.story-card').length === 1, 'card deleted');
  assert.equal(appStore.getState().projects.length, 1);

  // New story modal creates a second story.
  await click(button('New story'));
  await waitFor(() => document.body.textContent?.includes('Start a new story') ?? false, 'new story modal');
  await submitForm(document.querySelector<HTMLFormElement>('#new-story-form'));
  await flush(40);
  await waitFor(() => appStore.getState().projectId !== null, 'new story open');
  assert.equal(appStore.getState().projects.length, 2);
  await waitFor(() => document.querySelectorAll('textarea.block-input').length > 0, 'new story editor');

  await act(async () => {
    root?.unmount();
  });
  appStore.getState().dispose();
  dom.window.close();
});
