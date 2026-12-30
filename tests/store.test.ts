import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppStore } from '../src/app/store.ts';
import { MemoryRepository } from '../src/core/storage.ts';
import { serializeProjectBackup } from '../src/core/backup.ts';
import { createProject, restoreSnapshot, takeSnapshot, updateBlockText } from '../src/core/project.ts';

function deferredClock(iso = '2026-12-29T10:00:00.000Z') {
  let current = new Date(iso);
  return {
    now: () => new Date(current),
    advance(ms: number) {
      current = new Date(current.getTime() + ms);
    },
  };
}

test('init loads local settings and stories from the repository', async () => {
  const repo = new MemoryRepository();
  const project = createProject({ title: 'Stored Story', format: 'novel' });
  await repo.putProject(project);
  await repo.setMeta('theme', 'paper');
  await repo.setMeta('editorSize', 'large');
  const store = createAppStore(repo);
  await store.getState().init();
  assert.equal(store.getState().ready, true);
  assert.equal(store.getState().projects.length, 1);
  assert.equal(store.getState().settings.theme, 'paper');
  assert.equal(store.getState().settings.editorSize, 'large');
  store.getState().dispose();
});

test('creating a story opens it for writing and saves it locally immediately', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo);
  await store.getState().init();
  const id = await store.getState().createStory({ title: 'New Story', author: 'Sam', format: 'screenplay' });
  const state = store.getState();
  assert.equal(state.projectId, id);
  assert.equal(state.view, 'write');
  assert.equal(state.activeSectionId, state.projects[0].sections[0].id);
  assert.equal(state.modal, null);
  const saved = await repo.getProject(id);
  assert.equal(saved?.title, 'New Story');
  assert.equal(saved?.format, 'screenplay');
  assert.equal(state.saveState, 'saved');
  store.getState().dispose();
});

test('mutations update the open story and flush through the debounced save', async () => {
  const repo = new MemoryRepository();
  const clock = deferredClock();
  const store = createAppStore(repo, { autosaveMs: 60_000, now: clock.now, autoSnapshotMs: 0 });
  await store.getState().init();
  const id = await store.getState().createStory({ title: 'Draft', format: 'novel' });
  const project = store.getState().projects.find((item) => item.id === id);
  assert.ok(project);
  const sectionId = project.sections[0].id;
  const blockId = project.sections[0].blocks[0].id;
  store.getState().mutate((draft) => updateBlockText(draft, sectionId, blockId, 'A first line.'));
  assert.equal(store.getState().saveState, 'saving');
  assert.equal((await repo.getProject(id))?.sections[0].blocks[0].text, '');
  await store.getState().flushSaves();
  assert.equal((await repo.getProject(id))?.sections[0].blocks[0].text, 'A first line.');
  assert.equal(store.getState().saveState, 'saved');
  store.getState().dispose();
});

test('auto snapshots appear once enough editing time has passed', async () => {
  const repo = new MemoryRepository();
  const clock = deferredClock();
  const store = createAppStore(repo, { autosaveMs: 60_000, now: clock.now, autoSnapshotMs: 10 * 60_000 });
  await store.getState().init();
  const id = await store.getState().createStory({ title: 'Timed', format: 'novel' });
  const project = store.getState().projects.find((item) => item.id === id);
  assert.ok(project);
  const { id: sectionId, blocks } = project.sections[0];
  store.getState().mutate((draft) => updateBlockText(draft, sectionId, blocks[0].id, 'Before the break.'));
  assert.equal(store.getState().projects[0].snapshots.length, 0);
  clock.advance(11 * 60_000);
  store.getState().mutate((draft) => updateBlockText(draft, sectionId, blocks[0].id, 'After the break.'));
  const snapshots = store.getState().projects[0].snapshots;
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].reason, 'auto');
  assert.equal(snapshots[0].data.sections[0].blocks[0].text, 'Before the break.');
  clock.advance(1_000);
  store.getState().mutate((draft) => updateBlockText(draft, sectionId, blocks[0].id, 'Still writing.'));
  assert.equal(store.getState().projects[0].snapshots.length, 1);
  await store.getState().flushSaves();
  store.getState().dispose();
});

