/**
 * Paste-to-parse: turns free text (a pasted ingredient list or method) into structured rows.
 * Used by the admin GUI and the one-off legacy migration. Output is always meant for review.
 */
import type { Ingredient, IngredientEntry, Step } from '../content/schema';
import { isValidQuantity } from './quantity';

// canonical unit ← spellings (case-sensitive entries first: T = tbsp, t = tsp)
const UNIT_ALIASES: [RegExp, string][] = [
  [/^(T|Tbsp|tbsps?|tbs|tablespoons?)\.?$/i, 'tbsp'],
  [/^(t|tsps?|teaspoons?)\.?$/i, 'tsp'],
  [/^cups?$/i, 'cup'],
  [/^(lbs?|pounds?)\.?$/i, 'lb'],
  [/^(oz|ounces?)\.?$/i, 'oz'],
  [/^(g|grams?)$/i, 'g'],
  [/^(kg|kilograms?)$/i, 'kg'],
  [/^(ml|milliliters?|millilitres?)$/i, 'ml'],
  [/^(l|liters?|litres?)$/i, 'l'],
  [/^(qts?|quarts?)$/i, 'qt'],
  [/^(pts?|pints?)$/i, 'pt'],
  [/^cloves?$/i, 'clove'],
  [/^cans?$/i, 'can'],
  [/^jars?$/i, 'jar'],
  [/^racks?$/i, 'rack'],
  [/^pinch(es)?$/i, 'pinch'],
  [/^dash(es)?$/i, 'dash'],
  [/^bunch(es)?$/i, 'bunch'],
  [/^handfuls?$/i, 'handful'],
  [/^slices?$/i, 'slice'],
  [/^sticks?$/i, 'stick'],
  [/^(packages?|pkgs?)$/i, 'package'],
  [/^heads?$/i, 'head'],
  [/^sprigs?$/i, 'sprig'],
  [/^pieces?$/i, 'piece'],
  [/^drops?$/i, 'drop'],
  [/^stalks?$/i, 'stalk'],
];

function normalizeUnit(word: string): string | undefined {
  const w = word.replace(/[.,]$/, '');
  // Case-sensitive single letters
  if (w === 'T') return 'tbsp';
  if (w === 't') return 'tsp';
  for (const [re, unit] of UNIT_ALIASES) if (re.test(w)) return unit;
  return undefined;
}

