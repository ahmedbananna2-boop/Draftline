import {
  AlignmentType,
  Document,
  PageBreak,
  Packer,
  Paragraph,
  TextRun,
  convertInchesToTwip,
} from 'docx';
import { jsPDF } from 'jspdf';
import { isScriptBlock } from './formats.ts';
import type { Block, FormatId, Project, Section } from './types.ts';

export type ExportKind = 'pdf' | 'docx' | 'markdown' | 'text';

export const EXPORT_MIME: Record<ExportKind, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  markdown: 'text/markdown;charset=utf-8',
  text: 'text/plain;charset=utf-8',
};

export const EXPORT_EXT: Record<ExportKind, string> = {
  pdf: 'pdf',
  docx: 'docx',
  markdown: 'md',
  text: 'txt',
};

const SCRIPT_COLUMN = 60;

function showsSectionTitle(format: FormatId): boolean {
  return format === 'novel' || format === 'freeform';
}

function contentBlocks(section: Section): Block[] {
  return section.blocks.filter((block) => block.text.trim().length > 0);
}

function wrapParenthetical(text: string): string {
  const trimmed = text.trim();
  return trimmed.startsWith('(') && trimmed.endsWith(')') ? trimmed : `(${trimmed})`;
}

function indent(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((line) => pad + line)
    .join('\n');
}

export function exportFileName(project: Pick<Project, 'title'>, extension: string): string {
  const slug = project.title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return `${slug || 'untitled-story'}.${extension}`;
}

