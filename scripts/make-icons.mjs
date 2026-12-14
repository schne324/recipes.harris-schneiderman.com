// Renders the PWA icons in public/icons from the brand colours. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const BG = '#b03a17';
const FG = '#fff8f0';
const glyph = (size, fontSize, y) =>
  `<text x="${size / 2}" y="${y}" font-family="Georgia,'DejaVu Serif',serif" font-weight="900" font-size="${fontSize}" text-anchor="middle" fill="${FG}">H</text>`;

// "any" icons: rounded square. "maskable": full-bleed, glyph inside the central 80% safe zone.
const rounded = (s) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${s / 4}" fill="${BG}"/>${glyph(s, s * 0.625, s * 0.72)}</svg>`;
const full = (s, glyphScale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" fill="${BG}"/>${glyph(s, s * 0.625 * glyphScale, s * (0.5 + 0.22 * glyphScale))}</svg>`;

const out = [
  ['icon-192.png', rounded(192)],
  ['icon-512.png', rounded(512)],
  ['icon-maskable-512.png', full(512, 0.75)],
  ['apple-touch-icon.png', full(180, 0.9)], // iOS applies its own rounding
];
for (const [name, svg] of out) {
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), await sharp(Buffer.from(svg)).png().toBuffer());
}
console.log('icons written');
