import { useCallback, useEffect, useRef, useState } from 'react';
import { spokenRemaining } from '../../lib/time';

// ---------- Live announcements ----------

export type Announce = (message: string, priority?: 'polite' | 'assertive') => void;

/**
 * Returns [politeText, assertiveText, announce]. The regions must be rendered at load (SSR'd empty)
 * so screen readers register them before content changes.
 */
export function useAnnouncer(): [string, string, Announce] {
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const timers = useRef<number[]>([]);
  const announce = useCallback<Announce>((message, priority = 'polite') => {
    const set = priority === 'assertive' ? setAssertive : setPolite;
    // Clear first so repeating the same message is announced again.
    set('');
    timers.current.push(window.setTimeout(() => set(message), 60));
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return [polite, assertive, announce];
}

// ---------- Persisted sets (checkoff state) ----------

export function usePersistentSet(key: string): [Set<string>, (id: string, on: boolean) => void, () => void] {
  const [set, setSet] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setSet(new Set(JSON.parse(raw)));
    } catch {}
  }, [key]);
  const toggle = useCallback(
    (id: string, on: boolean) =>
      setSet((prev) => {
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        try {
          localStorage.setItem(key, JSON.stringify([...next]));
        } catch {}
        return next;
      }),
    [key],
  );
  const clear = useCallback(() => {
    setSet(new Set());
    try {
      localStorage.removeItem(key);
    } catch {}
  }, [key]);
  return [set, toggle, clear];
}

// ---------- Timers ----------

export type TimerStatus = 'idle' | 'running' | 'paused' | 'done';
export interface TimerState {
  id: string;
  label: string;
  duration: number;
  /** seconds left (when paused/idle) */
  remaining: number;
  /** epoch ms when it ends (when running) */
  endAt?: number;
  status: TimerStatus;
  warned?: boolean;
}

let audioCtx: AudioContext | undefined;
function primeAudio() {
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch {}
}
function chime() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.35, 0.7].forEach((offset, i) => {
    const osc = audioCtx!.createOscillator();
    const gain = audioCtx!.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === 2 ? 1046.5 : 880;
    gain.gain.setValueAtTime(0.0001, t0 + offset);
    gain.gain.exponentialRampToValueAtTime(0.25, t0 + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.3);
    osc.connect(gain).connect(audioCtx!.destination);
    osc.start(t0 + offset);
    osc.stop(t0 + offset + 0.32);
  });
}

export interface TimerApi {
  timers: Record<string, TimerState>;
  start: (id: string) => void;
  pause: (id: string) => void;
  reset: (id: string) => void;
  remaining: (t: TimerState) => number;
}

