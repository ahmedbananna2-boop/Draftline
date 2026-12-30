#!/usr/bin/env node
// Generates Draftline launcher icons, splash screens, and desktop icons.
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg, initWasm } from '@resvg/resvg-wasm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RES = join(ROOT, 'android/app/src/main/res');
const BUILD = join(ROOT, 'build');
const WASM = join(ROOT, 'node_modules/@resvg/resvg-wasm/index_bg.wasm');

const FONT_CANDIDATES = [
  '/system/fonts/DroidSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
];
const MONO_CANDIDATES = [
  '/system/fonts/DroidSansMono.ttf',
  '/system/fonts/DroidSansMono-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
];

function findFont(candidates, name) {
  for (const candidate of candidates) if (existsSync(candidate)) return candidate;
  throw new Error(`Could not find ${name}. Edit FONT_CANDIDATES in scripts/generate-assets.mjs.`);
}

const P = {
  ink: '#07110d',
  bg: '#080b11',
  bgDeep: '#06080d',
  lime: '#d6ff6b',
  mint: '#4fe0c4',
  accent: '#b8f24a',
  text: '#e9eef7',
  muted: '#93a1b6',
  grid: '#b8f24a',
};

function tileDefs(id) {
  return `<linearGradient id="${id}" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
    <stop stop-color="${P.lime}"/>
    <stop offset="1" stop-color="${P.mint}"/>
  </linearGradient>`;
}

/** The Draftline mark: a rounded tile with a "D" monogram and signal dot. */
function mark(x, y, scale, gradientId) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <rect x="1" y="1" width="38" height="38" rx="11" fill="url(#${gradientId})"/>
    <path d="M11.5 12.5h8.7c5.2 0 8.8 3.2 8.8 7.5s-3.6 7.5-8.8 7.5h-8.7z" fill="none" stroke="${P.ink}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M11.5 20h9.5" stroke="${P.ink}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="29" cy="11.2" r="2.1" fill="${P.ink}"/>
  </g>`;
}

function legacyIconSvg(round) {
  const shape = round
    ? `<circle cx="54" cy="54" r="54" fill="url(#bg)"/><circle cx="54" cy="54" r="54" fill="url(#glow)"/>`
    : `<rect width="108" height="108" rx="24" fill="url(#bg)"/><rect width="108" height="108" rx="24" fill="url(#glow)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="108" height="108" viewBox="0 0 108 108">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#16212b"/>
        <stop offset="0.55" stop-color="#0d141c"/>
        <stop offset="1" stop-color="${P.bgDeep}"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.24" cy="0.1" r="0.95">
        <stop offset="0" stop-color="${P.accent}" stop-opacity="0.22"/>
        <stop offset="0.6" stop-color="${P.accent}" stop-opacity="0"/>
      </radialGradient>
      ${tileDefs('tile')}
    </defs>
    ${shape}
    ${mark(23.5, 23.5, 1.525, 'tile')}
  </svg>`;
}

function adaptiveForegroundSvg() {
  // Adaptive icon foreground: 108dp viewport, 66dp safe zone.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="108" height="108" viewBox="0 0 108 108">
    <defs>${tileDefs('tile')}</defs>
    ${mark(24, 24, 1.5, 'tile')}
  </svg>`;
}

function splashSvg(w, h) {
  const s = Math.min(w, h);
  const tile = s * 0.25;
  const gap = s * 0.065;
  const fontSize = s * 0.125;
  const taglineSize = Math.max(8, s * 0.025);
  const total = tile + gap + fontSize * 0.78 + taglineSize * 2.1;
  const top = (h - total) / 2;
  const cx = w / 2;
  const wordBaseline = top + tile + gap + fontSize * 0.76;
  const taglineBaseline = wordBaseline + taglineSize * 2.35;
  const scale = tile / 40;
  const gridStep = Math.max(28, s * 0.07);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <radialGradient id="bg" cx="14%" cy="0%" r="110%">
        <stop offset="0" stop-color="#131c24"/>
        <stop offset="0.55" stop-color="${P.bg}"/>
        <stop offset="1" stop-color="${P.bgDeep}"/>
      </radialGradient>
      <radialGradient id="glowA" cx="10%" cy="0%" r="60%">
        <stop offset="0" stop-color="${P.accent}" stop-opacity="0.15"/>
        <stop offset="1" stop-color="${P.accent}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glowB" cx="96%" cy="18%" r="55%">
        <stop offset="0" stop-color="#6ad7ff" stop-opacity="0.1"/>
        <stop offset="1" stop-color="#6ad7ff" stop-opacity="0"/>
      </radialGradient>
      <pattern id="grid" width="${gridStep}" height="${gridStep}" patternUnits="userSpaceOnUse">
        <path d="M ${gridStep} 0 L 0 0 0 ${gridStep}" fill="none" stroke="${P.grid}" stroke-opacity="0.045" stroke-width="1"/>
      </pattern>
      <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0.9"/>
        <stop offset="0.6" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <mask id="gridMask"><rect width="${w}" height="${h}" fill="url(#fade)"/></mask>
      ${tileDefs('tile')}
      <filter id="tileShadow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="${s * 0.025}" result="blur"/>
        <feColorMatrix in="blur" type="matrix" values="0 0 0 0 0.72 0 0 0 0 0.95 0 0 0 0 0.29 0 0 0 0.35 0"/>
        <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <rect width="${w}" height="${h}" fill="url(#glowA)"/>
    <rect width="${w}" height="${h}" fill="url(#glowB)"/>
    <rect width="${w}" height="${h}" fill="url(#grid)" mask="url(#gridMask)"/>
    <g filter="url(#tileShadow)">${mark(cx - tile / 2, top, scale, 'tile')}</g>
    <text x="${cx}" y="${wordBaseline}" text-anchor="middle" font-family="Droid Sans" font-weight="700" font-size="${fontSize}" letter-spacing="${-fontSize * 0.045}" fill="${P.text}">Draftline</text>
    <text x="${cx}" y="${taglineBaseline}" text-anchor="middle" font-family="Droid Sans Mono" font-weight="400" font-size="${taglineSize}" letter-spacing="${taglineSize * 0.2}" fill="${P.muted}" opacity="0.85">A LOCAL-FIRST STORY STUDIO</text>
  </svg>`;
}

function desktopIconSvg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#17232e"/>
        <stop offset="0.55" stop-color="#0c131b"/>
        <stop offset="1" stop-color="${P.bgDeep}"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.2" cy="0.06" r="0.9">
        <stop offset="0" stop-color="${P.accent}" stop-opacity="0.22"/>
        <stop offset="0.6" stop-color="${P.accent}" stop-opacity="0"/>
      </radialGradient>
      ${tileDefs('tile')}
    </defs>
    <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#bg)"/>
    <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#glow)"/>
    <rect x="18" y="18" width="476" height="476" rx="110" fill="none" stroke="#ffffff" stroke-opacity="0.08" stroke-width="4"/>
    ${mark(112, 112, 7.2, 'tile')}
  </svg>`;
}