test('undoing a section delete and restoring snapshots keep a valid active section', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo, { autoSnapshotMs: 0 });
  await store.getState().init();
  const id = await store.getState().createStory({ title: 'Sections', format: 'novel' });
  store.getState().mutate((draft) => {
    const section = draft.sections[0];
    const block = section.blocks[0];
    updateBlockText(draft, section.id, block.id, 'Original.');
    takeSnapshot(draft, 'manual', undefined, 'Original snapshot');
  });
  const before = structuredClone(store.getState().projects[0]);
  store.getState().mutate((draft) => {
    draft.sections = [];
  });
  assert.equal(store.getState().activeSectionId, null);
  store.getState().mutate((draft) => {
    draft.sections = before.sections;
  });
  store.getState().setActiveSection(before.sections[0].id);
  assert.equal(store.getState().activeSectionId, before.sections[0].id);
  store.getState().mutate((draft) => {
    updateBlockText(draft, draft.sections[0].id, draft.sections[0].blocks[0].id, 'Changed.');
  });
  const snapshotId = store.getState().projects[0].snapshots[0].id;
  store.getState().mutate((draft) => {
    restoreSnapshot(draft, snapshotId);
  });
  assert.equal(store.getState().activeSectionId, before.sections[0].id);
  assert.equal(store.getState().projects[0].sections[0].id, before.sections[0].id);
  assert.equal(store.getState().projects[0].sections[0].blocks[0].text, 'Original.');
  await store.getState().flushSaves();
  assert.equal((await repo.getProject(id))?.sections.length, 1);
  store.getState().dispose();
});

test('deleting an open story cancels pending writes so it cannot return', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo, { autosaveMs: 60_000, autoSnapshotMs: 0 });
  await store.getState().init();
  const id = await store.getState().createStory({ title: 'Temporary', format: 'novel' });
  store.getState().mutate((draft) => updateBlockText(draft, draft.sections[0].id, draft.sections[0].blocks[0].id, 'Unsaved edit.'));
  await store.getState().deleteProject(id);
  await store.getState().flushSaves();
  assert.equal(await repo.getProject(id), null);
  assert.equal(store.getState().projectId, null);
  assert.equal(store.getState().projects.length, 0);
  store.getState().dispose();
});

test('importing and duplicating stories create local copies and open the import', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo, { autoSnapshotMs: 0 });
  await store.getState().init();
  const original = createProject({ title: 'Source', format: 'comic' });
  const imported = await store.getState().importProjectFromText(serializeProjectBackup(original));
  assert.notEqual(imported.id, original.id);
  assert.equal(store.getState().projectId, imported.id);
  assert.equal(store.getState().view, 'write');
  assert.equal(store.getState().projects.length, 1);
  assert.ok(await repo.getProject(imported.id));
  await store.getState().duplicateProject(imported.id);
  assert.equal(store.getState().projects.length, 2);
  assert.ok(store.getState().projects.some((project) => project.title === 'Source (copy)'));
  await assert.rejects(() => store.getState().importProjectFromText('nope'), /valid Draftline backup/i);
  store.getState().dispose();
});

test('focusEntry opens the right story tool for a search result', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo, { autoSnapshotMs: 0 });
  await store.getState().init();
  await store.getState().createStory({ title: 'Focus', format: 'novel' });
  store.getState().mutate((draft) => {
    draft.people.push({ id: 'p1', name: 'Mara', role: '', description: '', sectionIds: [] });
    draft.places.push({ id: 'l1', name: 'Ridge', kind: '', description: '', sectionIds: [] });
    draft.notes.push({ id: 'n1', title: 'Rules', text: '', updatedAt: new Date().toISOString() });
  });
  store.getState().focusEntry('person', 'p1');
  assert.equal(store.getState().view, 'story');
  assert.equal(store.getState().storyTab, 'people');
  assert.deepEqual(
    { kind: store.getState().focusTarget?.kind, id: store.getState().focusTarget?.id },
    { kind: 'person', id: 'p1' },
  );
  store.getState().focusEntry('place', 'l1');
  assert.equal(store.getState().view, 'story');
  assert.equal(store.getState().storyTab, 'places');
  store.getState().focusEntry('note', 'n1');
  assert.equal(store.getState().view, 'notes');
  assert.equal(store.getState().focusTarget?.kind, 'note');
  store.getState().dispose();
});

