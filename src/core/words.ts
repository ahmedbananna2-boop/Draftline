import type { Project, Section } from './types.ts';

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g;
const HAS_WORD = /[\p{L}\p{N}]/u;

/**
 * Counts words in a way that feels right for storytellers:
 * whitespace-delimited words (contractions stay whole), CJK characters counted
 * individually, and punctuation-only tokens ignored.
 */
export function countWords(text: string): number {
  if (!text || !text.trim()) return 0;
  let count = 0;
  for (const token of text.trim().split(/\s+/u)) {
    const cjk = token.match(CJK);
    if (cjk) count += cjk.length;
    const rest = token.replace(CJK, '');
    if (HAS_WORD.test(rest)) count += 1;
  }
  return count;
}

export function sectionWordCount(section: Section): number {
  return section.blocks.reduce((sum, block) => sum + countWords(block.text), 0);
}

export function projectWordCount(project: Pick<Project, 'sections'>): number {
  return project.sections.reduce((sum, section) => sum + sectionWordCount(section), 0);
}
