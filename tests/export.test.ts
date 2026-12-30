import test from 'node:test';
import assert from 'node:assert/strict';
import { produce } from 'immer';
import {
  addBlock,
  addSection,
  createProject,
  updateBlockText,
  updateProject,
  updateSection,
} from '../src/core/project.ts';
import {
  buildDocx,
  buildExport,
  buildMarkdown,
  buildPdf,
  buildPlainText,
  exportFileName,
} from '../src/core/export.ts';

function scriptProject() {
  let project = createProject({ title: 'Signal / Noise', author: 'Mira Hale', format: 'screenplay' });
  const sectionId = project.sections[0].id;
  let last = project.sections[0].blocks[0].id;
  project = produce(project, (draft) => {
    updateBlockText(draft, sectionId, last, 'int. bellwether station - night');
    const action = addBlock(draft, sectionId, last);
    updateBlockText(draft, sectionId, action.id, 'Rain taps the glass.');
    const character = addBlock(draft, sectionId, action.id, 'character');
    updateBlockText(draft, sectionId, character.id, 'Mara');
    const parenthetical = addBlock(draft, sectionId, character.id, 'parenthetical');
    updateBlockText(draft, sectionId, parenthetical.id, 'quietly');
    const dialogue = addBlock(draft, sectionId, parenthetical.id, 'dialogue');
    updateBlockText(draft, sectionId, dialogue.id, 'We should go.');
    const transition = addBlock(draft, sectionId, dialogue.id, 'transition');
    updateBlockText(draft, sectionId, transition.id, 'cut to:');
    last = transition.id;
  });
  return { project, sectionId, last };
}

function novelProject() {
  let project = createProject({ title: 'The Glass Observatory', author: 'Mira Hale', format: 'novel' });
  const sectionId = project.sections[0].id;
  const first = project.sections[0].blocks[0].id;
  project = produce(project, (draft) => {
    updateSection(draft, sectionId, { title: 'Chapter One' });
    updateBlockText(draft, sectionId, first, 'The last train left before dawn.');
    const heading = addBlock(draft, sectionId, first, 'heading');
    updateBlockText(draft, sectionId, heading.id, 'The Ridge');
    const quote = addBlock(draft, sectionId, heading.id, 'quote');
    updateBlockText(draft, sectionId, quote.id, 'A map is a promise.');
    const empty = addBlock(draft, sectionId, quote.id, 'paragraph');
    updateBlockText(draft, sectionId, empty.id, '   ');
    const second = addSection(draft, { title: 'Chapter Two' });
    updateBlockText(draft, second.id, second.blocks[0].id, 'Morning came slowly.');
    updateProject(draft, { goalWords: 60000 });
  });
  return project;
}

test('plain text lays out prose sections and script blocks cleanly', () => {
  const prose = buildPlainText(novelProject());
  assert.match(prose, /^THE GLASS OBSERVATORY\nby Mira Hale\n\n/);
  assert.ok(prose.includes('Chapter One'));
  assert.ok(prose.includes('    A map is a promise.'));
  assert.ok(prose.includes('Chapter Two\n\nMorning came slowly.'));
  assert.ok(!prose.includes('\n\n\n\n'));

  const script = buildPlainText(scriptProject().project);
  assert.match(script, /^SIGNAL \/ NOISE\nby Mira Hale\n\n/);
  assert.ok(script.includes('INT. BELLWETHER STATION - NIGHT'));
  assert.ok(script.includes('Rain taps the glass.'));
  assert.ok(script.includes('MARA'));
  assert.ok(script.includes('(quietly)'));
  assert.ok(script.includes('We should go.'));
  assert.ok(script.trimEnd().endsWith('CUT TO:'));
  assert.ok(!script.includes('Scene 1'));
});

test('markdown export keeps headings, quotes, blank-block removal, and script emphasis', () => {
  const markdown = buildMarkdown(novelProject());
  assert.match(markdown, /^# The Glass Observatory\n\n_by Mira Hale_\n/);
  assert.ok(markdown.includes('## Chapter One'));
  assert.ok(markdown.includes('### The Ridge'));
  assert.ok(markdown.includes('> A map is a promise.'));
  assert.ok(!markdown.includes('\n\n\n\n'));

  const script = buildMarkdown(scriptProject().project);
  assert.ok(script.includes('**INT. BELLWETHER STATION - NIGHT**'));
  assert.ok(script.includes('**MARA**'));
  assert.ok(script.includes('_(quietly)_'));
  assert.ok(script.includes('We should go.'));
});

test('file names are safe on every platform', () => {
  assert.equal(exportFileName({ title: 'Signal / Noise: Part 1?' }, 'pdf'), 'signal-noise-part-1.pdf');
  assert.equal(exportFileName({ title: '   ' }, 'docx'), 'untitled-story.docx');
  assert.equal(exportFileName({ title: '你好 世界' }, 'md'), '你好-世界.md');
  assert.ok(exportFileName({ title: 'x'.repeat(200) }, 'txt').length < 90);
});

test('DOCX export produces a real Office archive', async () => {
  const blob = await buildDocx(scriptProject().project);
  assert.ok(blob.size > 5000);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.equal(String.fromCharCode(bytes[0], bytes[1]), 'PK');
});

test('PDF exports produce a real PDF document for prose and screenplays', async () => {
  for (const project of [novelProject(), scriptProject().project]) {
    const blob = await buildPdf(project);
    assert.ok(blob.size > 1500);
    const head = new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()).slice(0, 5));
    assert.equal(head, '%PDF-');
  }
});

test('buildExport returns the matching blob, mime type, and filename', async () => {
  const project = novelProject();
  const text = await buildExport(project, 'text');
  assert.equal(text.mime, 'text/plain;charset=utf-8');
  assert.equal(text.filename, 'the-glass-observatory.txt');
  assert.match(await text.blob.text(), /The last train left before dawn/);

  const markdown = await buildExport(project, 'markdown');
  assert.equal(markdown.mime, 'text/markdown;charset=utf-8');
  assert.equal(markdown.filename, 'the-glass-observatory.md');

  const pdf = await buildExport(project, 'pdf');
  assert.equal(pdf.mime, 'application/pdf');
  const docx = await buildExport(project, 'docx');
  assert.equal(
    docx.mime,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  );
});