test('spell check settings default on, persist, and tolerate bad custom-word data', async () => {
  const repo = new MemoryRepository();
  await repo.setMeta('spellcheck', '0');
  await repo.setMeta('customWords', JSON.stringify(['Draftline', 'Bellwether', 42, '']));
  const store = createAppStore(repo);
  await store.getState().init();
  assert.equal(store.getState().settings.spellcheck, false);
  assert.deepEqual(store.getState().settings.customWords, ['Draftline', 'Bellwether']);
  store.getState().setSettings({ spellcheck: true, customWords: ['Draftline'] });
  assert.equal(await repo.getMeta('spellcheck'), '1');
  assert.equal(await repo.getMeta('customWords'), JSON.stringify(['Draftline']));
  store.getState().dispose();

  const fresh = createAppStore(new MemoryRepository());
  await fresh.getState().init();
  assert.equal(fresh.getState().settings.spellcheck, true);
  assert.deepEqual(fresh.getState().settings.customWords, []);
  fresh.getState().dispose();
});

test('settings persist and closeProject flushes before returning to the library', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo, { autosaveMs: 60_000, autoSnapshotMs: 0 });
  await store.getState().init();
  store.getState().setSettings({ theme: 'dusk', editorSize: 'large' });
  assert.equal(await repo.getMeta('theme'), 'dusk');
  assert.equal(await repo.getMeta('editorSize'), 'large');
  await store.getState().createStory({ title: 'Close me', format: 'freeform' });
  const project = store.getState().projects[0];
  store.getState().mutate((draft) => updateBlockText(draft, project.sections[0].id, project.sections[0].blocks[0].id, 'Final line.'));
  await store.getState().closeProject();
  assert.equal(store.getState().projectId, null);
  assert.equal(store.getState().activeSectionId, null);
  assert.equal((await repo.getProject(project.id))?.sections[0].blocks[0].text, 'Final line.');
  store.getState().dispose();
});

test('undo and redo restore edits, update active section, and queue saves', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo, { autoSnapshotMs: 0, autosaveMs: 60_000 });
  await store.getState().init();
  const id = await store.getState().createStory({ title: 'History', format: 'novel' });
  const initial = store.getState().projects[0];
  const sectionId = initial.sections[0].id;
  const blockId = initial.sections[0].blocks[0].id;
  assert.equal(store.getState().canUndo, false);

  store.getState().mutate((draft) => {
    draft.sections = [];
  });
  assert.equal(store.getState().activeSectionId, null);
  assert.equal(store.getState().canUndo, true);

  store.getState().undo();
  assert.equal(store.getState().projects[0].sections.length, 1);
  assert.equal(store.getState().projects[0].sections[0].id, sectionId);
  assert.equal(store.getState().activeSectionId, sectionId);
  assert.equal(store.getState().canUndo, false);
  assert.equal(store.getState().canRedo, true);
  await store.getState().flushSaves();
  assert.equal((await repo.getProject(id))?.sections.length, 1);

  store.getState().redo();
  assert.equal(store.getState().projects[0].sections.length, 0);
  assert.equal(store.getState().activeSectionId, null);
  await store.getState().flushSaves();
  assert.equal((await repo.getProject(id))?.sections.length, 0);

  store.getState().undo();
  store.getState().mutate((draft) => updateBlockText(draft, sectionId, blockId, 'Branch.'));
  assert.equal(store.getState().canRedo, false);
  store.getState().redo();
  assert.equal(store.getState().projects[0].sections[0].blocks[0].text, 'Branch.');
  store.getState().dispose();
});

