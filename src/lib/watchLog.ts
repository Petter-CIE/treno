import { today, ymd } from './dates';
import type { Discipline, LogEntry, LoggedSet, Workout } from './types';
import { loggableItems } from './workout';

/** What the watch sends back for a finished workout. */
export interface WatchLog {
  id: string;
  w: string;
  title: string;
  disc: Discipline;
  start: string;
  end: string;
  dur: number;
  rpe?: number;
  done: boolean;
  sets: { ex: string; reps: number; kg?: number }[];
}

/** Turn a watch result into a log entry (same shape as the phone's own summary screen). */
export function logFromWatch(raw: WatchLog, workoutOf: (id: string | undefined) => Workout | undefined): Omit<LogEntry, 'id'> & { id: string } {
  const w = workoutOf(raw.w);
  // the plan may have been rebuilt while the watch still had the old one – keep the workout anyway
  const items: ReturnType<typeof loggableItems> = w ? loggableItems(w) : [...new Set(raw.sets.map((s) => s.ex))].map((ex) => ({ ex, reps: 0, sets: 0 }));
  const sets: LoggedSet[] = items.flatMap((i): LoggedSet[] => {
    const done = raw.sets.filter((s) => s.ex === i.ex);
    if (!done.length) {
      // the watch reports every counted set of the plan, so none means it was not done
      if (i.goal && !i.seconds) return [];
      // timed sets are not reported: they count for the progression only when the workout was finished
      return [{ ex: i.ex, reps: i.reps, sets: i.sets, seconds: i.seconds, weightKg: i.auto?.kg, goal: raw.done ? i.goal : undefined }];
    }
    const kgs = done.map((s) => s.kg).filter((k): k is number => !!k);
    return [{
      ex: i.ex,
      reps: Math.round(done.reduce((a, s) => a + s.reps, 0) / done.length),
      sets: done.length,
      seconds: i.seconds,
      weightKg: kgs.length ? Math.max(...kgs) : undefined,
      detail: done.map((s) => ({ reps: s.reps, kg: s.kg })),
      goal: i.goal,
    }];
  });
  return {
    id: raw.id,
    date: raw.end ? ymd(new Date(raw.end)) : today(),
    finishedAt: raw.end || new Date().toISOString(),
    workout: raw.w,
    discipline: w?.discipline ?? raw.disc,
    title: raw.title || raw.w,
    durationSec: Math.max(0, Math.round(raw.dur)),
    sets,
    rpe: raw.rpe,
  };
}