const FRACTION_CHARS = '¼½¾⅓⅔⅛⅜⅝⅞⅕⅙';
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.\\d+|\\d+\\s*[${FRACTION_CHARS}]|\\d+|[${FRACTION_CHARS}])`;
const QTY_RE = new RegExp(`^(${NUM})(?:\\s*(?:-|–|—|to)\\s*(${NUM}))?\\s*`);

function normalizeQty(s: string): string | number {
  const map: Record<string, string> = { '¼': '1/4', '½': '1/2', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅕': '1/5', '⅙': '1/6' };
  let t = s.trim();
  for (const [ch, frac] of Object.entries(map)) t = t.replace(new RegExp(`(\\d)\\s*${ch}`), `$1 ${frac}`).replace(ch, frac);
  return /^\d+$/.test(t) ? Number(t) : /^\d*\.\d+$/.test(t) ? Number(t) : t;
}

const BULLET_RE = /^\s*(?:[-*•]\s+|[▢☐□]\s*|\d+[.)]\s)/;

export function parseIngredientLine(raw: string): Ingredient | undefined {
  let s = raw.replace(BULLET_RE, '').replace(/&deg;/g, '°').replace(/\s+/g, ' ').trim();
  if (!s) return undefined;
  const ing: Ingredient = { item: '' };
  const notes: string[] = [];

  // optional markers
  if (/\(\s*optional\s*\)|,\s*optional\s*$|^optional[:\s]/i.test(s)) {
    ing.optional = true;
    s = s.replace(/\s*\(\s*optional\s*\)/i, '').replace(/,\s*optional\s*$/i, '').replace(/^optional[:\s]\s*/i, '').trim();
  }

  // leading "to taste salt" (some sources put the amount word first)
  const leadTaste = s.match(/^(to taste|as needed)\s+/i);
  if (leadTaste) {
    notes.push(leadTaste[1].toLowerCase());
    ing.scale = false;
    s = s.slice(leadTaste[0].length);
  }
  // "6ish garlic cloves"
  const ish = s.match(/^(\d+)\s*ish\b\s*/i);
  if (ish) {
    s = `${ish[1]} ${s.slice(ish[0].length)}`;
    notes.push('about');
  }

  // quantity
  const qm = s.match(QTY_RE);
  if (qm) {
    const q = qm[2] ? `${normalizeQty(qm[1])}-${normalizeQty(qm[2])}` : normalizeQty(qm[1]);
    if (isValidQuantity(q)) {
      ing.qty = q;
      s = s.slice(qm[0].length);
      // unit (only right after a quantity)
      const [first, ...rest] = s.split(' ');
      const unit = first ? normalizeUnit(first) : undefined;
      if (unit && rest.length) {
        ing.unit = unit;
        s = rest.join(' ');
      }
    }
  }

  // leading parenthetical right after qty/unit, e.g. "(26g) brown sugar"
  // (usually a metric weight); it goes at the end of the note in parentheses.
  let lead: string | undefined;
  const paren = s.match(/^\(([^)]+)\)\s*/);
  if (paren) {
    lead = paren[1].trim();
    s = s.slice(paren[0].length);
  }
  // "of" after a unit: "1 pinch of salt"
  if (ing.unit) s = s.replace(/^of\s+/i, '');

  // to taste / as needed: don't scale
  let tasteNote: string | undefined;
  // trailing parenthetical → note (kept for last so notes read in source order)
  let trailing: string | undefined;
  const trail = s.match(/\s*\(([^)]+)\)\s*$/);
  if (trail) {
    trailing = trail[1].trim();
    s = s.slice(0, trail.index).trim();
  }

  // "…, or to taste" / "to taste" / "for serving": not scaled when there's no amount
  const taste = s.match(/,?\s*\b((?:or\s+|more\s+)?(?:to taste|as needed|for serving|for garnish))\b\s*$/i);
  if (taste) {
    s = s.slice(0, taste.index).trim().replace(/,?\s*(?:or|,)$/i, '').trim();
    tasteNote = taste[1].toLowerCase();
    if (!ing.qty) ing.scale = false;
  }

  // first comma splits item from note: "onion, sliced" / "cumin seed , ground"
  const comma = s.search(/\s*,\s*/);
  if (comma > 0) {
    notes.push(s.slice(comma).replace(/^\s*,\s*/, '').replace(/,\s*$/, '').trim());
    s = s.slice(0, comma).trim();
  }
  if (tasteNote) notes.push(tasteNote);
  if (trailing) notes.push(trailing);

  ing.item = s.trim();
  if (!ing.item) return undefined;
  const words = notes.filter(Boolean).join(', ');
  const note = lead ? (words ? `${words} (${lead})` : lead) : words;
  if (note) ing.note = note;
  if (!ing.qty && !ing.scale && /enough|some|a little|splash|drizzle/i.test(note + ing.item)) ing.scale = false;
  return ing;
}

/** Lines → ingredients; "For the sauce:" / "Sauce:" style lines start groups. */
export function parseIngredients(text: string): IngredientEntry[] {
  const out: IngredientEntry[] = [];
  let group: { group: string; items: Ingredient[] } | undefined;
  for (const line of text.split(/\r?\n/)) {
    const t = line.replace(BULLET_RE, '').trim();
    if (!t) continue;
    const heading = t.match(/^(?:for the\s+)?([^:\d][^:]{0,40}):$/i) ?? t.match(/^#+\s*(.+)$/);
    if (heading) {
      group = { group: capitalize(heading[1].trim()), items: [] };
      out.push(group);
      continue;
    }
    const ing = parseIngredientLine(t);
    if (!ing) continue;
    if (group) group.items.push(ing);
    else out.push(ing);
  }
  return out.filter((e) => !('group' in e) || e.items.length > 0);
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- durations / steps ----------

/** "30 min", "2.5 hr", "1 hour 15 minutes", "90 minutes", "1h30" → "2h30m" style */
export function parseHumanDuration(s: string): string | undefined {
  const t = s.toLowerCase().replace(/,/g, ' ').trim();
  let mins = 0;
  let matched = false;
  for (const m of t.matchAll(/(\d*\.?\d+)\s*(h(?:ou)?rs?|h\b|hr\b|m(?:in(?:ute)?s?)?\b)/g)) {
    matched = true;
    mins += m[2].startsWith('h') ? Number(m[1]) * 60 : Number(m[1]);
  }
  const compact = t.match(/^(\d+)h(\d+)$/);
  if (compact) {
    matched = true;
    mins = Number(compact[1]) * 60 + Number(compact[2]);
  }
  if (!matched || mins <= 0) return undefined;
  mins = Math.round(mins);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h ? `${h}h` : ''}${m ? `${m}m` : ''}`;
}

