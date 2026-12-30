import { BLOCK_META } from './formats.ts';
import { SHORTCUT_BLOCK_TYPES } from './editor.ts';
import type { BlockType } from './types.ts';

export type ShortcutCategory = 'Writing' | 'Editing' | 'Studio';
export type ShortcutScope = 'editor' | 'app';
export type ShortcutId =
  | 'new-block'
  | 'line-break'
  | 'merge-block'
  | 'next-block-style'
  | 'prev-block-style'
  | 'move-block-up'
  | 'move-block-down'
  | `style-${BlockType}`
  | 'spell-suggest'
  | 'undo'
  | 'redo'
  | 'save'
  | 'palette'
  | 'export'
  | 'focus'
  | 'view-write'
  | 'view-outline'
  | 'view-story'
  | 'view-timeline'
  | 'view-notes'
  | 'shortcuts'
  | 'cancel';

export interface ShortcutDefinition {
  id: ShortcutId;
  category: ShortcutCategory;
  label: string;
  defaultBinding: string;
  scope: ShortcutScope;
}

export type ShortcutOverrides = Partial<Record<ShortcutId, string>>;
export type ResolvedShortcuts = Record<ShortcutId, string>;

export interface ShortcutEventLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

export type ShortcutValidation =
  | { ok: true }
  | {
      ok: false;
      reason: 'invalid' | 'conflict' | 'typing';
      message: string;
      conflictId?: ShortcutId;
    };

export const SHORTCUT_CATEGORIES: readonly ShortcutCategory[] = ['Writing', 'Editing', 'Studio'];

const WRITING_BASE: ShortcutDefinition[] = [
  {
    id: 'new-block',
    category: 'Writing',
    label: 'Start a new block',
    defaultBinding: 'Enter',
    scope: 'editor',
  },
  {
    id: 'line-break',
    category: 'Writing',
    label: 'Line break inside the same block',
    defaultBinding: 'Shift+Enter',
    scope: 'editor',
  },
  {
    id: 'merge-block',
    category: 'Writing',
    label: 'At block start, merge with the block above',
    defaultBinding: 'Backspace',
    scope: 'editor',
  },
  {
    id: 'next-block-style',
    category: 'Writing',
    label: 'Next block style',
    defaultBinding: 'Tab',
    scope: 'editor',
  },
  {
    id: 'prev-block-style',
    category: 'Writing',
    label: 'Previous block style',
    defaultBinding: 'Shift+Tab',
    scope: 'editor',
  },
  {
    id: 'move-block-up',
    category: 'Writing',
    label: 'Move to the block above',
    defaultBinding: 'ArrowUp',
    scope: 'editor',
  },
  {
    id: 'move-block-down',
    category: 'Writing',
    label: 'Move to the block below',
    defaultBinding: 'ArrowDown',
    scope: 'editor',
  },
];

const BLOCK_STYLE_SHORTCUTS: ShortcutDefinition[] = SHORTCUT_BLOCK_TYPES.map((type, index) => ({
  id: `style-${type}` as const,
  category: 'Writing',
  label: `Set block: ${BLOCK_META[type].label}`,
  defaultBinding: `Mod+Digit${index + 1}`,
  scope: 'editor',
}));

const REST: ShortcutDefinition[] = [
  {
    id: 'spell-suggest',
    category: 'Writing',
    label: 'Suggest spelling at cursor',
    defaultBinding: 'Mod+Shift+Period',
    scope: 'app',
  },
  {
    id: 'undo',
    category: 'Editing',
    label: 'Undo',
    defaultBinding: 'Mod+KeyZ',
    scope: 'app',
  },
  {
    id: 'redo',
    category: 'Editing',
    label: 'Redo',
    defaultBinding: 'Mod+Shift+KeyZ',
    scope: 'app',
  },
  {
    id: 'save',
    category: 'Editing',
    label: 'Save everything now',
    defaultBinding: 'Mod+KeyS',
    scope: 'app',
  },
  {
    id: 'palette',
    category: 'Studio',
    label: 'Open the command palette',
    defaultBinding: 'Mod+KeyK',
    scope: 'app',
  },
  {
    id: 'export',
    category: 'Studio',
    label: 'Export the open story',
    defaultBinding: 'Mod+KeyE',
    scope: 'app',
  },
  {
    id: 'focus',
    category: 'Studio',
    label: 'Toggle Focus mode',
    defaultBinding: 'Mod+Shift+KeyF',
    scope: 'app',
  },
  {
    id: 'view-write',
    category: 'Studio',
    label: 'Go to Write',
    defaultBinding: 'Alt+Digit1',
    scope: 'app',
  },
  {
    id: 'view-outline',
    category: 'Studio',
    label: 'Go to Outline',
    defaultBinding: 'Alt+Digit2',
    scope: 'app',
  },
  {
    id: 'view-story',
    category: 'Studio',
    label: 'Go to Story',
    defaultBinding: 'Alt+Digit3',
    scope: 'app',
  },
  {
    id: 'view-timeline',
    category: 'Studio',
    label: 'Go to Timeline',
    defaultBinding: 'Alt+Digit4',
    scope: 'app',
  },
  {
    id: 'view-notes',
    category: 'Studio',
    label: 'Go to Notes',
    defaultBinding: 'Alt+Digit5',
    scope: 'app',
  },
  {
    id: 'shortcuts',
    category: 'Studio',
    label: 'Show this shortcut sheet',
    defaultBinding: '?',
    scope: 'app',
  },
  {
    id: 'cancel',
    category: 'Studio',
    label: 'Leave Focus mode or close the open panel',
    defaultBinding: 'Escape',
    scope: 'app',
  },
];

