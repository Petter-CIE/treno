// Checks the automatic progression: `npx tsx --tsconfig tsconfig.json scripts/check-progress.ts`
import { EQUIP_PRESETS, EXERCISE_BY_ID } from '../src/data/exercises';
import { addDays, ymd } from '../src/lib/dates';
import { buildPlan, GOALS, planContent } from '../src/lib/planner';
import { nextTarget } from '../src/lib/progress';
import type { Level, LogEntry, LoggedSet, Settings } from '../src/lib/types';
import { loggableItems } from '../src/lib/workout';
import { logFromWatch } from '../src/lib/watchLog';

let errors = 0;
const fail = (m: string) => {
  errors++;
  if (errors <= 30) console.error('✗', m);
};
type Prefs = Pick<Settings, 'unit' | 'bells'>;
const metric: Prefs = { unit: 'metric', bells: [8, 12, 16] };
const day = (n: number) => ymd(addDays(new Date(2026, 0, 1), n));

/** One exercise, a list of [day, kg, reps, extra] and what the plan should ask for on `at`. */
type Did = [day: number, kg: number | undefined, n: number, o?: { goal?: number; sets?: number; rpe?: number; lo?: number; plain?: boolean }];
function expect(name: string, ex: string, lo: number, did: Did[], at: number, want: string, prefs = metric) {
  const timed = EXERCISE_BY_ID[ex].metric === 'time';
  const log = did.map(([d, kg, n, o = {}], i): LogEntry => {
    const s: LoggedSet = { ex, reps: timed ? 0 : n, seconds: timed ? n : undefined, sets: o.sets ?? 3, weightKg: kg };
    if (!o.plain) s.goal = { lo: o.lo ?? lo, n: o.goal ?? lo, sets: 3 };
    return { id: `${i}`, date: day(d), finishedAt: day(d), discipline: 'gym', title: '', durationSec: 0, rpe: o.rpe, sets: [s] };
  });
  // the order of the stored log must not matter
  for (const l of [log, [...log].reverse()]) {
    const r = nextTarget(ex, lo, timed, l, prefs, day(at));
    const got = `${r.n}${r.kg ? ` @ ${+r.kg.toFixed(1)}` : ''} ${r.why}`;
    if (got !== want) fail(`${name}: ${got}, expected ${want}`);
  }
}

expect('first time', 'bench', 8, [], 0, '8 start');
expect('target reached', 'bench', 8, [[0, 40, 8]], 3, '9 @ 40 reps');
expect('did more than asked', 'bench', 8, [[0, 40, 10]], 3, '11 @ 40 reps');
expect('top of the range', 'bench', 8, [[0, 40, 11, { goal: 11 }]], 3, '8 @ 42.5 weight');
expect('legs go up faster', 'bbsquat', 5, [[0, 60, 7, { goal: 7 }]], 3, '5 @ 65 weight');
expect('user chose a heavier weight', 'bench', 8, [[0, 50, 8]], 3, '9 @ 50 reps');
expect('missed once', 'bench', 8, [[0, 40, 8, { goal: 10 }]], 3, '9 @ 40 again');
expect('below the range once', 'bench', 8, [[0, 40, 5]], 3, '8 @ 40 again');
expect('below the range twice', 'bench', 8, [[0, 40, 5], [3, 40, 6]], 6, '8 @ 35 lighter');
expect('stuck three times', 'bench', 8, [[0, 40, 9, { goal: 10 }], [3, 40, 9, { goal: 10 }], [6, 40, 9, { goal: 10 }]], 9, '8 @ 35 lighter');
expect('bar only', 'bench', 8, [[0, 20, 5], [3, 20, 6]], 6, '7 @ 20 again');
expect('maximum effort', 'bench', 8, [[0, 40, 9, { goal: 9, rpe: 10 }]], 3, '9 @ 40 again');
expect('not all sets', 'bench', 8, [[0, 40, 9, { goal: 9, sets: 1 }]], 3, '9 @ 40 again');
expect('not all sets is no failure', 'bench', 8, [[0, 40, 8, { sets: 1 }], [3, 40, 8, { sets: 1 }], [6, 40, 8, { sets: 1 }]], 9, '8 @ 40 again');
expect('after a break', 'bench', 8, [[0, 40, 11, { goal: 11 }]], 30, '8 @ 35 back');
expect('older log without targets', 'bench', 8, [[0, 40, 8, { plain: true }]], 3, '8 @ 40 seed');
expect('same lift with fewer reps', 'bench', 5, [[0, 40, 10, { lo: 10 }]], 3, '5 @ 42.5 seed');
expect('same lift with more reps', 'bench', 12, [[0, 60, 5, { lo: 5 }]], 3, '12 @ 50 seed');
expect('big dumbbell jump needs more reps', 'lateral', 12, [[0, 5, 16, { goal: 16 }]], 3, '17 @ 5 reps');
expect('light dumbbell', 'lateral', 12, [[0, 5, 18, { goal: 18 }]], 3, '12 @ 6 weight');
expect('next own kettlebell', 'goblet', 8, [[0, 12, 13, { goal: 13 }]], 3, '8 @ 16 weight');
expect('no heavier kettlebell', 'goblet', 8, [[0, 16, 13, { goal: 13 }]], 3, '14 @ 16 reps');
expect('kettlebell outgrown', 'goblet', 8, [[0, 16, 16, { goal: 16 }]], 3, '16 @ 16 top');
expect('no lighter kettlebell', 'goblet', 8, [[0, 8, 4], [3, 8, 5]], 6, '6 @ 8 again');
expect('push-ups', 'pushup', 8, [[0, undefined, 8]], 3, '9 reps');
expect('push-ups too hard', 'pushup', 8, [[0, undefined, 3]], 3, '4 again');
expect('push-ups at the top', 'pushup', 8, [[0, undefined, 16, { goal: 16 }]], 3, '16 top');
expect('push-ups after a break', 'pushup', 8, [[0, undefined, 15, { goal: 15 }]], 40, '12 back');
expect('plank', 'plank', 30, [[0, undefined, 30]], 3, '35 reps');
expect('carry', 'farmers', 30, [[0, 40, 45, { goal: 45 }]], 3, '30 @ 45 weight');
const lb = (v: number) => v / 2.20462;
expect('pounds', 'bench', 8, [[0, lb(100), 11, { goal: 11 }]], 3, `8 @ ${lb(105).toFixed(1)} weight`, { unit: 'imperial', bells: [] });

