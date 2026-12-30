import { createSpellChecker, type SpellChecker } from '../core/spellcheck.ts';

export interface SpellSnapshot {
  ready: boolean;
  checker: SpellChecker | null;
  revision: number;
}

let checker: SpellChecker | null = null;
let loading: Promise<SpellChecker | null> | null = null;
let snapshot: SpellSnapshot = { ready: false, checker: null, revision: 0 };
const listeners = new Set<() => void>();
const ignoredWords = new Set<string>();
const appliedCustomWords = new Set<string>();
const spellSuggestHandlers = new Set<() => boolean>();

function emit(next: Partial<SpellSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

export function subscribeSpell(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSpellSnapshot(): SpellSnapshot {
  return snapshot;
}

/** Inject a checker (used by tests); production lazy-loads the bundled dictionary. */
export function setSpellChecker(next: SpellChecker | null): void {
  checker = next;
  appliedCustomWords.clear();
  emit({
    checker: next,
    ready: next !== null,
    revision: snapshot.revision + 1,
  });
}

async function loadDictionary(): Promise<SpellChecker | null> {
  if (loading) return loading;
  loading = (async () => {
    try {
      const { aff, dic } = await import('../assets/spell/en-dictionary.ts');
      const loaded = createSpellChecker(aff, dic);
      checker = loaded;
      emit({ checker: loaded, ready: true, revision: snapshot.revision + 1 });
      return loaded;
    } catch {
      loading = null;
      return null;
    }
  })();
  return loading;
}

/**
 * Lazily loads the dictionary once, then applies on-device custom words. Safe
 * to call from every writing surface — the load is shared.
 */
export async function prepareSpellcheck(customWords: readonly string[]): Promise<void> {
  let active = checker;
  if (!active) active = await loadDictionary();
  if (!active) return;

  let added = false;
  for (const word of customWords) {
    const trimmed = word.trim();
    const key = trimmed.toLowerCase();
    if (!key || appliedCustomWords.has(key)) continue;
    appliedCustomWords.add(key);
    active.addWord(trimmed);
    added = true;
  }
  if (added) emit({ checker: active, ready: true, revision: snapshot.revision + 1 });
}

export function ignoreWord(word: string): void {
  const key = word.trim().toLowerCase();
  if (!key || ignoredWords.has(key)) return;
  ignoredWords.add(key);
  emit({ revision: snapshot.revision + 1 });
}

export function isIgnoredWord(word: string): boolean {
  return ignoredWords.has(word.trim().toLowerCase());
}

/** Registers a focused writing surface that can open suggestions at its caret. */
export function registerSpellSuggest(handler: () => boolean): () => void {
  spellSuggestHandlers.add(handler);
  return () => {
    spellSuggestHandlers.delete(handler);
  };
}

/** Asks the focused writing surface to open suggestions; true when one did. */
export function requestSpellSuggest(): boolean {
  let opened = false;
  for (const handler of spellSuggestHandlers) {
    if (handler()) opened = true;
  }
  return opened;
}
