import test from 'node:test';
import assert from 'node:assert/strict';
import { produce } from 'immer';
import {
  BLOCK_TYPES,
  FORMATS,
  FORMAT_IDS,
  blockLabel,
  cycleBlockType,
  nextBlockType,
} from '../src/core/formats.ts';
import { countWords, projectWordCount, sectionWordCount } from '../src/core/words.ts';
import {
  addBlock,
  addEvent,
  addNote,
  addPerson,
  addPlace,
  addSection,
  createProject,
  deleteEvent,
  deleteNote,
  deletePerson,
  deletePlace,
  deleteSection,
  duplicateSection,
  linkEvent,
  linkPerson,
  linkPlace,
  mergeBlockWithPrevious,
  moveSection,
  removeBlock,
  restoreSnapshot,
  setBlockType,
  takeSnapshot,
  updateBlockText,
  updateProject,
  updateSection,
} from '../src/core/project.ts';
import { createSampleProject } from '../src/core/sample.ts';
import { parseProjectBackup, serializeProjectBackup } from '../src/core/backup.ts';

test('every advertised format has a complete definition', () => {
  for (const id of FORMAT_IDS) {
    const def = FORMATS[id];
    assert.equal(def.id, id);
    assert.ok(def.name.length > 0);
    assert.ok(def.cycle.length >= 3);
    assert.ok(def.sectionNoun.length > 0);
    for (const type of def.cycle) assert.ok(BLOCK_TYPES.includes(type));
  }
});

test('block cycling wraps forward and backward within a format', () => {
  assert.equal(cycleBlockType('screenplay', 'scene-heading', 1), 'action');
  assert.equal(cycleBlockType('screenplay', 'transition', 1), 'scene-heading');
  assert.equal(cycleBlockType('screenplay', 'scene-heading', -1), 'transition');
  assert.equal(cycleBlockType('novel', 'paragraph', 1), 'heading');
  assert.equal(cycleBlockType('novel', 'dialogue', 1), 'paragraph');
  assert.equal(blockLabel('scene-heading'), 'Scene heading');
});

test('enter follows natural next-block rules for scripts and prose', () => {
  assert.equal(nextBlockType('novel', 'heading'), 'paragraph');
  assert.equal(nextBlockType('novel', 'verse'), 'verse');
  assert.equal(nextBlockType('screenplay', 'scene-heading'), 'action');
  assert.equal(nextBlockType('screenplay', 'character'), 'dialogue');
  assert.equal(nextBlockType('screenplay', 'parenthetical'), 'dialogue');
  assert.equal(nextBlockType('screenplay', 'dialogue'), 'action');
  assert.equal(nextBlockType('stage', 'act'), 'scene-heading');
  assert.equal(nextBlockType('comic', 'scene-heading'), 'caption');
  assert.equal(nextBlockType('comic', 'caption'), 'action');
  assert.equal(nextBlockType('game', 'dialogue'), 'choice');
});

test('word counts ignore punctuation, keep contractions whole, and count CJK characters', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t '), 0);
  assert.equal(countWords('One two three.'), 3);
  assert.equal(countWords("It's a well-known story — isn't it?"), 6);
  assert.equal(countWords('... — !'), 0);
  assert.equal(countWords('你好世界。'), 4);
  assert.equal(countWords('你好 world'), 3);
});

test('new projects open with a matching first section and block', () => {
  const novel = createProject({ title: '  The Long Road  ', format: 'novel' });
  assert.equal(novel.title, 'The Long Road');
  assert.equal(novel.schemaVersion, 1);
  assert.equal(novel.sections.length, 1);
  assert.equal(novel.sections[0].title, 'Chapter 1');
  assert.equal(novel.sections[0].blocks[0].type, 'paragraph');
  const script = createProject({ title: '', format: 'screenplay' });
  assert.equal(script.title, 'Untitled Story');
  assert.equal(script.sections[0].title, 'Scene 1');
  assert.equal(script.sections[0].blocks[0].type, 'scene-heading');
  assert.equal(script.goalWords, 50000);
});

