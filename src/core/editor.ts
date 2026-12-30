import type { BlockType, FormatId } from './types.ts';

/** Ctrl/Cmd + 1…9 on a keyboard. */
export const SHORTCUT_BLOCK_TYPES: readonly BlockType[] = [
  'paragraph',
  'scene-heading',
  'action',
  'character',
  'dialogue',
  'parenthetical',
  'transition',
  'heading',
  'quote',
];

export function blockTypeForKey(key: string): BlockType | null {
  const index = Number(key) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= SHORTCUT_BLOCK_TYPES.length) return null;
  return SHORTCUT_BLOCK_TYPES[index];
}

export function blockPlaceholder(type: BlockType, format: FormatId, isFirst: boolean): string {
  switch (type) {
    case 'paragraph':
      if (!isFirst) return '';
      return format === 'novel' || format === 'freeform' ? 'Begin your story…' : 'Start writing…';
    case 'heading':
      return 'Heading';
    case 'quote':
      return 'Quote or epigraph';
    case 'verse':
      return 'Verse';
    case 'scene-heading':
      return format === 'comic' ? 'PAGE / PANEL' : 'INT. LOCATION - DAY';
    case 'action':
      return format === 'stage' || format === 'comic'
        ? 'Describe what we see…'
        : 'Describe what happens…';
    case 'character':
      return 'CHARACTER';
    case 'parenthetical':
      return '(beat)';
    case 'dialogue':
      return 'Dialogue';
    case 'transition':
      return format === 'comic' ? 'NEXT PAGE' : 'CUT TO:';
    case 'act':
      return 'ACT I';
    case 'caption':
      return 'CAPTION';
    case 'choice':
      return 'Choice or branch…';
    case 'sfx':
      return 'SFX';
  }
}
