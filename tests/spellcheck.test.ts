import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createSpellChecker,
  findMisspelled,
  replaceWordAt,
  tokenizeWords,
  wordAtCaret,
} from '../src/core/spellcheck.ts';

const aff = readFileSync(new URL('../node_modules/dictionary-en/index.aff', import.meta.url), 'utf8');
const dic = readFileSync(new URL('../node_modules/dictionary-en/index.dic', import.meta.url), 'utf8');

function checker(customWords: readonly string[] = []) {
  return createSpellChecker(aff, dic, customWords);
}

test('tokenizes letter and apostrophe words with their ranges', () => {
  const text = "It's a well-known cat's paw, isn’t it? mp3 42 XYZQ";
  const words = tokenizeWords(text);
  assert.deepEqual(
    words.map((word) => [word.word, word.start, word.end]),
    [
      ["It's", 0, 4],
      ['a', 5, 6],
      ['well', 7, 11],
      ['known', 12, 17],
      ["cat's", 18, 23],
      ['paw', 24, 27],
      ['isn’t', 29, 34],
      ['it', 35, 37],
      ['mp3', 39, 42],
      ['XYZQ', 46, 50],
    ],
  );
});

test('flags misspelled words and skips digits and single letters', () => {
  const spell = checker();
  const text = 'The quick brwn fox x 123mp jumps over teh lazy dog.';
  const flagged = findMisspelled(text, spell).map((item) => item.word);
  assert.deepEqual(flagged, ['brwn', 'teh']);
  assert.equal(findMisspelled('', spell).length, 0);
  assert.equal(findMisspelled('I am fine, aren’t I?', spell).length, 0);
});

test('accepts dictionary words, contractions, and possessives', () => {
  const spell = checker();
  assert.equal(spell.correct('Observatory'), true);
  assert.equal(spell.correct("isn't"), true);
  assert.equal(spell.correct('isn’t'), true);
  assert.equal(spell.correct("cat's"), true);
  assert.equal(spell.correct('brwn'), false);
});

test('returns ranked suggestions capped at five, with the likely correction first', () => {
  const spell = checker();
  const teh = spell.suggest('teh');
  assert.ok(teh.length > 0 && teh.length <= 5);
  assert.equal(teh[0], 'the');
  assert.equal(spell.suggest('recieve')[0], 'receive');
  assert.equal(spell.suggest('Teh')[0], 'The');
  assert.equal(spell.suggest('TEH')[0], 'THE');
  assert.equal(spell.suggest('the').length, 0);
});

test('custom words match case-insensitively and can be added later', () => {
  const spell = checker();
  assert.equal(spell.correct('Draftline'), false);
  assert.equal(findMisspelled('Draftline', spell).length, 1);
  spell.addWord('Draftline');
  assert.equal(spell.correct('Draftline'), true);
  assert.equal(spell.correct('draftline'), true);
  assert.equal(spell.correct('DRAFTLINE'), true);
  assert.equal(spell.correct("Draftline's"), true);
  assert.equal(spell.correct('draftlines'), false);
  assert.equal(findMisspelled("Welcome to Draftline's studio.", spell).length, 0);
  const preset = checker(['Bellwether']);
  assert.equal(preset.correct('bellwether'), true);
});

test('replaces exactly one word range and reports the caret after it', () => {
  const text = 'I saw teh cat and teh dog.';
  const result = replaceWordAt(text, { start: 6, end: 9 }, 'the');
  assert.equal(result.text, 'I saw the cat and teh dog.');
  assert.equal(result.caret, 9);
});

test('finds the misspelled word at a caret position', () => {
  const text = 'The brwn fox';
  const ranges = findMisspelled(text, checker());
  assert.equal(ranges.length, 1);
  assert.equal(wordAtCaret(ranges, 4)?.word, 'brwn');
  assert.equal(wordAtCaret(ranges, 6)?.word, 'brwn');
  assert.equal(wordAtCaret(ranges, 8)?.word, 'brwn');
  assert.equal(wordAtCaret(ranges, 2), null);
  assert.equal(wordAtCaret(ranges, 9), null);
});