test('sections can be added, reordered, duplicated, and deleted with links cleaned up', () => {
  let project = createProject({ title: 'Test', format: 'novel' });
  const firstId = project.sections[0].id;
  project = produce(project, (draft) => {
    const second = addSection(draft);
    assert.equal(second.title, 'Chapter 2');
    const inserted = addSection(draft, { title: 'Interlude', afterId: firstId });
    assert.equal(inserted.title, 'Interlude');
  });
  assert.deepEqual(
    project.sections.map((section) => section.title),
    ['Chapter 1', 'Interlude', 'Chapter 2'],
  );
  const interlude = project.sections[1];
  project = produce(project, (draft) => {
    updateSection(draft, interlude.id, { synopsis: 'A quiet turn.' });
    assert.equal(moveSection(draft, interlude.id, -1), true);
    assert.equal(moveSection(draft, interlude.id, -1), false);
  });
  assert.equal(project.sections[0].id, interlude.id);
  assert.equal(project.sections[0].synopsis, 'A quiet turn.');

  let personId = '';
  project = produce(project, (draft) => {
    personId = addPerson(draft, 'Mara', 'Protagonist').id;
    const place = addPlace(draft, 'The Glass Observatory', 'Landmark');
    const event = addEvent(draft, 'The storm', 'Night one');
    linkPerson(draft, personId, interlude.id);
    linkPlace(draft, place.id, interlude.id);
    linkEvent(draft, event.id, interlude.id);
    const copy = duplicateSection(draft, interlude.id);
    assert.ok(copy);
    assert.equal(copy.title, 'Interlude (copy)');
  });
  assert.equal(project.sections.length, 4);
  assert.deepEqual(project.people[0].sectionIds, [interlude.id]);

  project = produce(project, (draft) => {
    deleteSection(draft, interlude.id);
  });
  assert.equal(project.sections.length, 3);
  assert.deepEqual(project.people[0].sectionIds, []);
  assert.deepEqual(project.places[0].sectionIds, []);
  assert.equal(project.events[0].sectionId, null);
});

test('blocks follow the flow, merge on backspace, and never leave a section blockless', () => {
  let project = createProject({ title: 'Flow', format: 'screenplay' });
  const sectionId = project.sections[0].id;
  let firstBlock = project.sections[0].blocks[0];
  project = produce(project, (draft) => {
    updateBlockText(draft, sectionId, firstBlock.id, 'INT. OBSERVATORY - NIGHT');
    const action = addBlock(draft, sectionId, firstBlock.id);
    assert.equal(action.type, 'action');
  });
  assert.equal(project.sections[0].blocks.length, 2);
  const action = project.sections[0].blocks[1];
  project = produce(project, (draft) => {
    updateBlockText(draft, sectionId, action.id, 'Rain taps the glass.');
    const character = addBlock(draft, sectionId, action.id);
    assert.equal(character.type, 'action');
    const dialogue = addBlock(draft, sectionId, character.id, 'character');
    const line = addBlock(draft, sectionId, dialogue.id);
    assert.equal(line.type, 'dialogue');
    updateBlockText(draft, sectionId, dialogue.id, 'MARA');
    updateBlockText(draft, sectionId, line.id, 'We should go.');
  });
  const blocks = project.sections[0].blocks;
  assert.deepEqual(
    blocks.map((block) => block.type),
    ['scene-heading', 'action', 'action', 'character', 'dialogue'],
  );

  let mergedId = '';
  project = produce(project, (draft) => {
    updateBlockText(draft, sectionId, blocks[1].id, 'Rain taps ');
    updateBlockText(draft, sectionId, blocks[2].id, 'the glass.');
    mergedId = mergeBlockWithPrevious(draft, sectionId, blocks[2].id) ?? '';
    setBlockType(draft, sectionId, blocks[1].id, 'character');
  });
  assert.equal(mergedId, blocks[1].id);
  assert.equal(project.sections[0].blocks[1].text, 'Rain taps the glass.');
  assert.equal(project.sections[0].blocks[1].type, 'character');

  project = produce(project, (draft) => {
    while (draft.sections[0].blocks.length > 1) {
      removeBlock(draft, sectionId, draft.sections[0].blocks[0].id);
    }
    removeBlock(draft, sectionId, draft.sections[0].blocks[0].id);
  });
  assert.equal(project.sections[0].blocks.length, 1);
  assert.equal(project.sections[0].blocks[0].text, '');
  assert.equal(project.sections[0].blocks[0].type, 'scene-heading');
});

