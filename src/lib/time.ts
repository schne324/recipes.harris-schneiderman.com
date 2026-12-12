/** Durations ("30m", "2h", "2h30m", ranges "4h-5h") and temperatures ("275F", "195F-203F"). */

const DURATION_RE = /^(?:(\d+)h)?(?:(\d+)m)?$/;

export function parseDuration(s: string): number | undefined {
  const m = s.trim().match(DURATION_RE);
  if (!m || (!m[1] && !m[2])) return undefined;
  const secs = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60;
  return secs > 0 ? secs : undefined;
}

export interface DurationRange {
  min: number;
  max?: number;
}

export function parseDurationRange(s: string): DurationRange | undefined {
  const parts = String(s).split('-');
  if (parts.length > 2) return undefined;
  const min = parseDuration(parts[0]);
  if (min === undefined) return undefined;
  if (parts.length === 1) return { min };
  const max = parseDuration(parts[1]);
  if (max === undefined || max <= min) return undefined;
  return { min, max };
}

/** "2 hr 30 min", "45 min", "4–5 hr" */
export function formatDuration(secs: number, style: 'short' | 'long' = 'short'): string {
  const h = Math.floor(secs / 3600);
  const m = Math.round((secs % 3600) / 60);
  const hu = style === 'long' ? (h === 1 ? 'hour' : 'hours') : 'hr';
  const mu = style === 'long' ? (m === 1 ? 'minute' : 'minutes') : 'min';
  if (h && m) return `${h} ${hu} ${m} ${mu}`;
  if (h) return `${h} ${hu}`;
  return `${m} ${mu}`;
}

export function formatDurationRange(r: DurationRange, style: 'short' | 'long' = 'short'): string {
  if (r.max === undefined) return formatDuration(r.min, style);
  // Hour ranges on the half hour read best as "3½–4½ hr" / "3 and a half to 4 and a half hours".
  const halfHours = r.min >= 3600 && r.min % 1800 === 0 && r.max % 1800 === 0;
  if (halfHours) {
    const h = (s: number) => {
      const whole = Math.floor(s / 3600);
      const half = s % 3600 !== 0;
      if (style === 'long') return half ? `${whole} and a half` : `${whole}`;
      return half ? `${whole}½` : `${whole}`;
    };
    const unit = style === 'long' ? 'hours' : 'hr';
    const sep = style === 'long' ? ' to ' : '–';
    return `${h(r.min)}${sep}${h(r.max)} ${unit}`;
  }
  const sep = style === 'long' ? ' to ' : ' – ';
  return `${formatDuration(r.min, style)}${sep}${formatDuration(r.max, style)}`;
}

/** ISO 8601 duration for JSON-LD, e.g. PT2H30M */
export function isoDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.round((secs % 3600) / 60);
  return `PT${h ? `${h}H` : ''}${m || !h ? `${m}M` : ''}`;
}

/** "02:30:00" / "29:59" for timers */
export function formatClock(secs: number): string {
  const s = Math.max(0, Math.ceil(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(ss)}` : `${m}:${pad(ss)}`;
}

/** Spoken remaining time, e.g. "2 hours 29 minutes" (rounded to minutes when over a minute) */
export function spokenRemaining(secs: number): string {
  const s = Math.max(0, Math.ceil(secs));
  if (s < 60) return `${s} ${s === 1 ? 'second' : 'seconds'}`;
  return formatDuration(Math.ceil(s / 60) * 60, 'long');
}

// ---------- Temperatures ----------

export interface Temperature {
  value: number;
  unit: 'F' | 'C';
}
const TEMP_RE = /^(\d{2,3})(F|C)$/;

export function parseTemperature(s: string): Temperature | undefined {
  const m = String(s).trim().match(TEMP_RE);
  return m ? { value: Number(m[1]), unit: m[2] as 'F' | 'C' } : undefined;
}

export interface TemperatureRange {
  min: Temperature;
  max?: Temperature;
}

export function parseTemperatureRange(s: string): TemperatureRange | undefined {
  const parts = String(s).split('-');
  if (parts.length > 2) return undefined;
  const min = parseTemperature(parts[0]);
  if (!min) return undefined;
  if (parts.length === 1) return { min };
  const max = parseTemperature(parts[1]);
  if (!max || max.unit !== min.unit || max.value <= min.value) return undefined;
  return { min, max };
}

const toC = (f: number) => Math.round(((f - 32) * 5) / 9);
const toF = (c: number) => Math.round((c * 9) / 5 + 32);

/** "195–203°F (91–95°C)" and a spoken form */
export function formatTemperatureRange(r: TemperatureRange): { text: string; spoken: string } {
  const unit = r.min.unit;
  const other = unit === 'F' ? 'C' : 'F';
  const conv = unit === 'F' ? toC : toF;
  const name = (u: string) => (u === 'F' ? 'Fahrenheit' : 'Celsius');
  if (!r.max) {
    return {
      text: `${r.min.value}°${unit} (${conv(r.min.value)}°${other})`,
      spoken: `${r.min.value} degrees ${name(unit)}`,
    };
  }
  return {
    text: `${r.min.value}–${r.max.value}°${unit} (${conv(r.min.value)}–${conv(r.max.value)}°${other})`,
    spoken: `${r.min.value} to ${r.max.value} degrees ${name(unit)}`,
  };
}
