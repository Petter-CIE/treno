// Checks what is sent to Health Connect / Apple Health: `npx tsx --tsconfig tsconfig.json scripts/check-health.ts`
import { WORKOUTS } from '../src/data/programs';
import { toHealthWorkout } from '../src/lib/healthWorkout';
import type { LogEntry } from '../src/lib/types';
import { loggableItems } from '../src/lib/workout';

let errors = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  errors++;
  console.error('✗', name, 'got', got, 'want', want);
};
const base: LogEntry = { id: 'a1', date: '2026-01-05', finishedAt: '2026-01-05T10:30:00.000Z', discipline: 'gym', title: 'Gym A', durationSec: 1800, sets: [], rpe: 8, note: 'private' };

eq('only the needed fields', toHealthWorkout(base), { id: 'a1', title: 'Gym A', activity: 'strength', start: Date.parse('2026-01-05T10:00:00Z'), end: Date.parse('2026-01-05T10:30:00Z') });
eq('distance', toHealthWorkout({ ...base, discipline: 'running', distanceKm: 5.2 })?.distanceKm, 5.2);
eq('no duration', toHealthWorkout({ ...base, durationSec: 0 }), null);
eq('bad time', toHealthWorkout({ ...base, finishedAt: '' }), null);

const want: Record<string, string> = { kb_a: 'strength', home_full: 'calisthenics', tabata: 'hiit', bike_int: 'cycling', row_steady: 'rowing', run5k_w1: 'running', mob_morning: 'stretching' };
for (const [id, activity] of Object.entries(want)) {
  const w = WORKOUTS.find((x) => x.id === id)!;
  eq(id, toHealthWorkout({ ...base, discipline: w.discipline, sets: loggableItems(w) })?.activity, activity);
}
if (errors) process.exit(1);
console.log('✓ health workouts ok');
