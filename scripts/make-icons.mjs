// Renders the favicon and PWA icons from one shared glyph: a fork and a knife standing as the
// legs of an "H", joined by a red crossbar. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const BG = '#fbf5ec'; // cream, matches the manifest background
const INK = '#2b2420'; // warm near-black
const RED = '#b03a17'; // brand red

// Glyph drawn in a 73 x 100 box.
const GLYPH_W = 73;
const GLYPH_H = 100;
const glyph = `
  <rect x="14" y="48.7" width="43" height="9.3" fill="${RED}"/>
  <g fill="${INK}">
    <!-- fork: four tines, rounded head, tapering neck, flared handle -->
    <rect x="0" y="0" width="3.6" height="30" rx="1.8"/>
    <rect x="5.8" y="0" width="3.6" height="30" rx="1.8"/>
    <rect x="11.6" y="0" width="3.6" height="30" rx="1.8"/>
    <rect x="17.4" y="0" width="3.6" height="30" rx="1.8"/>
    <path d="M0 22H21V28C21 35 17.5 37.5 15.2 39.5C13.8 41 14.5 43 14.5 47L16 98Q16 100 14 100H7Q5 100 5 98L6.5 47C6.5 43 7.2 41 5.8 39.5C3.5 37.5 0 35 0 28Z"/>
    <!-- knife: curved blade, a gap at the bolster, then the handle -->
    <path transform="translate(56.6 0)" d="M0 0C9 4 16.4 22 16.4 50V56.4C14 56.4 12.5 57.2 11.5 58.2H0Z"/>
    <path transform="translate(56.6 0)" d="M0 63.6H9.8V98Q9.8 100 7.8 100H2Q0 100 0 98Z"/>
  </g>`;

// Place the glyph centred in a size x size square, glyphH units tall.
const placed = (size, glyphH) => {
  const k = glyphH / GLYPH_H;
  const x = (size - GLYPH_W * k) / 2;
  const y = (size - glyphH) / 2;
  return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(4)})">${glyph}</g>`;
};

const svg = (size, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`;

// "any" icons: rounded tile. "maskable"/apple: full-bleed, glyph inside the central safe zone.
const rounded = (s) => svg(s, `<rect width="${s}" height="${s}" rx="${s / 4}" fill="${BG}"/>${placed(s, s * 0.68)}`);
const full = (s, glyphScale) => svg(s, `<rect width="${s}" height="${s}" fill="${BG}"/>${placed(s, s * glyphScale)}`);

// Vector favicon: slightly larger glyph so it holds up at 16px.
writeFileSync(
  new URL('../public/favicon.svg', import.meta.url),
  svg(64, `<rect width="64" height="64" rx="14" fill="${BG}"/>${placed(64, 50)}`).replace(' width="64" height="64"', '') + '\n',
);

const out = [
  ['icon-192.png', rounded(192)],
  ['icon-512.png', rounded(512)],
  ['icon-maskable-512.png', full(512, 0.6)],
  ['apple-touch-icon.png', full(180, 0.68)], // iOS applies its own rounding
];
for (const [name, markup] of out) {
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), await sharp(Buffer.from(markup)).png().toBuffer());
}
console.log('icons written');
