import { produce } from 'immer';
import {
  addBlock,
  addEvent,
  addNote,
  addPerson,
  addPlace,
  addSection,
  createProject,
  linkEvent,
  linkPerson,
  linkPlace,
  updateBlockText,
  updateEvent,
  updateNote,
  updatePerson,
  updatePlace,
  updateSection,
} from './project.ts';
import type { BlockType, Project } from './types.ts';

/** A hand-built sample so someone can feel every tool before writing their own story. */
export function createSampleProject(): Project {
  const base = createProject({
    title: 'The Glass Observatory',
    author: 'Draftline',
    format: 'novel',
    goalWords: 25000,
    now: '2026-12-29T09:00:00.000Z',
  });

  return produce(base, (draft) => {
    const first = draft.sections[0];
    const firstId = first.id;
    updateSection(
      draft,
      firstId,
      {
        title: 'Chapter 1 · The Signal',
        synopsis: 'Mara arrives at Bellwether Station and sees a light that should not exist.',
        status: 'draft',
      },
      '2026-12-29T09:02:00.000Z',
    );
    const firstBlocks: BlockType[] = ['paragraph', 'paragraph', 'paragraph'];
    const firstTexts = [
      'The last train to Bellwether left before dawn, carrying three passengers and a storm that had not been forecast.',
      'Mara Venn watched the rain write its short, urgent messages across the window. She had promised herself she was done with impossible things. Yet here she was, holding a ticket to a town that did not appear on any map.',
      'On the ridge above the station, the glass observatory caught the moon and held it. For one breath, she was certain the light had turned to look at her.',
    ];
    setupSection(draft, firstId, first.blocks[0].id, firstBlocks, firstTexts, firstId, '2026-12-29T09:08:00.000Z');

    const second = addSection(draft, {
      title: 'Chapter 2 · The Storm',
      synopsis: 'Mara and Elias shelter in the observatory while the storm tests the glass.',
      status: 'revised',
      at: '2026-12-29T09:10:00.000Z',
    });
    const secondId = second.id;
    setupSection(
      draft,
      secondId,
      second.blocks[0].id,
      ['paragraph', 'paragraph', 'quote', 'paragraph'],
      [
        'Inside, the observatory smelled of cold metal and old paper. Elias Orr was already there, sleeves rolled, arranging brass lenses by a light that came from nowhere.',
        '“You shouldn’t have come,” he said, without turning around. “It always starts with a signal, and it always ends with someone staying behind.”',
        '“A map is a promise that the ground will hold.” — from the Bellwether field notes',
        'Somewhere above them, a bell that had been silent for forty years began to ring.',
      ],
      secondId,
      '2026-12-29T09:22:00.000Z',
    );

    const third = addSection(draft, {
      title: 'Chapter 3 · What the Glass Remembers',
      synopsis: 'The observatory reveals what it has been keeping.',
      status: 'idea',
      at: '2026-12-29T09:30:00.000Z',
    });
    const thirdId = third.id;
    setupSection(
      draft,
      thirdId,
      third.blocks[0].id,
      ['paragraph', 'paragraph'],
      [
        'The lenses turned by themselves, one after another, until the whole room pointed at a single point above the ridge.',
        'Mara pressed her palm to the glass. It was warm.',
      ],
      thirdId,
      '2026-12-29T09:34:00.000Z',
    );

    const fourth = addSection(draft, {
      title: 'Interlude · Field Notes',
      synopsis: 'Fragments for the next pass. A place to try a different shape.',
      status: 'idea',
      at: '2026-12-29T09:36:00.000Z',
    });
    const fourthId = fourth.id;
    setupSection(
      draft,
      fourthId,
      fourth.blocks[0].id,
      ['heading', 'verse', 'quote'],
      [
        'Rules of the glass',
        'It remembers every storm.\nIt answers only at night.\nIt never shows the same sky twice.',
        '“Write the part you are afraid of first.”',
      ],
      fourthId,
      '2026-12-29T09:40:00.000Z',
    );

    const mara = addPerson(draft, 'Mara Venn', 'Protagonist', 'A cartographer who no longer trusts maps. Practical, watchful, drawn to places that are missing from the page.');
    linkPerson(draft, mara.id, firstId);
    linkPerson(draft, mara.id, secondId);
    linkPerson(draft, mara.id, thirdId);

    const elias = addPerson(draft, 'Elias Orr', 'Keeper of the observatory', 'Patient and evasive. He knows what the glass remembers, and what it costs to ask.');
    linkPerson(draft, elias.id, secondId);
    linkPerson(draft, elias.id, thirdId);

    const observatory = addPlace(draft, 'The Glass Observatory', 'Ridge landmark', 'A ring of brass lenses under a cracked dome. It points at a star that is not in any catalogue.');
    linkPlace(draft, observatory.id, firstId);
    linkPlace(draft, observatory.id, secondId);
    linkPlace(draft, observatory.id, thirdId);

    const station = addPlace(draft, 'Bellwether Station', 'Last stop on the line', 'One platform, one lamp, and a timetable that changes when nobody is looking.');
    linkPlace(draft, station.id, firstId);
    linkPlace(draft, station.id, secondId);

    const arrival = addEvent(draft, 'Arrival at Bellwether', 'Day 1 · Dusk', 'The last train stops. Mara sees the light on the ridge for the first time.');
    linkEvent(draft, arrival.id, firstId);

    const storm = addEvent(draft, 'The storm closes the line', 'Day 1 · Night', 'No train will leave before morning. Mara and Elias are trapped together.');
    linkEvent(draft, storm.id, secondId);

    const bell = addEvent(draft, 'The bell rings', 'Day 1 · Late night', 'A sound the town has not heard in forty years.');
    linkEvent(draft, bell.id, secondId);

    const rules = addNote(draft, 'Rules of the glass', '1. It remembers every storm.\n2. It answers only at night.\n3. It never shows the same sky twice.\n4. Someone always stays behind.');
    updateNote(draft, rules.id, {}, '2026-12-29T09:42:00.000Z');
    addNote(draft, 'Questions for the next chapter', 'Why did Mara stop trusting maps?\nWhat did Elias see the last time the bell rang?\nWhat is on the other side of the ridge?');

    updatePerson(draft, mara.id, {});
    updatePlace(draft, observatory.id, {});
    updateEvent(draft, arrival.id, {});
  });
}

function setupSection(
  draft: Project,
  sectionId: string,
  firstBlockId: string,
  types: BlockType[],
  texts: string[],
  _sectionId: string,
  at: string,
): void {
  let previousId = firstBlockId;
  types.forEach((type, index) => {
    if (index === 0) {
      const section = draft.sections.find((item) => item.id === sectionId);
      if (section) {
        const block = section.blocks.find((item) => item.id === firstBlockId);
        if (block && block.type !== type) {
          // The first paragraph of a novel-style sample can become a heading or verse.
          block.type = type;
        }
      }
    } else {
      const block = addBlock(draft, sectionId, previousId, type, at);
      previousId = block.id;
    }
    updateBlockText(draft, sectionId, previousId, texts[index] ?? '', at);
  });
}
