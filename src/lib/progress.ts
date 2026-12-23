import { EXERCISE_BY_ID } from '@/data/exercises';
import { parseYmd } from './dates';
import type { Auto, Block, BlockItem, Exercise, LogEntry, LoggedSet, Settings } from './types';
import { fromKg, toKg } from './units';

/**
 * Automatic progression for the personal plan ("double progression"): first more reps at the same weight,
 * then a heavier weight and back to the first number of reps.
 *
 * Nothing is stored: the next target always follows from the log, so deleting or syncing a workout just works.
 * An exercise planned with different reps on different days (5 heavy, 8 lighter) progresses separately for each.
 */
type Prefs = Pick<Settings, 'unit' | 'bells'>;

/** What was done in one workout. `n` = reps, or seconds for timed exercises. */
interface Done {
  date: string;
  kg?: number;
  /** weakest set */
  n: number;
  sets: number;
  goal?: LoggedSet['goal'];
  rpe?: number;
}

export interface Target extends Auto {
  n: number;
}

const BREAK_DAYS = 21;
const SECONDS = 5;

// ── weights ────────────────────────────────────────────────────────────

/** Smallest useful change of weight, in the display unit. */
export function weightStep(e: Exercise, shown: number, unit: Settings['unit']): number {
  const heavy = e.muscle === 'legs' || e.id === 'bbdeadlift' || ['strongman', 'sandbag', 'sled'].includes(e.equipment);
  if (unit === 'imperial') return heavy && e.equipment !== 'dumbbell' ? 10 : 5;
  if (e.equipment === 'dumbbell') return shown < 10 ? 1 : 2.5;
  return heavy ? 5 : 2.5;
}

const bellsOf = (e: Exercise, p: Prefs) => (e.equipment === 'kettlebell' && p.bells.length ? [...p.bells].sort((a, b) => a - b) : null);
const near = (a: number, b: number) => Math.abs(a - b) < 0.05;

/** Next heavier weight, or null when the user owns no heavier kettlebell. */
function heavier(e: Exercise, kg: number, p: Prefs): number | null {
  const bells = bellsOf(e, p);
  if (bells) return bells.find((b) => b > kg + 0.05) ?? null;
  const shown = Math.round(fromKg(kg, p.unit) * 2) / 2;
  return toKg(shown + weightStep(e, shown, p.unit), p.unit);
}

/** The heaviest weight that can be loaded and is not above `kg`. */
function roundDown(e: Exercise, kg: number, p: Prefs): number {
  const bells = bellsOf(e, p);
  if (bells) return bells.filter((b) => b <= kg + 0.05).pop() ?? bells[0];
  const shown = fromKg(kg, p.unit);
  const grid = p.unit === 'imperial' ? 5 : e.equipment === 'dumbbell' && shown < 10 ? 1 : 2.5;
  return toKg(Math.max(grid, Math.floor(shown / grid + 0.02) * grid), p.unit);
}

/** About 10 % lighter, always at least one step if there is one; never an empty bar the user did not start with. */
function lighter(e: Exercise, kg: number, p: Prefs): number {
  const bells = bellsOf(e, p);
  if (bells) return bells.filter((b) => b < kg - 0.05).pop() ?? kg;
  const down = roundDown(e, kg * 0.9, p);
  const bar = p.unit === 'imperial' ? toKg(45, 'imperial') : 20;
  return Math.min(kg, e.equipment === 'barbell' ? Math.max(bar, down) : down);
}

// ── ranges ─────────────────────────────────────────────────────────────

/** Reps (seconds) to reach before the weight goes up. A big jump in weight needs more reps first. */
function topOf(lo: number, timed: boolean, kg: number, up: number | null): number {
  if (up === null) return lo * 2;
  if (timed) return lo + 3 * SECONDS;
  const jump = kg > 0 ? up / kg - 1 : 0;
  return lo + (lo <= 6 ? 2 : lo <= 10 ? 3 : 4) + (jump > 0.12 ? 2 : 0);
}

// ── log → what was done ────────────────────────────────────────────────

function doneOf(l: LogEntry, s: LoggedSet, timed: boolean): Done {
  const d = timed ? undefined : s.detail;
  const kgs = d?.map((x) => x.kg).filter((k): k is number => !!k) ?? [];
  return {
    date: l.date,
    // sets with different weights (watch): only the weight carried through all of them counts
    kg: kgs.length ? Math.min(...kgs) : s.weightKg,
    n: timed ? (s.seconds ?? 0) : d?.length ? Math.min(...d.map((x) => x.reps)) : s.reps,
    sets: s.sets,
    goal: s.goal,
    rpe: l.rpe,
  };
}

