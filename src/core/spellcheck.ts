import nspell from 'nspell';

export interface WordRange {
  word: string;
  start: number;
  end: number;
}

export interface SpellChecker {
  correct(word: string): boolean;
  suggest(word: string): string[];
  addWord(word: string): void;
}

const WORD_PATTERN = /[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*(?:['’][A-Za-z0-9]+)*/g;
const MAX_SUGGESTIONS = 5;

/** A compact frequency boost so ordinary words beat obscure near-matches. */
const COMMON_WORDS = new Set(
  (
    'the be to of and a in that have i it for not on with he as you do at this but his by from they we ' +
    'say her she or an will my one all would there their what so up out if about who get which go me ' +
    'when make can like time no just him know take people into year your good some could them see ' +
    'other than then now look only come its over think also back after use two how our work first ' +
    'well way even new want because any these give day most us is was are were been has had did does ' +
    'doing done should may might must shall very much many more less here where why while before during ' +
    'between under again once off down through each few both own same too such'
  ).split(' '),
);

function normalizeApostrophe(word: string): string {
  return word.replace(/’/g, "'");
}

function hasDigit(word: string): boolean {
  return /[0-9]/.test(word);
}

function damerauLevenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const grid: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
  for (let i = 0; i < rows; i += 1) grid[i][0] = i;
  for (let j = 0; j < cols; j += 1) grid[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(
        grid[i - 1][j] + 1,
        grid[i][j - 1] + 1,
        grid[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, grid[i - 2][j - 2] + 1);
      }
      grid[i][j] = value;
    }
  }
  return grid[a.length][b.length];
}

function matchCase(original: string, suggestion: string): string {
  const lowerOriginal = original.toLowerCase();
  if (original === lowerOriginal) return suggestion;
  if (original.length > 1 && original === original.toUpperCase()) return suggestion.toUpperCase();
  if (original[0] === original[0].toUpperCase()) {
    return suggestion[0].toUpperCase() + suggestion.slice(1);
  }
  return suggestion;
}

export function tokenizeWords(text: string): WordRange[] {
  const words: WordRange[] = [];
  WORD_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = WORD_PATTERN.exec(text);
  while (match) {
    words.push({ word: match[0], start: match.index, end: match.index + match[0].length });
    match = WORD_PATTERN.exec(text);
  }
  return words;
}

export function createSpellChecker(
  aff: string,
  dic: string,
  customWords: readonly string[] = [],
): SpellChecker {
  const dictionary = nspell(aff, dic);
  const custom = new Set<string>();
  const cache = new Map<string, string[]>();

  const registerCustom = (word: string) => {
    const cleaned = normalizeApostrophe(word).trim();
    if (!cleaned) return;
    const lower = cleaned.toLowerCase();
    if (custom.has(lower)) return;
    custom.add(lower);
    dictionary.add(lower);
    const title = lower[0].toUpperCase() + lower.slice(1);
    if (title !== lower) dictionary.add(title);
    cache.clear();
  };

  const isCustom = (word: string): boolean => {
    const lower = word.toLowerCase();
    if (custom.has(lower)) return true;
    if (lower.endsWith("'s") && custom.has(lower.slice(0, -2))) return true;
    return false;
  };

  for (const word of customWords) registerCustom(word);

  const correct = (word: string): boolean => {
    const normalized = normalizeApostrophe(word);
    if (!normalized) return true;
    if (isCustom(normalized)) return true;
    return dictionary.correct(normalized);
  };

  const suggest = (word: string): string[] => {
    const normalized = normalizeApostrophe(word);
    if (normalized.length <= 1 || hasDigit(normalized) || correct(normalized)) return [];
    const cached = cache.get(normalized);
    if (cached) return cached;

    const seen = new Set<string>();
    const lowerWord = normalized.toLowerCase();
    const ranked = dictionary
      .suggest(normalized)
      .map((candidate, index) => ({ candidate, index }))
      .filter(({ candidate }) => {
        const key = candidate.toLowerCase();
        if (key === lowerWord || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(({ candidate, index }) => {
        const lowerCandidate = candidate.toLowerCase();
        const distance = damerauLevenshtein(lowerWord, lowerCandidate);
        const score = distance - (COMMON_WORDS.has(lowerCandidate) ? 0.5 : 0);
        return { candidate, index, score };
      })
      .sort((a, b) => a.score - b.score || a.index - b.index)
      .slice(0, MAX_SUGGESTIONS)
      .map(({ candidate }) => matchCase(normalized, candidate));

    cache.set(normalized, ranked);
    return ranked;
  };

  return {
    correct,
    suggest,
    addWord: registerCustom,
  };
}

export function findMisspelled(text: string, checker: SpellChecker): WordRange[] {
  if (!text) return [];
  const flagged: WordRange[] = [];
  for (const range of tokenizeWords(text)) {
    const { word } = range;
    if (word.length <= 1 || hasDigit(word)) continue;
    if (!checker.correct(word)) flagged.push(range);
  }
  return flagged;
}

export function replaceWordAt(
  text: string,
  range: { start: number; end: number },
  replacement: string,
): { text: string; caret: number } {
  return {
    text: `${text.slice(0, range.start)}${replacement}${text.slice(range.end)}`,
    caret: range.start + replacement.length,
  };
}

export function wordAtCaret(ranges: readonly WordRange[], caret: number): WordRange | null {
  for (const range of ranges) {
    if (caret >= range.start && caret <= range.end) return range;
  }
  return null;
}
