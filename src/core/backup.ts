import { isBlockType, isFormatId } from './formats.ts';
import { makeId } from './project.ts';
import type {
  Block,
  Note,
  Person,
  Place,
  Project,
  Section,
  SectionStatus,
  TimelineEvent,
} from './types.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function invalid(): never {
  throw new Error('This is not a valid Draftline backup.');
}

/**
 * Wrap a project in an envelope so a backup is self-describing and can be
 * validated before it touches the library.
 */
export function serializeProjectBackup(project: Project): string {
  return JSON.stringify(
    {
      app: 'draftline',
      kind: 'project-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      project,
    },
    null,
    2,
  );
}

/**
 * Parse a `.draftline` backup into a fresh project. The import always gets a
 * new id so it can never overwrite a story already on the device.
 */
export function parseProjectBackup(raw: string): Project {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    invalid();
  }
  if (!isRecord(parsed)) invalid();
  const payload =
    isRecord(parsed) && parsed.kind === 'project-backup' && isRecord(parsed.project)
      ? parsed.project
      : parsed;
  if (!isRecord(payload) || !Array.isArray(payload.sections)) invalid();

  const now = new Date().toISOString();
  const sections: Section[] = payload.sections.map((value, index) => {
    if (!isRecord(value)) invalid();
    const blocks: Block[] = Array.isArray(value.blocks)
      ? value.blocks.map((blockValue) => {
          if (!isRecord(blockValue)) invalid();
          return {
            id: text(blockValue.id) || makeId('block'),
            type: isBlockType(blockValue.type) ? blockValue.type : 'paragraph',
            text: text(blockValue.text),
          };
        })
      : [];
    if (blocks.length === 0) blocks.push({ id: makeId('block'), type: 'paragraph', text: '' });
    const status: SectionStatus = ['idea', 'draft', 'revised', 'done'].includes(text(value.status))
      ? (value.status as SectionStatus)
      : 'draft';
    return {
      id: text(value.id) || makeId('section'),
      title: text(value.title, `Section ${index + 1}`),
      synopsis: text(value.synopsis),
      status,
      blocks,
      createdAt: text(value.createdAt, now),
      updatedAt: text(value.updatedAt, now),
    };
  });

  const people: Person[] = (Array.isArray(payload.people) ? payload.people : [])
    .filter(isRecord)
    .map((value) => ({
      id: text(value.id) || makeId('person'),
      name: text(value.name, 'Unnamed character'),
      role: text(value.role),
      description: text(value.description),
      sectionIds: stringArray(value.sectionIds),
    }));

  const places: Place[] = (Array.isArray(payload.places) ? payload.places : [])
    .filter(isRecord)
    .map((value) => ({
      id: text(value.id) || makeId('place'),
      name: text(value.name, 'Unnamed place'),
      kind: text(value.kind),
      description: text(value.description),
      sectionIds: stringArray(value.sectionIds),
    }));

  const events: TimelineEvent[] = (Array.isArray(payload.events) ? payload.events : [])
    .filter(isRecord)
    .map((value) => ({
      id: text(value.id) || makeId('event'),
      title: text(value.title, 'Untitled event'),
      when: text(value.when),
      description: text(value.description),
      sectionId: typeof value.sectionId === 'string' ? value.sectionId : null,
    }));

  const notes: Note[] = (Array.isArray(payload.notes) ? payload.notes : [])
    .filter(isRecord)
    .map((value) => ({
      id: text(value.id) || makeId('note'),
      title: text(value.title, 'Untitled note'),
      text: text(value.text),
      updatedAt: text(value.updatedAt, now),
    }));

  const goal = typeof payload.goalWords === 'number' && Number.isFinite(payload.goalWords)
    ? Math.max(0, Math.round(payload.goalWords))
    : 50000;

  return {
    id: makeId('project'),
    schemaVersion: 1,
    title: text(payload.title).trim() || 'Imported Story',
    author: text(payload.author),
    format: isFormatId(payload.format) ? payload.format : 'freeform',
    goalWords: goal,
    createdAt: text(payload.createdAt, now),
    updatedAt: now,
    sections,
    people,
    places,
    events,
    notes,
    snapshots: [],
  };
}
