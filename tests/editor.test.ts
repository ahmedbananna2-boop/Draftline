import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHORTCUT_BLOCK_TYPES,
  blockPlaceholder,
  blockTypeForKey,
} from '../src/core/editor.ts';

test('shortcut digits map to the nine most-used block styles', () => {
  assert.deepEqual(SHORTCUT_BLOCK_TYPES, [
    'paragraph',
    'scene-heading',
    'action',
    'character',
    'dialogue',
    'parenthetical',
    'transition',
    'heading',
    'quote',
  ]);
  assert.equal(blockTypeForKey('1'), 'paragraph');
  assert.equal(blockTypeForKey('4'), 'character');
  assert.equal(blockTypeForKey('9'), 'quote');
  assert.equal(blockTypeForKey('0'), null);
  assert.equal(blockTypeForKey('a'), null);
});

test('empty-block placeholders teach the format without adding clutter', () => {
  assert.equal(blockPlaceholder('paragraph', 'novel', true), 'Begin your story…');
  assert.equal(blockPlaceholder('paragraph', 'novel', false), '');
  assert.equal(blockPlaceholder('scene-heading', 'screenplay', true), 'INT. LOCATION - DAY');
  assert.equal(blockPlaceholder('scene-heading', 'comic', true), 'PAGE / PANEL');
  assert.equal(blockPlaceholder('character', 'screenplay', false), 'CHARACTER');
  assert.equal(blockPlaceholder('parenthetical', 'stage', false), '(beat)');
  assert.equal(blockPlaceholder('dialogue', 'screenplay', false), 'Dialogue');
  assert.equal(blockPlaceholder('transition', 'screenplay', false), 'CUT TO:');
  assert.equal(blockPlaceholder('choice', 'game', false), 'Choice or branch…');
  assert.equal(blockPlaceholder('action', 'stage', false), 'Describe what we see…');
  assert.equal(blockPlaceholder('action', 'screenplay', false), 'Describe what happens…');
  assert.equal(blockPlaceholder('sfx', 'comic', false), 'SFX');
  assert.equal(blockPlaceholder('verse', 'freeform', true), 'Verse');
});