export const SHORTCUTS: readonly ShortcutDefinition[] = [
  ...WRITING_BASE,
  ...BLOCK_STYLE_SHORTCUTS,
  ...REST,
];

const SHORTCUT_BY_ID = Object.fromEntries(
  SHORTCUTS.map((shortcut) => [shortcut.id, shortcut]),
) as Record<ShortcutId, ShortcutDefinition>;

const MODIFIER_ORDER = ['Mod', 'Alt', 'Shift'] as const;
type Modifier = (typeof MODIFIER_ORDER)[number];

const PURE_MODIFIER_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'AltGraph',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Fn',
  'OS',
]);

const SPECIAL_KEYS = [
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Insert',
] as const;

const SPECIAL_KEYS_SET = new Set<string>(SPECIAL_KEYS);

const SHIFTABLE_SPECIAL_KEYS = new Set<string>([
  ...SPECIAL_KEYS,
  ...Array.from({ length: 12 }, (_, index) => `F${index + 1}`),
]);

const CODE_TOKENS = new Set([
  'Period',
  'Comma',
  'Slash',
  'Semicolon',
  'Quote',
  'BracketLeft',
  'BracketRight',
  'Backslash',
  'Minus',
  'Equal',
  'Backquote',
  'IntlBackslash',
]);

const NUMPAD_TOKEN = /^Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter|Comma)$/;
const FUNCTION_TOKEN = /^F(?:[1-9]|1[0-2])$/;
const LETTER_CODE = /^Key[A-Z]$/;
const DIGIT_CODE = /^Digit[0-9]$/;

const PUNCTUATION_TO_CODE: Record<string, string> = {
  '.': 'Period',
  ',': 'Comma',
  '/': 'Slash',
  ';': 'Semicolon',
  "'": 'Quote',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  '-': 'Minus',
  '=': 'Equal',
  '`': 'Backquote',
  '?': 'Slash',
  '>': 'Period',
  '<': 'Comma',
  ':': 'Semicolon',
  '"': 'Quote',
  '{': 'BracketLeft',
  '}': 'BracketRight',
  '|': 'Backslash',
  '_': 'Minus',
  '+': 'Equal',
  '~': 'Backquote',
  '!': 'Digit1',
  '@': 'Digit2',
  '#': 'Digit3',
  '$': 'Digit4',
  '%': 'Digit5',
  '^': 'Digit6',
  '&': 'Digit7',
  '*': 'Digit8',
  '(': 'Digit9',
  ')': 'Digit0',
};

const TOKEN_LABELS: Record<string, string> = {
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Escape: 'Esc',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Insert: 'Insert',
  Space: 'Space',
  Period: '.',
  Comma: ',',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  IntlBackslash: '\\',
};

interface ParsedBinding {
  mods: Modifier[];
  token: string;
}

function normalizeSpecialKey(key: string): string | null {
  if (!key || key === 'Unidentified' || key === 'Dead') return null;
  if (key === 'Esc') return 'Escape';
  if (key === 'Up') return 'ArrowUp';
  if (key === 'Down') return 'ArrowDown';
  if (key === 'Left') return 'ArrowLeft';
  if (key === 'Right') return 'ArrowRight';
  if (SPECIAL_KEYS_SET.has(key) || FUNCTION_TOKEN.test(key)) return key;
  return null;
}