const STEP_NUM_RE = /^\s*(?:step\s*\d+[:.)]?\s*|\d+[.)]\s*|[-*•]\s+)/i;

export function parseStep(raw: string): Step | undefined {
  let s = raw.replace(STEP_NUM_RE, '').replace(/&deg;/g, '°').replace(/\s+/g, ' ').trim();
  if (!s) return undefined;
  const step: Step = { text: '' };

  // (Timer: 30 min)
  const timer = s.match(/\s*[(*_]*\(?\s*timer:\s*([^)*_]+)\)?[)*_]*\s*/i);
  if (timer) {
    const d = parseHumanDuration(timer[1]);
    if (d) step.timer = { duration: d };
    s = (s.slice(0, timer.index) + ' ' + s.slice(timer.index! + timer[0].length)).trim();
  }

  // **Title.** body  |  Title: body
  const bold = s.match(/^\*\*([^*]{1,60}?)\*\*\s*/);
  const colon = s.match(/^([A-Z][^:.!?]{1,48}):\s+/);
  if (bold) {
    step.title = bold[1].trim();
    s = s.slice(bold[0].length);
  } else if (colon && colon[1].split(' ').length <= 7) {
    step.title = colon[1].trim();
    s = s.slice(colon[0].length);
  }
  if (step.title) {
    if (/\(optional\)/i.test(step.title)) {
      step.optional = true;
      step.title = step.title.replace(/\s*\(optional\)/i, '').trim();
    }
    if (!/[.!?:]$/.test(step.title)) step.title += '.';
  }
  if (/^\(optional\)\s*/i.test(s)) {
    step.optional = true;
    s = s.replace(/^\(optional\)\s*/i, '');
  }

  // Doneness: "195–203°F internal"
  const temp = s.match(/(\d{2,3})\s*(?:°\s*)?(?:F|°F)?\s*[-–—to]+\s*(\d{2,3})\s*°\s*([FC])\b/) ?? s.match(/(\d{2,3})()\s*°\s*([FC])\s+internal/);
  if (temp && /internal|done at|doneness/i.test(s)) {
    step.doneness = { temp: temp[2] ? `${temp[1]}${temp[3]}-${temp[2]}${temp[3]}` : `${temp[1]}${temp[3]}` };
    if (/internal/i.test(s)) step.doneness.where = 'internal';
  }

  step.text = s.trim();
  return step.text ? step : undefined;
}

/** Split a pasted method into steps: by blank lines if present, else one per line. */
export function parseSteps(text: string): Step[] {
  const blocks = /\n\s*\n/.test(text.trim()) ? text.split(/\n\s*\n/) : text.split(/\r?\n/);
  return blocks.map((b) => parseStep(b.replace(/\s*\n\s*/g, ' '))).filter((s): s is Step => !!s);
}
