import { FORMATS, nextBlockType } from './formats.ts';
import type {
  Block,
  BlockType,
  FormatId,
  Note,
  Person,
  Place,
  Project,
  Section,
  SectionStatus,
  Snapshot,
  SnapshotData,
  TimelineEvent,
} from './types.ts';

const MAX_SNAPSHOTS = 12;
let fallbackId = 0;

export function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  fallbackId += 1;
  return `${prefix}_${Date.now().toString(36)}_${fallbackId}`;
}

function stamp(at?: string): string {
  return at ?? new Date().toISOString();
}

function touch(project: Project, at?: string): void {
  project.updatedAt = stamp(at);
}

function newBlock(type: BlockType, text = ''): Block {
  return { id: makeId('block'), type, text };
}

function cloneBlocks(blocks: readonly Block[]): Block[] {
  return blocks.map((block) => ({ ...block }));
}

function cloneSections(sections: readonly Section[]): Section[] {
  return sections.map((section) => ({ ...section, blocks: cloneBlocks(section.blocks) }));
}

function clonePeople(people: readonly Person[]): Person[] {
  return people.map((person) => ({ ...person, sectionIds: [...person.sectionIds] }));
}

function clonePlaces(places: readonly Place[]): Place[] {
  return places.map((place) => ({ ...place, sectionIds: [...place.sectionIds] }));
}

function cloneEvents(events: readonly TimelineEvent[]): TimelineEvent[] {
  return events.map((event) => ({ ...event }));
}

function cloneNotes(notes: readonly Note[]): Note[] {
  return notes.map((note) => ({ ...note }));
}

function capture(project: Project): SnapshotData {
  return {
    title: project.title,
    author: project.author,
    format: project.format,
    goalWords: project.goalWords,
    sections: cloneSections(project.sections),
    people: clonePeople(project.people),
    places: clonePlaces(project.places),
    events: cloneEvents(project.events),
    notes: cloneNotes(project.notes),
  };
}

function findSection(project: Project, sectionId: string): Section | undefined {
  return project.sections.find((section) => section.id === sectionId);
}

function requireSection(project: Project, sectionId: string): Section {
  const section = findSection(project, sectionId);
  if (!section) throw new Error(`Section not found: ${sectionId}`);
  return section;
}

export interface CreateProjectInput {
  title: string;
  author?: string;
  format: FormatId;
  goalWords?: number;
  id?: string;
  now?: string;
}

export function createProject(input: CreateProjectInput): Project {
  const at = stamp(input.now);
  const format = input.format;
  const project: Project = {
    id: input.id ?? makeId('project'),
    schemaVersion: 1,
    title: input.title.trim() || 'Untitled Story',
    author: input.author?.trim() ?? '',
    format,
    goalWords: input.goalWords ?? 50000,
    createdAt: at,
    updatedAt: at,
    sections: [],
    people: [],
    places: [],
    events: [],
    notes: [],
    snapshots: [],
  };
  addSection(project, { at });
  return project;
}

export function updateProject(
  project: Project,
  patch: Partial<Pick<Project, 'title' | 'author' | 'goalWords'>>,
  at?: string,
): void {
  if (patch.title !== undefined) project.title = patch.title;
  if (patch.author !== undefined) project.author = patch.author;
  if (patch.goalWords !== undefined) {
    project.goalWords = Math.max(0, Math.round(patch.goalWords));
  }
  touch(project, at);
}

export interface AddSectionOptions {
  title?: string;
  afterId?: string;
  synopsis?: string;
  status?: SectionStatus;
  at?: string;
}

export function addSection(project: Project, options: AddSectionOptions = {}): Section {
  const at = stamp(options.at);
  const number = project.sections.length + 1;
  const section: Section = {
    id: makeId('section'),
    title: options.title?.trim() || `${FORMATS[project.format].sectionNoun} ${number}`,
    synopsis: options.synopsis ?? '',
    status: options.status ?? 'idea',
    blocks: [newBlock(FORMATS[project.format].firstBlock)],
    createdAt: at,
    updatedAt: at,
  };
  const afterIndex = options.afterId
    ? project.sections.findIndex((item) => item.id === options.afterId)
    : -1;
  if (afterIndex >= 0) project.sections.splice(afterIndex + 1, 0, section);
  else project.sections.push(section);
  touch(project, at);
  return section;
}

export function updateSection(
  project: Project,
  sectionId: string,
  patch: Partial<Pick<Section, 'title' | 'synopsis' | 'status'>>,
  at?: string,
): void {
  const section = findSection(project, sectionId);
  if (!section) return;
  if (patch.title !== undefined) section.title = patch.title;
  if (patch.synopsis !== undefined) section.synopsis = patch.synopsis;
  if (patch.status !== undefined) section.status = patch.status;
  section.updatedAt = stamp(at);
  touch(project, at);
}

export function moveSection(project: Project, sectionId: string, direction: -1 | 1): boolean {
  const index = project.sections.findIndex((section) => section.id === sectionId);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= project.sections.length) return false;
  const [section] = project.sections.splice(index, 1);
  project.sections.splice(next, 0, section);
  touch(project);
  return true;
}