// whole plans: 16 weeks where everything goes well, badly, or up and down
let runs = 0;
for (const goal of GOALS)
  for (const level of [1, 2, 3] as Level[])
    for (const preset of EQUIP_PRESETS)
      for (const mood of ['good', 'bad', 'mixed'] as const) {
        runs++;
        const plan = buildPlan({ goal, level, equipment: preset.equipment, days: [0, 2, 4], disciplines: [] }, 1);
        const before = JSON.stringify(plan);
        let log: LogEntry[] = [];
        const first = new Map<string, number>();
        for (let w = 0; w < 16; w++)
          plan.sessions.forEach((s, si) => {
            const date = day(w * 7 + si * 2);
            const work = planContent(plan, { log, settings: metric, today: date }).workouts[s.id];
            const sets = loggableItems(work).flatMap((i): LoggedSet[] => {
              if (!i.goal) return [];
              const e = EXERCISE_BY_ID[i.ex];
              const tag = `${goal} L${level} ${preset.id} ${mood} ${i.ex} week ${w + 1}`;
              const { n, lo } = i.goal;
              if (!(n >= 1) || n > lo * 2) fail(`${tag}: asks for ${n} (plan starts with ${lo})`);
              const kg = i.auto?.kg;
              if (e.weighted && w > 0 && !(kg! > 0 && kg! < 400)) fail(`${tag}: weight ${kg}`);
              if (kg && e.equipment === 'kettlebell' && !metric.bells.includes(kg)) fail(`${tag}: no such kettlebell ${kg}`);
              const key = `${i.ex}/${lo}`;
              const use = e.weighted ? (kg ?? (e.equipment === 'kettlebell' ? 12 : 30)) : undefined;
              if (!first.has(key)) first.set(key, use ?? n);
              if (w === 15) {
                const start = first.get(key)!;
                if (mood === 'good' && (use ?? n) < start) fail(`${tag}: went down`);
                if (mood === 'good' && use === start && n <= lo) fail(`${tag}: no progress`);
                if (mood === 'bad' && (use ?? n) > start) fail(`${tag}: went up`);
              }
              const did = mood === 'good' ? n : mood === 'bad' ? Math.max(1, Math.floor(n * 0.6)) : (w + si) % 3 ? n : Math.max(1, n - 2);
              return [{ ex: i.ex, reps: i.seconds ? 0 : did, seconds: i.seconds ? did : undefined, sets: i.sets, weightKg: use, goal: i.goal }];
            });
            log = [{ id: `${w}-${si}`, date, finishedAt: date, discipline: work.discipline, title: '', durationSec: 1, sets }, ...log];
          });
        if (JSON.stringify(plan) !== before) fail('the stored plan was changed');
      }

// a workout from the watch counts the same way
const plan = buildPlan({ goal: 'strength', level: 2, equipment: ['barbell'], days: [0], disciplines: [] }, 1);
const w = planContent(plan, { log: [], settings: metric, today: day(0) }).workouts[plan.sessions[0].id];
const lift = loggableItems(w)[0];
const watch = (reps: number[]) =>
  logFromWatch({ id: 'x', w: w.id, title: '', disc: 'gym', start: '', end: `${day(0)}T12:00:00Z`, dur: 1, done: false, sets: reps.map((r) => ({ ex: lift.ex, reps: r, kg: 60 })) }, () => w);
const after = (reps: number[]) => nextTarget(lift.ex, lift.goal!.lo, false, [watch(reps)], metric, day(2));
const full = Array<number>(lift.sets).fill(lift.reps);
if (after(full).n !== lift.reps + 1) fail('watch: a finished exercise does not progress');
if (after([...full.slice(1), lift.reps - 2]).why !== 'again') fail('watch: a weak last set was ignored');
if (after(full.slice(1)).why !== 'again') fail('watch: a missing set was ignored');
if (watch(full).sets.some((s) => s.ex !== lift.ex && !s.seconds)) fail('watch: exercises that were not done are in the log');

console.log(`${runs} plans simulated for 16 weeks`);
if (errors) {
  console.error(`${errors} problems`);
  process.exit(1);
}
console.log('✓ progression OK');