export function buildPlainText(project: Project): string {
  const lines: string[] = [];
  const blank = () => {
    if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
  };
  const write = (text: string) => {
    for (const line of text.replace(/\r\n/g, '\n').split('\n')) lines.push(line);
  };

  lines.push(project.title.trim().toUpperCase() || 'UNTITLED STORY');
  if (project.author.trim()) lines.push(`by ${project.author.trim()}`);
  lines.push('');

  for (const section of project.sections) {
    if (showsSectionTitle(project.format) && section.title.trim()) {
      blank();
      lines.push(section.title.trim());
      blank();
    }
    const blocks = contentBlocks(section);
    blocks.forEach((block, index) => {
      const next = blocks[index + 1];
      const text = block.text.replace(/\r\n/g, '\n').trimEnd();
      switch (block.type) {
        case 'heading':
          blank();
          write(text);
          blank();
          break;
        case 'paragraph':
          write(text);
          blank();
          break;
        case 'quote':
        case 'verse':
          blank();
          write(indent(text, 4));
          blank();
          break;
        case 'scene-heading':
          blank();
          write(text.toUpperCase());
          blank();
          break;
        case 'act':
          blank();
          write(text.toUpperCase());
          blank();
          break;
        case 'action':
        case 'caption':
          write(text);
          blank();
          break;
        case 'character':
          blank();
          write(indent(text.toUpperCase(), 22));
          if (!next || (next.type !== 'parenthetical' && next.type !== 'dialogue')) blank();
          break;
        case 'parenthetical':
          write(indent(wrapParenthetical(text), 18));
          if (!next || next.type !== 'dialogue') blank();
          break;
        case 'dialogue':
          write(indent(text, 12));
          blank();
          break;
        case 'transition':
          blank();
          write(text.toUpperCase().padStart(SCRIPT_COLUMN));
          blank();
          break;
        case 'choice':
          write(`CHOICE: ${text}`);
          blank();
          break;
        case 'sfx':
          write(`SFX: ${text.toUpperCase()}`);
          blank();
          break;
      }
    });
  }

  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

export function buildMarkdown(project: Project): string {
  const out: string[] = [`# ${project.title.trim() || 'Untitled Story'}`, ''];
  if (project.author.trim()) {
    out.push(`_by ${project.author.trim()}_`, '');
  }

  for (const section of project.sections) {
    if (showsSectionTitle(project.format) && section.title.trim()) {
      out.push(`## ${section.title.trim()}`, '');
    }
    for (const block of contentBlocks(section)) {
      const text = block.text.replace(/\r\n/g, '\n').trim();
      switch (block.type) {
        case 'heading':
          out.push(`### ${text}`, '');
          break;
        case 'quote':
          out.push(
            text
              .split('\n')
              .map((line) => `> ${line}`)
              .join('\n'),
            '',
          );
          break;
        case 'verse':
          out.push(
            text
              .split('\n')
              .map((line) => `> ${line}`)
              .join('  \n'),
            '',
          );
          break;
        case 'scene-heading':
          out.push(`**${text.toUpperCase()}**`, '');
          break;
        case 'act':
          out.push(`## ${text.toUpperCase()}`, '');
          break;
        case 'character':
          out.push(`**${text.toUpperCase()}**`, '');
          break;
        case 'parenthetical':
          out.push(`_${wrapParenthetical(text)}_`, '');
          break;
        case 'transition':
          out.push(`**${text.toUpperCase()}**`, '');
          break;
        case 'choice':
          out.push(`- **Choice:** ${text}`, '');
          break;
        case 'sfx':
          out.push(`**SFX:** ${text.toUpperCase()}`, '');
          break;
        case 'caption':
          out.push(`> ${text}`, '');
          break;
        case 'paragraph':
        case 'action':
        case 'dialogue':
          out.push(text, '');
          break;
      }
    }
  }

  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

function docxRuns(
  text: string,
  options: { font: string; size: number; bold?: boolean; italics?: boolean },
): TextRun[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return lines.map(
    (line, index) =>
      new TextRun({
        text: line,
        font: options.font,
        size: options.size,
        bold: options.bold,
        italics: options.italics,
        break: index > 0 ? 1 : undefined,
      }),
  );
}

function docxBlock(block: Block, format: FormatId): Paragraph {
  const scriptFont = 'Courier New';
  const proseFont = 'Georgia';
  const text = block.text.replace(/\r\n/g, '\n').trim();
  const scriptMode = isScriptBlock(block.type) && (format === 'screenplay' || format === 'stage' || format === 'comic' || format === 'game');

  if (scriptMode) {
    switch (block.type) {
      case 'scene-heading':
        return new Paragraph({
          children: docxRuns(text.toUpperCase(), { font: scriptFont, size: 24, bold: true }),
          spacing: { before: 240, after: 120 },
        });
      case 'act':
        return new Paragraph({
          alignment: AlignmentType.CENTER,
          children: docxRuns(text.toUpperCase(), { font: scriptFont, size: 24, bold: true }),
          spacing: { before: 240, after: 160 },
        });
      case 'character':
        return new Paragraph({
          indent: { left: convertInchesToTwip(2.5) },
          children: docxRuns(text.toUpperCase(), { font: scriptFont, size: 24 }),
          spacing: { before: 120, after: 0 },
        });
      case 'parenthetical':
        return new Paragraph({
          indent: { left: convertInchesToTwip(2), right: convertInchesToTwip(2.2) },
          children: docxRuns(wrapParenthetical(text), { font: scriptFont, size: 24 }),
          spacing: { after: 0 },
        });
      case 'dialogue':
        return new Paragraph({
          indent: { left: convertInchesToTwip(1), right: convertInchesToTwip(1.2) },
          children: docxRuns(text, { font: scriptFont, size: 24 }),
          spacing: { after: 120 },
        });
      case 'transition':
        return new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: docxRuns(text.toUpperCase(), { font: scriptFont, size: 24 }),
          spacing: { before: 120, after: 120 },
        });
      case 'sfx':
        return new Paragraph({
          children: docxRuns(`SFX: ${text.toUpperCase()}`, { font: scriptFont, size: 24, bold: true }),
          spacing: { after: 120 },
        });
      case 'choice':
        return new Paragraph({
          indent: { left: convertInchesToTwip(0.5) },
          children: docxRuns(`CHOICE: ${text}`, { font: scriptFont, size: 24, bold: true }),
          spacing: { after: 120 },
        });
      case 'caption':
        return new Paragraph({
          children: docxRuns(text, { font: scriptFont, size: 24, italics: true }),
          spacing: { after: 120 },
        });
      case 'action':
      default:
        return new Paragraph({
          children: docxRuns(text, { font: scriptFont, size: 24 }),
          spacing: { after: 120 },
        });
    }
  }

  switch (block.type) {
    case 'heading':
      return new Paragraph({
        children: docxRuns(text, { font: proseFont, size: 28, bold: true }),
        spacing: { before: 200, after: 100 },
      });
    case 'quote':
      return new Paragraph({
        indent: { left: 360, right: 360 },
        children: docxRuns(text, { font: proseFont, size: 24, italics: true }),
        spacing: { after: 160 },
      });
    case 'verse':
      return new Paragraph({
        indent: { left: 360 },
        children: docxRuns(text, { font: scriptFont, size: 22 }),
        spacing: { after: 160, line: 300 },
      });
    default:
      return new Paragraph({
        children: docxRuns(text, { font: proseFont, size: 24 }),
        spacing: { after: 160, line: 360 },
      });
  }
}

