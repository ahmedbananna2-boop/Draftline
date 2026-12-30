export type FormatId = 'novel' | 'screenplay' | 'stage' | 'comic' | 'game' | 'freeform';

export type BlockType =
  | 'paragraph'
  | 'heading'
  | 'quote'
  | 'verse'
  | 'scene-heading'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition'
  | 'act'
  | 'caption'
  | 'choice'
  | 'sfx';

export type BlockGroup = 'Prose' | 'Script';

export type SectionStatus = 'idea' | 'draft' | 'revised' | 'done';

export interface Block {
  id: string;
  type: BlockType;
  text: string;
}

export interface Section {
  id: string;
  title: string;
  synopsis: string;
  status: SectionStatus;
  blocks: Block[];
  createdAt: string;
  updatedAt: string;
}

export interface Person {
  id: string;
  name: string;
  role: string;
  description: string;
  sectionIds: string[];
}

export interface Place {
  id: string;
  name: string;
  kind: string;
  description: string;
  sectionIds: string[];
}

export interface TimelineEvent {
  id: string;
  title: string;
  when: string;
  description: string;
  sectionId: string | null;
}

export interface Note {
  id: string;
  title: string;
  text: string;
  updatedAt: string;
}

export interface SnapshotData {
  title: string;
  author: string;
  format: FormatId;
  goalWords: number;
  sections: Section[];
  people: Person[];
  places: Place[];
  events: TimelineEvent[];
  notes: Note[];
}

export interface Snapshot {
  id: string;
  createdAt: string;
  label: string;
  reason: 'manual' | 'auto';
  data: SnapshotData;
}

export interface Project extends SnapshotData {
  id: string;
  schemaVersion: 1;
  createdAt: string;
  updatedAt: string;
  snapshots: Snapshot[];
}

export type ThemeId = 'obsidian' | 'dusk' | 'paper';
export type EditorSize = 'comfortable' | 'large';