test('rapid edits with the same coalesce key collapse into one undo step', async () => {
  const repo = new MemoryRepository();
  const clock = deferredClock();
  const store = createAppStore(repo, { autoSnapshotMs: 0, autosaveMs: 60_000, now: clock.now });
  await store.getState().init();
  await store.getState().createStory({ title: 'Typing', format: 'novel' });
  const sectionId = store.getState().projects[0].sections[0].id;
  const blockId = store.getState().projects[0].sections[0].blocks[0].id;
  const type = (text: string) =>
    store.getState().mutate((draft) => updateBlockText(draft, sectionId, blockId, text), `text:${blockId}`);

  type('T');
  clock.advance(200);
  type('Th');
  clock.advance(200);
  type('The');
  clock.advance(1_000);
  type('The end');
  assert.equal(store.getState().projects[0].sections[0].blocks[0].text, 'The end');

  store.getState().undo();
  assert.equal(store.getState().projects[0].sections[0].blocks[0].text, 'The');
  store.getState().undo();
  assert.equal(store.getState().projects[0].sections[0].blocks[0].text, '');
  assert.equal(store.getState().canUndo, false);

  store.getState().redo();
  assert.equal(store.getState().projects[0].sections[0].blocks[0].text, 'The');
  clock.advance(100);
  type('The next');
  assert.equal(store.getState().canRedo, false);
  store.getState().undo();
  assert.equal(store.getState().projects[0].sections[0].blocks[0].text, 'The');
  store.getState().dispose();
});

test('undo history resets when switching stories and is capped', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo, { autoSnapshotMs: 0, autosaveMs: 60_000 });
  await store.getState().init();
  const firstId = await store.getState().createStory({ title: 'One', format: 'novel' });
  const sectionId = store.getState().projects[0].sections[0].id;
  const blockId = store.getState().projects[0].sections[0].blocks[0].id;
  for (let index = 0; index < 65; index += 1) {
    store.getState().mutate((draft) => updateBlockText(draft, sectionId, blockId, `v${index}`));
  }
  let undone = 0;
  while (store.getState().canUndo) {
    store.getState().undo();
    undone += 1;
  }
  assert.equal(undone, 60);
  assert.equal(store.getState().projects[0].sections[0].blocks[0].text, 'v4');

  const secondId = await store.getState().createStory({ title: 'Two', format: 'novel' });
  assert.equal(store.getState().canUndo, false);
  store.getState().mutate((draft) => updateBlockText(draft, draft.sections[0].id, draft.sections[0].blocks[0].id, 'x'));
  await store.getState().openProject(firstId);
  assert.equal(store.getState().canUndo, false);
  await store.getState().openProject(secondId);
  assert.equal(store.getState().canUndo, false);
  store.getState().dispose();
});

test('opening the sample story works from a frozen template', async () => {
  const repo = new MemoryRepository();
  const store = createAppStore(repo, { autoSnapshotMs: 0 });
  await store.getState().init();
  const id = await store.getState().createSample();
  const state = store.getState();
  assert.equal(state.projectId, id);
  assert.equal(state.projects.find((project) => project.id === id)?.title, 'The Glass Observatory');
  assert.ok((await repo.getProject(id))?.sections.length);
  store.getState().dispose();
});

test('custom shortcuts persist locally and ignore corrupt or conflicting data', async () => {
  const repo = new MemoryRepository();
  await repo.setMeta(
    'shortcuts',
    JSON.stringify({ undo: 'Mod+KeyU', redo: 'Mod+KeyK', unknown: 'Mod+KeyX' }),
  );
  const store = createAppStore(repo);
  await store.getState().init();
  assert.deepEqual(store.getState().settings.shortcuts, { undo: 'Mod+KeyU' });
  store.getState().setSettings({ shortcuts: { undo: 'Mod+KeyU', palette: 'Mod+Shift+KeyP' } });
  assert.equal(
    await repo.getMeta('shortcuts'),
    JSON.stringify({ undo: 'Mod+KeyU', palette: 'Mod+Shift+KeyP' }),
  );
  const fresh = createAppStore(repo);
  await fresh.getState().init();
  assert.deepEqual(fresh.getState().settings.shortcuts, {
    undo: 'Mod+KeyU',
    palette: 'Mod+Shift+KeyP',
  });
  store.getState().dispose();
  fresh.getState().dispose();

  const brokenRepo = new MemoryRepository();
  await brokenRepo.setMeta('shortcuts', 'not json');
  const broken = createAppStore(brokenRepo);
  await broken.getState().init();
  assert.deepEqual(broken.getState().settings.shortcuts, {});
  broken.getState().dispose();
});