function isTokenAllowed(token: string, mods: readonly Modifier[]): boolean {
  if (token.length === 1) {
    if (/\s/.test(token)) return false;
    // Shift is baked into the character itself for printable keys.
    if (mods.includes('Shift')) return false;
    return true;
  }
  const hasCommandModifier = mods.includes('Mod') || mods.includes('Alt');
  const isCodeToken =
    LETTER_CODE.test(token) ||
    DIGIT_CODE.test(token) ||
    CODE_TOKENS.has(token) ||
    NUMPAD_TOKEN.test(token);
  if (isCodeToken) {
    if (!hasCommandModifier) return false;
    return true;
  }
  if (token === 'Space') {
    return hasCommandModifier || mods.length === 0;
  }
  if (FUNCTION_TOKEN.test(token) || SPECIAL_KEYS_SET.has(token)) {
    if (!hasCommandModifier && mods.includes('Shift')) {
      return SHIFTABLE_SPECIAL_KEYS.has(token);
    }
    return true;
  }
  return false;
}

function parseBinding(binding: string): ParsedBinding | null {
  if (!binding) return null;
  if (binding.length === 1) {
    if (/\s/.test(binding)) return null;
    return { mods: [], token: binding };
  }
  const parts = binding.split('+');
  if (parts.some((part) => part.length === 0)) return null;
  if (parts.length === 1) {
    return isTokenAllowed(parts[0], []) ? { mods: [], token: parts[0] } : null;
  }
  const mods: Modifier[] = [];
  let index = 0;
  while (index < parts.length && (parts[index] === 'Mod' || parts[index] === 'Alt' || parts[index] === 'Shift')) {
    mods.push(parts[index] as Modifier);
    index += 1;
  }
  if (index !== parts.length - 1) return null;
  const token = parts[parts.length - 1];
  if (new Set(mods).size !== mods.length) return null;
  const canonicalMods = MODIFIER_ORDER.filter((mod) => mods.includes(mod));
  if (mods.join('+') !== canonicalMods.join('+')) return null;
  if (!isTokenAllowed(token, mods)) return null;
  return { mods, token };
}

export function isValidBinding(binding: string): boolean {
  return parseBinding(binding) !== null;
}

function physicalTokenFromEvent(event: ShortcutEventLike): string | null {
  const code = event.code;
  if (code) {
    if (
      LETTER_CODE.test(code) ||
      DIGIT_CODE.test(code) ||
      CODE_TOKENS.has(code) ||
      NUMPAD_TOKEN.test(code) ||
      FUNCTION_TOKEN.test(code) ||
      code === 'Space' ||
      SPECIAL_KEYS_SET.has(code) ||
      SHIFTABLE_SPECIAL_KEYS.has(code)
    ) {
      return code;
    }
  }
  const { key } = event;
  if (key === ' ') return 'Space';
  if (key.length === 1) {
    if (/[a-zA-Z]/.test(key)) return `Key${key.toUpperCase()}`;
    if (/[0-9]/.test(key)) return `Digit${key}`;
    return PUNCTUATION_TO_CODE[key] ?? key;
  }
  return normalizeSpecialKey(key);
}

function buildBinding(mods: readonly Modifier[], token: string): string {
  return [...mods, token].join('+');
}

/** Canonical shortcut string for a keyboard event, or null for lone modifier presses. */
export function bindingFromEvent(event: ShortcutEventLike): string | null {
  const { key } = event;
  if (!key || PURE_MODIFIER_KEYS.has(key)) return null;
  const mod = Boolean(event.ctrlKey || event.metaKey);
  const alt = Boolean(event.altKey);
  const shift = Boolean(event.shiftKey);

  if (mod || alt) {
    const token = physicalTokenFromEvent(event);
    if (!token) return null;
    const mods: Modifier[] = [];
    if (mod) mods.push('Mod');
    if (alt) mods.push('Alt');
    if (shift) mods.push('Shift');
    return buildBinding(mods, token);
  }

  // Shift is part of the produced character for printable keys ('?' etc.); keep it for control keys.
  if (key.length === 1) {
    if (key === ' ') return 'Space';
    return key;
  }
  const token = normalizeSpecialKey(key) ?? (/^[A-Za-z][A-Za-z0-9]*$/.test(key) ? key : null);
  if (!token) return null;
  const mods: Modifier[] = [];
  if (shift) mods.push('Shift');
  return buildBinding(mods, token);
}

export function matchesBinding(binding: string, event: ShortcutEventLike): boolean {
  return bindingFromEvent(event) === binding;
}

export function hasModifier(binding: string): boolean {
  return (parseBinding(binding)?.mods.length ?? 0) > 0;
}