export async function buildDocx(project: Project): Promise<Blob> {
  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 3600, after: 240 },
      children: docxRuns(project.title.trim() || 'Untitled Story', {
        font: 'Georgia',
        size: 56,
        bold: true,
      }),
    }),
  ];
  if (project.author.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: docxRuns(`by ${project.author.trim()}`, { font: 'Georgia', size: 26, italics: true }),
      }),
    );
  }
  children.push(new Paragraph({ children: [new PageBreak()] }));

  const scriptFormat = ['screenplay', 'stage', 'comic', 'game'].includes(project.format);
  let firstProseSection = true;
  for (const section of project.sections) {
    if (showsSectionTitle(project.format) && section.title.trim()) {
      children.push(
        new Paragraph({
          pageBreakBefore: !firstProseSection,
          spacing: { after: 200 },
          children: docxRuns(section.title.trim(), { font: 'Georgia', size: 32, bold: true }),
        }),
      );
      firstProseSection = false;
    }
    for (const block of contentBlocks(section)) {
      children.push(docxBlock(block, project.format));
    }
  }

  const doc = new Document({
    creator: 'Draftline',
    title: project.title.trim() || 'Untitled Story',
    description: 'Written in Draftline',
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440,
              bottom: 1440,
              left: scriptFormat ? 1440 : 1440,
              right: scriptFormat ? 1080 : 1440,
            },
          },
        },
        children,
      },
    ],
  });
  return Packer.toBlob(doc);
}

interface PdfCursor {
  doc: jsPDF;
  y: number;
  top: number;
  bottom: number;
}

function pdfNewPage(cursor: PdfCursor): void {
  cursor.doc.addPage();
  cursor.y = cursor.top;
}

function pdfEnsure(cursor: PdfCursor, height: number): void {
  if (cursor.y + height > cursor.bottom) pdfNewPage(cursor);
}

function pdfSpace(cursor: PdfCursor, amount: number): void {
  cursor.y += amount;
}

function pdfWrapped(
  cursor: PdfCursor,
  text: string,
  options: {
    x: number;
    maxWidth: number;
    lineHeight: number;
    after?: number;
    align?: 'left' | 'right' | 'center';
  },
): void {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  for (const paragraph of paragraphs) {
    const wrapped = cursor.doc.splitTextToSize(paragraph, options.maxWidth) as string[];
    for (const line of wrapped) {
      pdfEnsure(cursor, options.lineHeight);
      let x = options.x;
      if (options.align === 'right') x = options.x + options.maxWidth;
      if (options.align === 'center') x = options.x + options.maxWidth / 2;
      cursor.doc.text(line, x, cursor.y, { align: options.align ?? 'left' });
      cursor.y += options.lineHeight;
    }
  }
  cursor.y += options.after ?? 0;
}

function pdfScriptBlock(cursor: PdfCursor, block: Block): void {
  const { doc } = cursor;
  const left = 90;
  const printWidth = 612 - left - 72;
  const text = block.text.replace(/\r\n/g, '\n').trim();

  switch (block.type) {
    case 'scene-heading':
      pdfSpace(cursor, 8);
      doc.setFont('courier', 'bold');
      doc.setFontSize(12);
      pdfWrapped(cursor, text.toUpperCase(), { x: left, maxWidth: printWidth, lineHeight: 14, after: 8 });
      break;
    case 'act':
      pdfSpace(cursor, 10);
      doc.setFont('courier', 'bold');
      doc.setFontSize(12);
      pdfWrapped(cursor, text.toUpperCase(), { x: left, maxWidth: printWidth, lineHeight: 14, after: 12, align: 'center' });
      break;
    case 'character':
      pdfSpace(cursor, 8);
      doc.setFont('courier', 'normal');
      doc.setFontSize(12);
      pdfWrapped(cursor, text.toUpperCase(), { x: left + 84, maxWidth: 240, lineHeight: 14, after: 0 });
      break;
    case 'parenthetical':
      doc.setFont('courier', 'normal');
      doc.setFontSize(12);
      pdfWrapped(cursor, wrapParenthetical(text), { x: left + 68, maxWidth: 280, lineHeight: 14, after: 0 });
      break;
    case 'dialogue':
      doc.setFont('courier', 'normal');
      doc.setFontSize(12);
      pdfWrapped(cursor, text, { x: left + 38, maxWidth: printWidth - 76, lineHeight: 14, after: 8 });
      break;
    case 'transition':
      pdfSpace(cursor, 6);
      doc.setFont('courier', 'normal');
      doc.setFontSize(12);
      pdfWrapped(cursor, text.toUpperCase(), { x: left, maxWidth: printWidth, lineHeight: 14, after: 8, align: 'right' });
      break;
    case 'sfx':
      doc.setFont('courier', 'bold');
      doc.setFontSize(12);
      pdfWrapped(cursor, `SFX: ${text.toUpperCase()}`, { x: left, maxWidth: printWidth, lineHeight: 14, after: 8 });
      break;
    case 'choice':
      doc.setFont('courier', 'normal');
      doc.setFontSize(12);
      pdfWrapped(cursor, `CHOICE: ${text}`, { x: left + 24, maxWidth: printWidth - 24, lineHeight: 14, after: 8 });
      break;
    case 'caption':
      doc.setFont('courier', 'italic');
      doc.setFontSize(12);
      pdfWrapped(cursor, text, { x: left, maxWidth: printWidth, lineHeight: 14, after: 8 });
      break;
    case 'action':
    default:
      doc.setFont('courier', 'normal');
      doc.setFontSize(12);
      pdfWrapped(cursor, text, { x: left, maxWidth: printWidth, lineHeight: 14, after: 8 });
      break;
  }
}

