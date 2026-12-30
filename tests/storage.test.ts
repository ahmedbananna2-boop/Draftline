import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { IndexedDbRepository, MemoryRepository } from '../src/core/storage.ts';
import { createProject } from '../src/core/project.ts';

test('repository stores, lists, and deletes projects', async () => {
  const repo = new IndexedDbRepository(`draftline-test-${Date.now()}-${Math.random()}`);
  const first = createProject({ title: 'First', format: 'novel' });
  const second = createProject({ title: 'Second', format: 'screenplay' });
  await repo.putProject(first);
  await repo.putProject(second);
  const all = await repo.listProjects();
  assert.equal(all.length, 2);
  assert.deepEqual(all.map((p) => p.title).sort(), ['First', 'Second']);
  const loaded = await repo.getProject(first.id);
  assert.equal(loaded?.sections[0].blocks.length, 1);
  first.title = 'First, revised';
  await repo.putProject(first);
  assert.equal((await repo.getProject(first.id))?.title, 'First, revised');
  await repo.deleteProject(first.id);
  assert.equal(await repo.getProject(first.id), null);
  assert.equal((await repo.listProjects()).length, 1);
});

test('repository stores small settings values', async () => {
  const repo = new IndexedDbRepository(`draftline-meta-test-${Date.now()}-${Math.random()}`);
  assert.equal(await repo.getMeta('theme'), null);
  await repo.setMeta('theme', 'paper');
  assert.equal(await repo.getMeta('theme'), 'paper');
  await repo.setMeta('theme', 'obsidian');
  assert.equal(await repo.getMeta('theme'), 'obsidian');
});

test('memory repository shares the repository contract', async () => {
  const repo = new MemoryRepository();
  const project = createProject({ title: 'Memory', format: 'freeform' });
  await repo.putProject(project);
  assert.equal((await repo.listProjects()).length, 1);
  assert.equal((await repo.getProject(project.id))?.title, 'Memory');
  await repo.deleteProject(project.id);
  assert.equal(await repo.getProject(project.id), null);
  await repo.setMeta('k', 'v');
  assert.equal(await repo.getMeta('k'), 'v');
});
