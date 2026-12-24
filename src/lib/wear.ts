import VardeWear from '../../modules/varde-wear';
import { EXERCISE_BY_ID } from '@/data/exercises';
import { addDays, fmtDate, ymd } from './dates';
import { LANG_TAG, pick, type Key } from './i18n';
import type { Discipline, Lang, LogEntry, PlanEntry, Settings, Workout } from './types';
import { buildSteps, exName, lastWeightKg, loggableItems, workoutsFor } from './workout';

/**
 * Data exchanged with the Wear OS watch app (see wear/ and modules/varde-wear).
 * Kept compact: the Data Layer limits an item to ~100 KB.
 */
export interface WatchStep {
  k: 'prep' | 'work' | 'rest' | 'manual' | 'amrap';
  s: number;
  t: string;
  d: string;
  ex?: string;
  /** exercise name (manual steps) */
  n?: string;
  r?: number;
  /** suggested weight for this workout, kg (personal plan); otherwise the exercise's last weight */
  kg?: number;
  items?: string[];
}
export interface WatchWorkout {
  id: string;
  name: string;
  sub: string;
  disc: Discipline;
  min: number;
  steps: WatchStep[];
}
export interface WatchExercise {
  /** last weight, kg */
  kg: number;
  /** step in the display unit */
  inc: number;
  /** kettlebell sizes owned, kg */
  bells?: number[];
}
export interface WatchPayload {
  v: 1;
  lang: Lang;
  unit: 'kg' | 'lb';
  workouts: WatchWorkout[];
  ex: Record<string, WatchExercise>;
}

type TFn = (key: Key, vars?: Record<string, string | number>) => string;

type FindWorkout = (id: string | undefined) => Workout | undefined;

const MAX_WORKOUTS = 10;

export function buildWatchPayload(args: { plan: PlanEntry[]; log: LogEntry[]; settings: Settings; lang: Lang; t: TFn; workoutOf: FindWorkout }): WatchPayload {
  const { plan, log, settings, lang, t, workoutOf } = args;
  const tag = LANG_TAG[lang];
  const picked: { w: Workout; sub: string }[] = [];
  const seen = new Set<string>();
  const add = (id: string | undefined, sub: string) => {
    const w = workoutOf(id);
    if (!w || seen.has(w.id) || picked.length >= MAX_WORKOUTS) return;
    seen.add(w.id);
    picked.push({ w, sub });
  };

  // planned: today and the next 6 days
  const start = new Date();
  for (let i = 0; i < 7; i++) {
    const day = ymd(addDays(start, i));
    const label = i === 0 ? t('common.today') : fmtDate(day, tag);
    plan.filter((p) => p.date === day).forEach((p) => add(p.workout, label));
  }
  // recently done
  for (const l of log) add(l.workout, fmtDate(l.date, tag));
  // something to start with
  for (const w of workoutsFor(settings).slice(0, 4)) add(w.id, pick(w.focus, lang));

  const ex: Record<string, WatchExercise> = {};
  const imperial = settings.unit === 'imperial';
  const workouts: WatchWorkout[] = picked.map(({ w, sub }) => {
    for (const it of loggableItems(w)) {
      const e = EXERCISE_BY_ID[it.ex];
      if (!e?.weighted || ex[it.ex]) continue;
      ex[it.ex] = {
        kg: it.auto?.kg ?? lastWeightKg(it.ex, log, settings),
        inc: imperial ? 5 : e.equipment === 'barbell' || e.equipment === 'machine' ? 2.5 : e.equipment === 'dumbbell' ? 1 : 2.5,
        bells: e.equipment === 'kettlebell' && settings.bells.length ? [...settings.bells].sort((a, b) => a - b) : undefined,
      };
    }
    return {
      id: w.id,
      name: pick(w.name, lang),
      sub,
      disc: w.discipline,
      min: w.minutes,
      steps: buildSteps(w, lang, t).map((s) => ({
        k: s.kind,
        s: s.seconds,
        t: s.title,
        d: s.detail,
        ex: s.ex,
        n: s.kind === 'manual' && s.ex ? exName(s.ex, lang) : undefined,
        r: s.reps,
        kg: s.kind === 'manual' ? s.kg : undefined,
        items: s.items,
      })),
    };
  });

  return { v: 1, lang, unit: imperial ? 'lb' : 'kg', workouts, ex };
}

/** The phone side of the watch link; null on iOS, web and Expo Go. */
export const wear = VardeWear;

export function watchSyncOn(settings: Settings) {
  return settings.watchSync !== false;
}

/** Publish the plan to the watch. With sync off the watch gets an empty list. */
export async function sendPlanToWatch(args: Parameters<typeof buildWatchPayload>[0]): Promise<boolean> {
  if (!wear) return false;
  const payload = watchSyncOn(args.settings) ? buildWatchPayload(args) : { ...buildWatchPayload({ ...args, plan: [], log: [] }), workouts: [], ex: {} };
  return wear.setPlan(JSON.stringify(payload)).catch(() => false);
}