function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + 16 * images.length;
  for (const { size, png } of images) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((image) => image.png)]);
}

async function renderPng(svg, width, fontBuffers) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: { fontBuffers, loadSystemFonts: false, defaultFontFamily: 'Droid Sans' },
  });
  return Buffer.from(resvg.render().asPng());
}

async function main() {
  await initWasm(readFileSync(WASM));
  const fontBuffers = [
    readFileSync(findFont(FONT_CANDIDATES, 'DroidSans-Bold.ttf')),
    readFileSync(findFont(MONO_CANDIDATES, 'DroidSansMono.ttf')),
  ];

  if (existsSync(join(RES, 'mipmap-mdpi'))) {
    const densities = [
      ['mdpi', 48, 108],
      ['hdpi', 72, 162],
      ['xhdpi', 96, 216],
      ['xxhdpi', 144, 324],
      ['xxxhdpi', 192, 432],
    ];
    for (const [density, iconPx, foregroundPx] of densities) {
      const dir = join(RES, `mipmap-${density}`);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'ic_launcher.png'), await renderPng(legacyIconSvg(false), iconPx, fontBuffers));
      await writeFile(join(dir, 'ic_launcher_round.png'), await renderPng(legacyIconSvg(true), iconPx, fontBuffers));
      await writeFile(
        join(dir, 'ic_launcher_foreground.png'),
        await renderPng(adaptiveForegroundSvg(), foregroundPx, fontBuffers),
      );
    }

    const splashTargets = [
      ['drawable/splash.png', 480, 320],
      ['drawable-land-mdpi/splash.png', 480, 320],
      ['drawable-land-hdpi/splash.png', 800, 480],
      ['drawable-land-xhdpi/splash.png', 1280, 720],
      ['drawable-land-xxhdpi/splash.png', 1600, 960],
      ['drawable-land-xxxhdpi/splash.png', 1920, 1280],
      ['drawable-port-mdpi/splash.png', 320, 480],
      ['drawable-port-hdpi/splash.png', 480, 800],
      ['drawable-port-xhdpi/splash.png', 720, 1280],
      ['drawable-port-xxhdpi/splash.png', 960, 1600],
      ['drawable-port-xxxhdpi/splash.png', 1280, 1920],
    ];
    for (const [relative, width, height] of splashTargets) {
      const target = join(RES, relative);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, await renderPng(splashSvg(width, height), width, fontBuffers));
    }

    const anydpi = join(RES, 'mipmap-anydpi-v26');
    await mkdir(anydpi, { recursive: true });
    const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
    await writeFile(join(anydpi, 'ic_launcher.xml'), adaptive);
    await writeFile(join(anydpi, 'ic_launcher_round.xml'), adaptive);
    await writeFile(
      join(RES, 'values/ic_launcher_background.xml'),
      `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0b1018</color>
</resources>
`,
    );
    console.log(`Generated Android launcher icons and ${splashTargets.length} splash screens.`);
  } else {
    console.warn('android/ not found — skipped Android launcher assets.');
  }

  await mkdir(BUILD, { recursive: true });
  const png512 = await renderPng(desktopIconSvg(512), 512, fontBuffers);
  await writeFile(join(BUILD, 'icon.png'), png512);
  await writeFile(join(BUILD, 'icon.svg'), desktopIconSvg(512));
  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoImages = [];
  for (const size of icoSizes) {
    icoImages.push({
      size,
      png: await renderPng(desktopIconSvg(size), size, fontBuffers),
    });
  }
  await writeFile(join(BUILD, 'icon.ico'), buildIco(icoImages));
  console.log('Generated build/icon.png, build/icon.ico, and build/icon.svg.');
}

await main();