export function useTimers(
  storageKey: string,
  defs: { id: string; label: string; duration: number }[],
  announce: Announce,
): TimerApi {
  const initial = () =>
    Object.fromEntries(defs.map((d) => [d.id, { ...d, remaining: d.duration, status: 'idle' as TimerStatus }]));
  const [timers, setTimers] = useState<Record<string, TimerState>>(initial);
  const [, setTick] = useState(0);
  const announceRef = useRef(announce);
  announceRef.current = announce;

  // Restore running/paused timers after a reload.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<string, TimerState>;
      setTimers((prev) => {
        const next = { ...prev };
        for (const [id, t] of Object.entries(saved)) {
          if (!next[id] || next[id].duration !== t.duration) continue;
          if (t.status === 'running' && t.endAt && t.endAt <= Date.now()) next[id] = { ...next[id], status: 'done', remaining: 0 };
          else next[id] = { ...next[id], ...t, label: next[id].label };
        }
        return next;
      });
    } catch {}
  }, [storageKey]);

  // Persist non-idle timers.
  useEffect(() => {
    const active = Object.fromEntries(Object.entries(timers).filter(([, t]) => t.status !== 'idle'));
    try {
      if (Object.keys(active).length) localStorage.setItem(storageKey, JSON.stringify(active));
      else localStorage.removeItem(storageKey);
    } catch {}
  }, [timers, storageKey]);

  const timersRef = useRef(timers);
  timersRef.current = timers;
  const update = (id: string, patch: Partial<TimerState>) =>
    setTimers((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const anyRunning = Object.values(timers).some((t) => t.status === 'running');

  useEffect(() => {
    if (!anyRunning) return;
    const iv = window.setInterval(() => {
      const now = Date.now();
      for (const t of Object.values(timersRef.current)) {
        if (t.status !== 'running' || !t.endAt) continue;
        const left = (t.endAt - now) / 1000;
        if (left <= 0) {
          update(t.id, { status: 'done', remaining: 0, endAt: undefined });
          announceRef.current(`${t.label} timer done.`, 'assertive');
          chime();
          navigator.vibrate?.([200, 100, 200]);
        } else if (!t.warned && t.duration > 120 && left <= 60) {
          update(t.id, { warned: true });
          announceRef.current(`1 minute left on ${t.label} timer.`);
        }
      }
      setTick((n) => n + 1);
    }, 250);
    return () => clearInterval(iv);
  }, [anyRunning]);

  const remaining = useCallback(
    (t: TimerState) => (t.status === 'running' && t.endAt ? Math.max(0, (t.endAt - Date.now()) / 1000) : t.remaining),
    [],
  );

  const start = useCallback((id: string) => {
    primeAudio();
    const t = timersRef.current[id];
    const left = t.status === 'done' ? t.duration : t.remaining;
    announceRef.current(`${t.label} timer ${t.status === 'paused' ? 'resumed' : 'started'}, ${spokenRemaining(left)}.`);
    update(id, { status: 'running', endAt: Date.now() + left * 1000, remaining: left, warned: left <= 60 });
  }, []);

  const pause = useCallback((id: string) => {
    const t = timersRef.current[id];
    const left = t.endAt ? Math.max(0, (t.endAt - Date.now()) / 1000) : t.remaining;
    announceRef.current(`${t.label} timer paused, ${spokenRemaining(left)} left.`);
    update(id, { status: 'paused', endAt: undefined, remaining: left });
  }, []);

  const reset = useCallback((id: string) => {
    const t = timersRef.current[id];
    announceRef.current(`${t.label} timer reset.`);
    update(id, { status: 'idle', endAt: undefined, remaining: t.duration, warned: false });
  }, []);

  return { timers, start, pause, reset, remaining };
}

// ---------- Screen wake lock ----------

export function useWakeLock(announce: Announce) {
  const [supported, setSupported] = useState(false);
  const [wanted, setWanted] = useState(false);
  const sentinel = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    setSupported('wakeLock' in navigator);
  }, []);

  const acquire = useCallback(async () => {
    try {
      sentinel.current = await navigator.wakeLock.request('screen');
      sentinel.current.addEventListener('release', () => (sentinel.current = null));
      return true;
    } catch {
      return false;
    }
  }, []);

  const set = useCallback(
    async (on: boolean, quiet = false) => {
      setWanted(on);
      if (on) {
        const ok = await acquire();
        if (!ok) {
          setWanted(false);
          if (!quiet) announce("Couldn't keep the screen on. Your browser or battery saver may be blocking it.");
        }
      } else {
        await sentinel.current?.release();
        sentinel.current = null;
      }
    },
    [acquire, announce],
  );

  // The lock is released when the tab is hidden; take it back when visible again.
  useEffect(() => {
    if (!wanted) return;
    const onVis = () => {
      if (document.visibilityState === 'visible' && !sentinel.current) void acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [wanted, acquire]);

  useEffect(() => () => void sentinel.current?.release(), []);

  return { supported, on: wanted, set };
}

// ---------- Debounce ----------

export function useDebouncedEffect(fn: () => void, deps: unknown[], ms: number) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = window.setTimeout(fn, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