function pdfProseBlock(cursor: PdfCursor, block: Block): void {
  const { doc } = cursor;
  const left = 72;
  const width = 612 - left * 2;

  switch (block.type) {
    case 'heading':
      pdfSpace(cursor, 8);
      doc.setFont('times', 'bold');
      doc.setFontSize(14);
      pdfWrapped(cursor, block.text.trim(), { x: left, maxWidth: width, lineHeight: 20, after: 8 });
      break;
    case 'quote':
      doc.setFont('times', 'italic');
      doc.setFontSize(12);
      pdfWrapped(cursor, block.text.trim(), { x: left + 24, maxWidth: width - 48, lineHeight: 18, after: 10 });
      break;
    case 'verse':
      doc.setFont('courier', 'normal');
      doc.setFontSize(11);
      pdfWrapped(cursor, block.text.trim(), { x: left + 24, maxWidth: width - 48, lineHeight: 16, after: 10 });
      break;
    case 'scene-heading':
      doc.setFont('times', 'bold');
      doc.setFontSize(12);
      pdfWrapped(cursor, block.text.trim().toUpperCase(), { x: left, maxWidth: width, lineHeight: 18, after: 10 });
      break;
    default:
      doc.setFont('times', 'normal');
      doc.setFontSize(12);
      pdfWrapped(cursor, block.text.trim(), { x: left, maxWidth: width, lineHeight: 18, after: 10 });
      break;
  }
}

export async function buildPdf(project: Project): Promise<Blob> {
  const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
  const pageWidth = 612;
  const pageHeight = 792;

  // Title page
  doc.setFont('times', 'bold');
  doc.setFontSize(28);
  const titleLines = doc.splitTextToSize(project.title.trim() || 'Untitled Story', 440) as string[];
  let titleY = 280;
  for (const line of titleLines) {
    doc.text(line, pageWidth / 2, titleY, { align: 'center' });
    titleY += 34;
  }
  if (project.author.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(90, 100, 115);
    doc.text(`by ${project.author.trim()}`, pageWidth / 2, titleY + 18, { align: 'center' });
    doc.setTextColor(0, 0, 0);
  }

  doc.addPage();
  const cursor: PdfCursor = { doc, y: 84, top: 84, bottom: pageHeight - 72 };
  const prose = showsSectionTitle(project.format);
  let proseFirst = true;

  for (const section of project.sections) {
    if (prose && section.title.trim()) {
      if (!proseFirst) {
        pdfNewPage(cursor);
      }
      doc.setFont('times', 'bold');
      doc.setFontSize(18);
      pdfWrapped(cursor, section.title.trim(), { x: 72, maxWidth: 612 - 144, lineHeight: 24, after: 14 });
      proseFirst = false;
    }
    for (const block of contentBlocks(section)) {
      if (prose) pdfProseBlock(cursor, block);
      else pdfScriptBlock(cursor, block);
    }
  }

  const pages = doc.getNumberOfPages();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(120, 130, 145);
  for (let page = 2; page <= pages; page += 1) {
    doc.setPage(page);
    doc.text(String(page - 1), pageWidth / 2, pageHeight - 36, { align: 'center' });
  }
  doc.setTextColor(0, 0, 0);

  return doc.output('blob');
}

export async function buildExport(
  project: Project,
  kind: ExportKind,
): Promise<{ blob: Blob; filename: string; mime: string }> {
  let blob: Blob;
  if (kind === 'pdf') blob = await buildPdf(project);
  else if (kind === 'docx') blob = await buildDocx(project);
  else if (kind === 'markdown') {
    blob = new Blob([buildMarkdown(project)], { type: EXPORT_MIME.markdown });
  } else {
    blob = new Blob([buildPlainText(project)], { type: EXPORT_MIME.text });
  }
  return {
    blob,
    filename: exportFileName(project, EXPORT_EXT[kind]),
    mime: EXPORT_MIME[kind],
  };
}
