import type { BlockGroup, BlockType, FormatId } from './types.ts';

export const FORMAT_IDS: readonly FormatId[] = [
  'novel',
  'screenplay',
  'stage',
  'comic',
  'game',
  'freeform',
];

export const BLOCK_TYPES: readonly BlockType[] = [
  'paragraph',
  'heading',
  'quote',
  'verse',
  'scene-heading',
  'action',
  'character',
  'parenthetical',
  'dialogue',
  'transition',
  'act',
  'caption',
  'choice',
  'sfx',
];

export const BLOCK_META: Record<BlockType, { label: string; group: BlockGroup; hint: string }> = {
  paragraph: { label: 'Paragraph', group: 'Prose', hint: 'Ordinary body text' },
  heading: { label: 'Heading', group: 'Prose', hint: 'A heading inside the section' },
  quote: { label: 'Quote', group: 'Prose', hint: 'Epigraph or quotation' },
  verse: { label: 'Verse', group: 'Prose', hint: 'Poetry or lyrics' },
  'scene-heading': { label: 'Scene heading', group: 'Script', hint: 'Slugline, panel, or page' },
  action: { label: 'Action', group: 'Script', hint: 'Stage direction or description' },
  character: { label: 'Character', group: 'Script', hint: 'Who is speaking' },
  parenthetical: { label: 'Parenthetical', group: 'Script', hint: 'A small direction inside dialogue' },
  dialogue: { label: 'Dialogue', group: 'Script', hint: 'Spoken lines' },
  transition: { label: 'Transition', group: 'Script', hint: 'Cut, fade, or page turn' },
  act: { label: 'Act / Scene', group: 'Script', hint: 'A large structural heading' },
  caption: { label: 'Caption', group: 'Script', hint: 'Narration or panel caption' },
  choice: { label: 'Choice', group: 'Script', hint: 'A branch or player choice' },
  sfx: { label: 'Sound / SFX', group: 'Script', hint: 'A sound cue' },
};

export const FORMAT_META: Record<
  FormatId,
  {
    id: FormatId;
    name: string;
    tagline: string;
    description: string;
    sectionNoun: string;
    firstBlock: BlockType;
    cycle: BlockType[];
    next: Partial<Record<BlockType, BlockType>>;
  }
> = {
  novel: {
    id: 'novel',
    name: 'Novel',
    tagline: 'Long-form prose',
    description: 'Chapters, scenes, and paragraphs with room to breathe.',
    sectionNoun: 'Chapter',
    firstBlock: 'paragraph',
    cycle: ['paragraph', 'heading', 'quote', 'verse'],
    next: { heading: 'paragraph', paragraph: 'paragraph', quote: 'paragraph', verse: 'verse' },
  },
  screenplay: {
    id: 'screenplay',
    name: 'Screenplay',
    tagline: 'Film & television',
    description: 'Sluglines, action, dialogue, and transitions that flow on Enter.',
    sectionNoun: 'Scene',
    firstBlock: 'scene-heading',
    cycle: ['scene-heading', 'action', 'character', 'parenthetical', 'dialogue', 'transition'],
    next: {
      'scene-heading': 'action',
      action: 'action',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'action',
      transition: 'scene-heading',
    },
  },
  stage: {
    id: 'stage',
    name: 'Stage play',
    tagline: 'Theatre & performance',
    description: 'Acts, scenes, stage directions, and spoken lines.',
    sectionNoun: 'Scene',
    firstBlock: 'scene-heading',
    cycle: ['act', 'scene-heading', 'action', 'character', 'parenthetical', 'dialogue'],
    next: {
      act: 'scene-heading',
      'scene-heading': 'action',
      action: 'action',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'action',
    },
  },
  comic: {
    id: 'comic',
    name: 'Comic script',
    tagline: 'Comics & graphic novels',
    description: 'Pages, panels, captions, dialogue, and sound effects.',
    sectionNoun: 'Page',
    firstBlock: 'scene-heading',
    cycle: ['scene-heading', 'caption', 'action', 'character', 'parenthetical', 'dialogue', 'sfx', 'transition'],
    next: {
      'scene-heading': 'caption',
      caption: 'action',
      action: 'character',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'action',
      sfx: 'action',
      transition: 'scene-heading',
    },
  },
  game: {
    id: 'game',
    name: 'Game story',
    tagline: 'Games & interactive fiction',
    description: 'Scenes, dialogue, and branches for playable stories.',
    sectionNoun: 'Scene',
    firstBlock: 'scene-heading',
    cycle: ['scene-heading', 'action', 'character', 'parenthetical', 'dialogue', 'choice', 'caption'],
    next: {
      'scene-heading': 'action',
      action: 'action',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'choice',
      choice: 'action',
      caption: 'action',
    },
  },
  freeform: {
    id: 'freeform',
    name: 'Freeform',
    tagline: 'Anything else',
    description: 'A blank shape for essays, poems, notes, and experiments.',
    sectionNoun: 'Section',
    firstBlock: 'paragraph',
    cycle: ['heading', 'paragraph', 'quote', 'verse'],
    next: { heading: 'paragraph', paragraph: 'paragraph', quote: 'paragraph', verse: 'paragraph' },
  },
};

export const FORMATS = FORMAT_META;

export function isFormatId(value: unknown): value is FormatId {
  return typeof value === 'string' && (FORMAT_IDS as readonly string[]).includes(value);
}

export function isBlockType(value: unknown): value is BlockType {
  return typeof value === 'string' && (BLOCK_TYPES as readonly string[]).includes(value);
}

export function blockLabel(type: BlockType): string {
  return BLOCK_META[type].label;
}

export function cycleBlockType(format: FormatId, current: BlockType, direction: 1 | -1): BlockType {
  const cycle = FORMATS[format].cycle;
  const index = cycle.indexOf(current);
  if (index === -1) return direction === 1 ? cycle[0] : cycle[cycle.length - 1];
  return cycle[(index + direction + cycle.length) % cycle.length];
}

export function nextBlockType(format: FormatId, current: BlockType): BlockType {
  const def = FORMATS[format];
  if (current in def.next) return def.next[current] ?? def.firstBlock;
  if (BLOCK_META[current].group === 'Prose') return 'paragraph';
  return def.firstBlock;
}

export function sectionTitleFor(format: FormatId, number: number): string {
  return `${FORMATS[format].sectionNoun} ${number}`;
}

export function isScriptBlock(type: BlockType): boolean {
  return BLOCK_META[type].group === 'Script';
}
