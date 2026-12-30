import type { HealthActivity, HealthWorkout } from '../../modules/varde-health/src/VardeHealth.types';
import type { Discipline, LogEntry } from './types';

const BY_DISCIPLINE: Record<Discipline, HealthActivity> = {
  kettlebell: 'strength',
  gym: 'strength',
  bodyweight: 'calisthenics',
  calisthenics: 'calisthenics',
  cardio: 'hiit',
  running: 'running',
  mobility: 'stretching',
};

/** Workouts made of a single machine or walking have their own type. */
const BY_EXERCISE: Record<string, HealthActivity> = { bike: 'cycling', rower: 'rowing', walk: 'walking' };

function activityOf(l: LogEntry): HealthActivity {
  const ex = new Set(l.sets.map((s) => s.ex));
  const only = ex.size === 1 ? BY_EXERCISE[[...ex][0]] : undefined;
  return only ?? BY_DISCIPLINE[l.discipline] ?? 'strength';
}

/** What the health app gets: kind, name, time and distance. No weights, notes or RPE. null = nothing worth saving. */
export function toHealthWorkout(l: LogEntry): HealthWorkout | null {
  const end = Date.parse(l.finishedAt);
  if (!Number.isFinite(end) || !(l.durationSec > 0)) return null;
  return { id: l.id, title: l.title, activity: activityOf(l), start: end - l.durationSec * 1000, end, distanceKm: l.distanceKm };
}