export function reorderSection(project: Project, sectionId: string, toIndex: number): boolean {
  const index = project.sections.findIndex((section) => section.id === sectionId);
  if (index < 0) return false;
  const bounded = Math.max(0, Math.min(project.sections.length - 1, toIndex));
  if (bounded === index) return false;
  const [section] = project.sections.splice(index, 1);
  project.sections.splice(bounded, 0, section);
  touch(project);
  return true;
}

export function duplicateSection(project: Project, sectionId: string, at?: string): Section | null {
  const index = project.sections.findIndex((section) => section.id === sectionId);
  if (index < 0) return null;
  const source = project.sections[index];
  const when = stamp(at);
  const copy: Section = {
    ...source,
    id: makeId('section'),
    title: `${source.title} (copy)`,
    blocks: source.blocks.map((block) => ({ ...block, id: makeId('block') })),
    createdAt: when,
    updatedAt: when,
  };
  project.sections.splice(index + 1, 0, copy);
  touch(project, when);
  return copy;
}

export function deleteSection(project: Project, sectionId: string): boolean {
  const index = project.sections.findIndex((section) => section.id === sectionId);
  if (index < 0) return false;
  project.sections.splice(index, 1);
  for (const person of project.people) {
    person.sectionIds = person.sectionIds.filter((id) => id !== sectionId);
  }
  for (const place of project.places) {
    place.sectionIds = place.sectionIds.filter((id) => id !== sectionId);
  }
  for (const event of project.events) {
    if (event.sectionId === sectionId) event.sectionId = null;
  }
  touch(project);
  return true;
}

export function addBlock(
  project: Project,
  sectionId: string,
  afterBlockId?: string,
  type?: BlockType,
  at?: string,
): Block {
  const section = requireSection(project, sectionId);
  const afterIndex = afterBlockId ? section.blocks.findIndex((block) => block.id === afterBlockId) : -1;
  const previous = afterIndex >= 0 ? section.blocks[afterIndex] : undefined;
  const blockType = type ?? (previous ? nextBlockType(project.format, previous.type) : FORMATS[project.format].firstBlock);
  const block = newBlock(blockType);
  if (afterIndex >= 0) section.blocks.splice(afterIndex + 1, 0, block);
  else section.blocks.push(block);
  const when = stamp(at);
  section.updatedAt = when;
  touch(project, when);
  return block;
}

export function updateBlockText(
  project: Project,
  sectionId: string,
  blockId: string,
  text: string,
  at?: string,
): void {
  const section = findSection(project, sectionId);
  const block = section?.blocks.find((item) => item.id === blockId);
  if (!section || !block) return;
  block.text = text;
  const when = stamp(at);
  section.updatedAt = when;
  touch(project, when);
}

export function setBlockType(
  project: Project,
  sectionId: string,
  blockId: string,
  type: BlockType,
  at?: string,
): void {
  const section = findSection(project, sectionId);
  const block = section?.blocks.find((item) => item.id === blockId);
  if (!section || !block) return;
  block.type = type;
  section.updatedAt = stamp(at);
  touch(project, at);
}

export function removeBlock(project: Project, sectionId: string, blockId: string, at?: string): void {
  const section = findSection(project, sectionId);
  if (!section) return;
  const index = section.blocks.findIndex((block) => block.id === blockId);
  if (index < 0) return;
  if (section.blocks.length === 1) {
    section.blocks[0] = newBlock(FORMATS[project.format].firstBlock);
  } else {
    section.blocks.splice(index, 1);
  }
  section.updatedAt = stamp(at);
  touch(project, at);
}

export function mergeBlockWithPrevious(
  project: Project,
  sectionId: string,
  blockId: string,
  at?: string,
): string | null {
  const section = findSection(project, sectionId);
  if (!section) return null;
  const index = section.blocks.findIndex((block) => block.id === blockId);
  if (index <= 0) return null;
  const previous = section.blocks[index - 1];
  const current = section.blocks[index];
  previous.text += current.text;
  section.blocks.splice(index, 1);
  section.updatedAt = stamp(at);
  touch(project, at);
  return previous.id;
}

export function addPerson(project: Project, name = 'New character', role = '', description = ''): Person {
  const person: Person = {
    id: makeId('person'),
    name,
    role,
    description,
    sectionIds: [],
  };
  project.people.push(person);
  touch(project);
  return person;
}

export function updatePerson(
  project: Project,
  personId: string,
  patch: Partial<Pick<Person, 'name' | 'role' | 'description'>>,
): void {
  const person = project.people.find((item) => item.id === personId);
  if (!person) return;
  Object.assign(person, patch);
  touch(project);
}

export function linkPerson(project: Project, personId: string, sectionId: string, linked = true): void {
  const person = project.people.find((item) => item.id === personId);
  if (!person || (linked && !findSection(project, sectionId))) return;
  const exists = person.sectionIds.includes(sectionId);
  if (linked && !exists) person.sectionIds.push(sectionId);
  if (!linked && exists) person.sectionIds = person.sectionIds.filter((id) => id !== sectionId);
  touch(project);
}