test('story tools support people, places, events, notes, and link management', () => {
  let project = createProject({ title: 'Tools', format: 'novel' });
  const sectionId = project.sections[0].id;
  project = produce(project, (draft) => {
    const person = addPerson(draft, 'Mara Venn', 'Protagonist');
    updateProject(draft, { author: 'A. Writer' });
    linkPerson(draft, person.id, sectionId);
    linkPerson(draft, person.id, sectionId);
    assert.deepEqual(draft.people[0].sectionIds, [sectionId]);
    addPlace(draft, 'Observatory', 'Landmark');
    addEvent(draft, 'Arrival', 'Dusk');
    addNote(draft, 'Rules of the glass', 'It remembers every storm.');
  });
  assert.equal(project.author, 'A. Writer');
  assert.equal(project.people.length, 1);
  assert.equal(project.places.length, 1);
  assert.equal(project.events.length, 1);
  assert.equal(project.notes.length, 1);

  project = produce(project, (draft) => {
    linkPerson(draft, draft.people[0].id, sectionId);
    deletePerson(draft, draft.people[0].id);
    deletePlace(draft, draft.places[0].id);
    deleteEvent(draft, draft.events[0].id);
    deleteNote(draft, draft.notes[0].id);
  });
  assert.equal(project.people.length, 0);
  assert.equal(project.places.length, 0);
  assert.equal(project.events.length, 0);
  assert.equal(project.notes.length, 0);
});

test('snapshots preserve work, cap their history, and restore safely', () => {
  let project = createProject({ title: 'Snapshots', format: 'novel', now: '2026-01-01T10:00:00.000Z' });
  const sectionId = project.sections[0].id;
  project = produce(project, (draft) => {
    updateBlockText(draft, sectionId, draft.sections[0].blocks[0].id, 'First version.');
    takeSnapshot(draft, 'manual', '2026-01-01T10:05:00.000Z');
    updateBlockText(draft, sectionId, draft.sections[0].blocks[0].id, 'Second version.');
  });
  assert.equal(project.snapshots.length, 1);
  assert.equal(project.snapshots[0].data.sections[0].blocks[0].text, 'First version.');
  const snapId = project.snapshots[0].id;

  project = produce(project, (draft) => {
    restoreSnapshot(draft, snapId, '2026-01-01T10:10:00.000Z');
  });
  assert.equal(project.sections[0].blocks[0].text, 'First version.');
  assert.equal(project.snapshots.length, 2);
  assert.equal(project.snapshots[1].label, 'Before restore');
  assert.equal(project.snapshots[1].data.sections[0].blocks[0].text, 'Second version.');

  project = produce(project, (draft) => {
    for (let i = 0; i < 20; i += 1) takeSnapshot(draft, 'auto');
  });
  assert.equal(project.snapshots.length, 12);
});

test('sample project exercises all the story tools and counts words', () => {
  const project = createSampleProject();
  assert.ok(project.sections.length >= 4);
  assert.ok(project.people.length >= 2);
  assert.ok(project.places.length >= 2);
  assert.ok(project.events.length >= 3);
  assert.ok(project.notes.length >= 2);
  assert.ok(projectWordCount(project) > 100);
  assert.equal(projectWordCount(project), project.sections.reduce((sum, section) => sum + sectionWordCount(section), 0));
  assert.ok(project.people.some((person) => person.sectionIds.length > 0));
});

test('backup round-trips and rejects malformed files', () => {
  const project = { ...createSampleProject(), title: 'Backup Test' };
  const text = serializeProjectBackup(project);
  const restored = parseProjectBackup(text);
  assert.notEqual(restored.id, project.id);
  assert.equal(restored.title, 'Backup Test');
  assert.equal(restored.sections.length, project.sections.length);
  assert.deepEqual(restored.sections[0].blocks, project.sections[0].blocks);
  assert.throws(() => parseProjectBackup('not json'), /valid Draftline backup/i);
  assert.throws(() => parseProjectBackup('{"hello":"world"}'), /valid Draftline backup/i);
});
