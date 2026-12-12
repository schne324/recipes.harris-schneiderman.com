/**
 * Quantities as written in recipe files: 1 | 0.5 | "1/2" | "1 1/2" | "3-5" | "1/2-1".
 * Parsed to numbers, scaled, then formatted back with unicode vulgar fractions.
 */

export type QuantityInput = number | string;
export interface ParsedQuantity {
  min: number;
  max?: number;
}

const UNICODE_FRACTIONS: Record<string, number> = {
  '¼': 1 / 4,
  '½': 1 / 2,
  '¾': 3 / 4,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
  '⅕': 1 / 5,
  '⅙': 1 / 6,
};

function parseSingle(raw: string): number | undefined {
  let s = raw.trim();
  if (!s) return undefined;
  // "1½" or "1 ½" → "1 1/2"-like handling
  let unicodeTotal = 0;
  for (const [ch, val] of Object.entries(UNICODE_FRACTIONS)) {
    if (s.includes(ch)) {
      unicodeTotal += val;
      s = s.replace(ch, '').trim();
    }
  }
  if (!s) return unicodeTotal || undefined;
  // mixed number "1 1/2"
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const [, w, n, d] = mixed;
    if (Number(d) === 0) return undefined;
    return Number(w) + Number(n) / Number(d) + unicodeTotal;
  }
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) {
    if (Number(frac[2]) === 0) return undefined;
    return Number(frac[1]) / Number(frac[2]) + unicodeTotal;
  }
  if (/^\d*\.?\d+$/.test(s)) return Number(s) + unicodeTotal;
  return undefined;
}

export function parseQuantity(input: QuantityInput | undefined | null): ParsedQuantity | undefined {
  if (input === undefined || input === null || input === '') return undefined;
  if (typeof input === 'number') return Number.isFinite(input) && input > 0 ? { min: input } : undefined;
  const parts = String(input).split(/\s*[-–—]\s*|\s+to\s+/);
  if (parts.length > 2) return undefined;
  const min = parseSingle(parts[0]);
  if (min === undefined || min <= 0) return undefined;
  if (parts.length === 1) return { min };
  const max = parseSingle(parts[1]);
  if (max === undefined || max <= min) return undefined;
  return { min, max };
}

export function isValidQuantity(input: QuantityInput): boolean {
  return parseQuantity(input) !== undefined;
}

export function scaleQuantity(q: ParsedQuantity, factor: number): ParsedQuantity {
  return { min: q.min * factor, max: q.max === undefined ? undefined : q.max * factor };
}

// Fractions we're willing to display, as [value, glyph, spoken].
const DISPLAY_FRACTIONS: [number, string, string][] = [
  [1 / 8, '⅛', 'one eighth'],
  [1 / 4, '¼', 'one quarter'],
  [1 / 3, '⅓', 'one third'],
  [3 / 8, '⅜', 'three eighths'],
  [1 / 2, '½', 'one half'],
  [5 / 8, '⅝', 'five eighths'],
  [2 / 3, '⅔', 'two thirds'],
  [3 / 4, '¾', 'three quarters'],
  [7 / 8, '⅞', 'seven eighths'],
];

interface FormattedNumber {
  text: string;
  spoken: string;
}

function formatNumber(n: number): FormattedNumber {
  // Large amounts: round to sensible precision, no fractions.
  if (n >= 10) {
    const r = Math.round(n * 2) / 2;
    if (Number.isInteger(r)) return { text: String(r), spoken: String(r) };
    return { text: `${Math.floor(r)}½`, spoken: `${Math.floor(r)} and one half` };
  }
  const whole = Math.floor(n + 1e-9);
  const rem = n - whole;
  if (rem < 0.04) return { text: String(whole), spoken: String(whole) };
  if (rem > 0.96) return { text: String(whole + 1), spoken: String(whole + 1) };
  let best = DISPLAY_FRACTIONS[0];
  for (const f of DISPLAY_FRACTIONS) if (Math.abs(f[0] - rem) < Math.abs(best[0] - rem)) best = f;
  if (Math.abs(best[0] - rem) > 0.05) {
    // Not close to a kitchen fraction: show one decimal.
    const t = String(Math.round(n * 10) / 10);
    return { text: t, spoken: t };
  }
  if (whole === 0) return { text: best[1], spoken: best[2] };
  return { text: `${whole}${best[1]}`, spoken: `${whole} and ${best[2]}` };
}

export interface FormattedQuantity {
  /** Visual text, e.g. "1½" or "3–5" */
  text: string;
  /** Screen-reader friendly text, e.g. "1 and one half" or "3 to 5" */
  spoken: string;
  /** The upper value, for pluralizing units */
  value: number;
}

export function formatQuantity(q: ParsedQuantity): FormattedQuantity {
  const a = formatNumber(q.min);
  if (q.max === undefined) return { text: a.text, spoken: a.spoken, value: q.min };
  const b = formatNumber(q.max);
  if (a.text === b.text) return { text: a.text, spoken: a.spoken, value: q.max };
  return { text: `${a.text}–${b.text}`, spoken: `${a.spoken} to ${b.spoken}`, value: q.max };
}

const NO_PLURAL = new Set(['tbsp', 'tsp', 'oz', 'lb', 'g', 'kg', 'ml', 'l', 'fl oz', 'qt', 'pt', 'pinch of', 'dash of']);
const IRREGULAR: Record<string, string> = { leaf: 'leaves', loaf: 'loaves', dash: 'dashes', pinch: 'pinches', bunch: 'bunches', box: 'boxes' };

export function pluralizeUnit(unit: string, value: number): string {
  if (value <= 1 || NO_PLURAL.has(unit.toLowerCase())) return unit;
  if (IRREGULAR[unit]) return IRREGULAR[unit];
  if (/[^aeiou]y$/.test(unit)) return unit.slice(0, -1) + 'ies';
  if (/(s|x|ch|sh)$/.test(unit)) return unit + 'es';
  return unit + 's';
}

const UNIT_SPOKEN: Record<string, string> = {
  tbsp: 'tablespoon',
  tsp: 'teaspoon',
  oz: 'ounce',
  'fl oz': 'fluid ounce',
  lb: 'pound',
  g: 'gram',
  kg: 'kilogram',
  ml: 'milliliter',
  l: 'liter',
  qt: 'quart',
  pt: 'pint',
};

export function spokenUnit(unit: string, value: number): string {
  const long = UNIT_SPOKEN[unit.toLowerCase()];
  return long ? pluralizeUnit(long, value) : pluralizeUnit(unit, value);
}