/** Newest first. */
function historyOf(ex: string, log: LogEntry[], timed: boolean): Done[] {
  return [...log]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))
    .flatMap((l) => l.sets.filter((s) => s.ex === ex).map((s) => doneOf(l, s, timed)));
}

const daysBetween = (a: string, b: string) => Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / 864e5);
const missed = (d: Done) => !!d.goal && d.n < d.goal.n;

// ── the rules ──────────────────────────────────────────────────────────

/** Target for the next workout. `lo` = reps (seconds) the plan starts with. */
export function nextTarget(ex: string, lo: number, timed: boolean, log: LogEntry[], prefs: Prefs, today: string): Target {
  const e = EXERCISE_BY_ID[ex];
  const all = historyOf(ex, log, timed);
  const track = all.filter((d) => d.goal?.lo === lo && (!e.weighted || d.kg));
  const last = track[0];
  const step = timed ? SECONDS : 1;
  const floor = (n: number) => Math.floor(n / step) * step;

  if (!e.weighted) {
    if (!last) return { lo, n: lo, why: 'start' };
    const goal = last.goal!;
    const top = lo * 2;
    if (daysBetween(last.date, today) > BREAK_DAYS) return { lo, n: Math.max(step, floor(Math.min(goal.n, last.n) * 0.8)), why: 'back' };
    if (missed(last)) return { lo, n: Math.min(goal.n, Math.max(step, floor(last.n) + step)), why: 'again' };
    if (last.sets < goal.sets || last.rpe === 10) return { lo, n: goal.n, why: 'again' };
    if (goal.n >= top) return { lo, n: top, why: 'top' };
    return { lo, n: Math.min(top, floor(last.n) + step), why: 'reps' };
  }

  // the first time at this number of reps: estimate from the latest weight used for the exercise
  const recent = all.find((d) => d.kg);
  if (!recent) return { lo, n: lo, why: 'start' };
  if (daysBetween(recent.date, today) > BREAK_DAYS) return { lo, n: lo, kg: lighter(e, recent.kg!, prefs), why: 'back' };
  if (!last || daysBetween(last.date, today) > BREAK_DAYS) {
    const from = timed || !recent.n ? lo : recent.n;
    const ratio = timed ? 1 : (1 + from / 30) / (1 + lo / 30);
    return { lo, n: lo, kg: roundDown(e, recent.kg! * Math.min(1.1, ratio), prefs), why: 'seed' };
  }

  const kg = last.kg!;
  const goal = last.goal!;
  const up = heavier(e, kg, prefs);
  const hi = topOf(lo, timed, kg, up);

  if (missed(last)) {
    // stuck: twice below the range, or three times short of the target, at the same weight
    let short = 0;
    let below = 0;
    for (const d of track) {
      if (!near(d.kg!, kg) || !missed(d)) break;
      short++;
      if (d.n < lo) below++;
    }
    const down = lighter(e, kg, prefs);
    if ((below >= 2 || short >= 3) && down < kg - 0.05) return { lo, n: lo, kg: down, why: 'lighter' };
    // nothing lighter to pick up: fewer reps instead
    const min = down < kg - 0.05 ? lo : step;
    return { lo, n: Math.min(goal.n, Math.max(min, floor(last.n) + step)), kg, why: 'again' };
  }
  if (last.sets < goal.sets || last.rpe === 10) return { lo, n: Math.min(goal.n, hi), kg, why: 'again' };
  if (last.n >= hi) return up === null ? { lo, n: hi, kg, why: 'top' } : { lo, n: lo, kg: up, why: 'weight' };
  return { lo, n: Math.min(hi, floor(last.n) + step), kg, why: 'reps' };
}

/** Strength sets of the plan with today's targets filled in. */
export function withTargets(blocks: Block[], log: LogEntry[], prefs: Prefs, today: string): Block[] {
  return blocks.map((b) => {
    if (b.kind !== 'sets') return b;
    return {
      ...b,
      items: b.items.map((it): BlockItem => {
        if (!EXERCISE_BY_ID[it.ex]) return it;
        const timed = !!it.seconds;
        const { n, ...auto } = nextTarget(it.ex, it.seconds || it.reps, timed, log, prefs, today);
        return timed ? { ...it, seconds: n, auto } : { ...it, reps: n, auto };
      }),
    };
  });
}