export function deletePerson(project: Project, personId: string): void {
  project.people = project.people.filter((person) => person.id !== personId);
  touch(project);
}

export function addPlace(project: Project, name = 'New place', kind = '', description = ''): Place {
  const place: Place = {
    id: makeId('place'),
    name,
    kind,
    description,
    sectionIds: [],
  };
  project.places.push(place);
  touch(project);
  return place;
}

export function updatePlace(
  project: Project,
  placeId: string,
  patch: Partial<Pick<Place, 'name' | 'kind' | 'description'>>,
): void {
  const place = project.places.find((item) => item.id === placeId);
  if (!place) return;
  Object.assign(place, patch);
  touch(project);
}

export function linkPlace(project: Project, placeId: string, sectionId: string, linked = true): void {
  const place = project.places.find((item) => item.id === placeId);
  if (!place || (linked && !findSection(project, sectionId))) return;
  const exists = place.sectionIds.includes(sectionId);
  if (linked && !exists) place.sectionIds.push(sectionId);
  if (!linked && exists) place.sectionIds = place.sectionIds.filter((id) => id !== sectionId);
  touch(project);
}

export function deletePlace(project: Project, placeId: string): void {
  project.places = project.places.filter((place) => place.id !== placeId);
  touch(project);
}

export function addEvent(
  project: Project,
  title = 'New event',
  when = '',
  description = '',
): TimelineEvent {
  const event: TimelineEvent = {
    id: makeId('event'),
    title,
    when,
    description,
    sectionId: null,
  };
  project.events.push(event);
  touch(project);
  return event;
}

export function updateEvent(
  project: Project,
  eventId: string,
  patch: Partial<Pick<TimelineEvent, 'title' | 'when' | 'description'>>,
): void {
  const event = project.events.find((item) => item.id === eventId);
  if (!event) return;
  Object.assign(event, patch);
  touch(project);
}

export function linkEvent(project: Project, eventId: string, sectionId: string | null): void {
  const event = project.events.find((item) => item.id === eventId);
  if (!event) return;
  if (sectionId !== null && !findSection(project, sectionId)) return;
  event.sectionId = sectionId;
  touch(project);
}

export function moveEvent(project: Project, eventId: string, direction: -1 | 1): boolean {
  const index = project.events.findIndex((event) => event.id === eventId);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= project.events.length) return false;
  const [event] = project.events.splice(index, 1);
  project.events.splice(next, 0, event);
  touch(project);
  return true;
}

export function deleteEvent(project: Project, eventId: string): void {
  project.events = project.events.filter((event) => event.id !== eventId);
  touch(project);
}

export function addNote(project: Project, title = 'New note', text = '', at?: string): Note {
  const note: Note = {
    id: makeId('note'),
    title,
    text,
    updatedAt: stamp(at),
  };
  project.notes.push(note);
  touch(project, at);
  return note;
}

export function updateNote(
  project: Project,
  noteId: string,
  patch: Partial<Pick<Note, 'title' | 'text'>>,
  at?: string,
): void {
  const note = project.notes.find((item) => item.id === noteId);
  if (!note) return;
  Object.assign(note, patch);
  note.updatedAt = stamp(at);
  touch(project, at);
}

export function deleteNote(project: Project, noteId: string): void {
  project.notes = project.notes.filter((note) => note.id !== noteId);
  touch(project);
}

export function takeSnapshot(
  project: Project,
  reason: 'manual' | 'auto' = 'manual',
  at?: string,
  label?: string,
): Snapshot {
  const resolvedLabel =
    label?.trim() ||
    (reason === 'auto' ? 'Autosave' : `Snapshot ${project.snapshots.length + 1}`);
  const snapshot: Snapshot = {
    id: makeId('snap'),
    createdAt: stamp(at),
    label: resolvedLabel,
    reason,
    data: capture(project),
  };
  project.snapshots.push(snapshot);
  while (project.snapshots.length > MAX_SNAPSHOTS) project.snapshots.shift();
  return snapshot;
}

export function restoreSnapshot(project: Project, snapshotId: string, at?: string): boolean {
  const snapshot = project.snapshots.find((item) => item.id === snapshotId);
  if (!snapshot) return false;
  const when = stamp(at);
  takeSnapshot(project, 'manual', when, 'Before restore');
  project.title = snapshot.data.title;
  project.author = snapshot.data.author;
  project.format = snapshot.data.format;
  project.goalWords = snapshot.data.goalWords;
  project.sections = cloneSections(snapshot.data.sections);
  project.people = clonePeople(snapshot.data.people);
  project.places = clonePlaces(snapshot.data.places);
  project.events = cloneEvents(snapshot.data.events);
  project.notes = cloneNotes(snapshot.data.notes);
  project.updatedAt = when;
  return true;
}

export function deleteSnapshot(project: Project, snapshotId: string): void {
  project.snapshots = project.snapshots.filter((snapshot) => snapshot.id !== snapshotId);
}
