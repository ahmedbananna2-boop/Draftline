#!/usr/bin/env node
// Builds the lazy-loaded dictionary module from the installed English Hunspell
// dictionary. Run after upgrading dictionary-en.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = join(root, 'node_modules', 'dictionary-en');
const outDir = join(root, 'src', 'assets', 'spell');

const aff = await readFile(join(sourceDir, 'index.aff'), 'utf8');
const dic = await readFile(join(sourceDir, 'index.dic'), 'utf8');
const banner =
  '// Generated from dictionary-en (MIT AND BSD) by scripts/generate-spell-dictionary.mjs. Do not edit.\n';

await mkdir(outDir, { recursive: true });
await writeFile(
  join(outDir, 'en-dictionary.ts'),
  `${banner}export const aff = ${JSON.stringify(aff)};\nexport const dic = ${JSON.stringify(dic)};\n`,
);
console.log(`Wrote ${outDir}/en-dictionary.ts`);