/** True for printable key bindings that produce text (must not fire while typing). */
export function isCharacterBinding(binding: string): boolean {
  const parsed = parseBinding(binding);
  if (!parsed) return false;
  if (parsed.mods.includes('Mod') || parsed.mods.includes('Alt')) return false;
  return parsed.token === 'Space' || parsed.token.length === 1;
}

export function getShortcutDefinition(id: ShortcutId): ShortcutDefinition {
  return SHORTCUT_BY_ID[id];
}

function tokenLabel(token: string): string {
  if (LETTER_CODE.test(token)) return token.slice(3);
  if (DIGIT_CODE.test(token)) return token.slice(5);
  const numpad = /^Numpad(.*)$/.exec(token);
  if (numpad) return `Num ${numpad[1] || ''}`.trim();
  if (TOKEN_LABELS[token]) return TOKEN_LABELS[token];
  return token;
}

export function formatShortcutParts(binding: string): string[] {
  const parsed = parseBinding(binding);
  if (!parsed) return [binding];
  const parts: string[] = [];
  for (const mod of parsed.mods) {
    if (mod === 'Mod') parts.push('Ctrl/⌘');
    else parts.push(mod);
  }
  parts.push(tokenLabel(parsed.token));
  return parts;
}

export function formatShortcutLabel(binding: string): string {
  return formatShortcutParts(binding).join(' + ');
}

export function resolveShortcuts(overrides: ShortcutOverrides): ResolvedShortcuts {
  const resolved = {} as ResolvedShortcuts;
  for (const shortcut of SHORTCUTS) {
    const candidate = overrides[shortcut.id];
    resolved[shortcut.id] =
      typeof candidate === 'string' && candidate !== shortcut.defaultBinding && isValidBinding(candidate)
        ? candidate
        : shortcut.defaultBinding;
  }
  return resolved;
}

function validateShortcutBasics(id: ShortcutId, binding: string): ShortcutValidation {
  if (!isValidBinding(binding)) {
    return { ok: false, reason: 'invalid', message: 'That key combination cannot be used.' };
  }
  const definition = SHORTCUT_BY_ID[id];
  if (definition.scope === 'editor' && isCharacterBinding(binding)) {
    return {
      ok: false,
      reason: 'typing',
      message: 'Use Ctrl/⌘, Alt, or a control key like Enter so typing stays possible.',
    };
  }
  return { ok: true };
}

export function validateShortcutBinding(
  id: ShortcutId,
  binding: string,
  overrides: ShortcutOverrides,
): ShortcutValidation {
  const basics = validateShortcutBasics(id, binding);
  if (!basics.ok) return basics;
  const resolved = resolveShortcuts(overrides);
  const conflict = SHORTCUTS.find(
    (shortcut) => shortcut.id !== id && resolved[shortcut.id] === binding,
  );
  if (conflict) {
    return {
      ok: false,
      reason: 'conflict',
      message: `Already used by “${conflict.label}”.`,
      conflictId: conflict.id,
    };
  }
  return { ok: true };
}

export function setShortcutOverride(
  overrides: ShortcutOverrides,
  id: ShortcutId,
  binding: string,
): ShortcutOverrides {
  const next: ShortcutOverrides = { ...overrides };
  if (binding === SHORTCUT_BY_ID[id].defaultBinding) delete next[id];
  else next[id] = binding;
  return next;
}

export function resetShortcutOverride(overrides: ShortcutOverrides, id: ShortcutId): ShortcutOverrides {
  const next: ShortcutOverrides = { ...overrides };
  delete next[id];
  return next;
}

export function parseShortcutOverrides(raw: string | null): ShortcutOverrides {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

  const record = parsed as Record<string, unknown>;
  const candidates = new Map<ShortcutId, string>();
  for (const shortcut of SHORTCUTS) {
    const value = record[shortcut.id];
    if (
      typeof value === 'string' &&
      value !== shortcut.defaultBinding &&
      validateShortcutBasics(shortcut.id, value).ok
    ) {
      candidates.set(shortcut.id, value);
    }
  }

  const accepted: ShortcutOverrides = {};
  let changed = true;
  while (changed) {
    changed = false;
    for (const shortcut of SHORTCUTS) {
      const candidate = candidates.get(shortcut.id);
      if (!candidate || accepted[shortcut.id] === candidate) continue;
      if (validateShortcutBinding(shortcut.id, candidate, accepted).ok) {
        accepted[shortcut.id] = candidate;
        changed = true;
      }
    }
  }
  return accepted;
}
