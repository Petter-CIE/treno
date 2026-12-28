// Checks the personal plan for every goal × level × number of days × equipment: `npx tsx --tsconfig tsconfig.json scripts/check-planner.ts`
// Add `--print` to see a few sample plans.
import { EQUIPMENT, EQUIP_PRESETS, EXERCISE_BY_ID } from '../src/data/exercises';
import { translate } from '../src/lib/i18n';
import { buildPlan, findProgram, findWorkout, GOALS, planContent } from '../src/lib/planner';
import { merge, type Data } from '../src/lib/sync';
import type { Equipment, Level, MyPlan } from '../src/lib/types';
import { buildSteps } from '../src/lib/workout';

let errors = 0;
let plans = 0;
const fail = (m: string) => {
  errors++;
  if (errors <= 30) console.error('✗', m);
};

const equipmentSets: Equipment[][] = [...EQUIP_PRESETS.map((p) => p.equipment), ...EQUIPMENT.map((e) => [e]), ...EQUIPMENT.flatMap((a, i) => EQUIPMENT.slice(i + 1).map((b) => [a, b]))];
const PULL = ['bbrow', 'cablerow', 'dbrow', 'kbrow', 'ringrow', 'invrow', 'pullup', 'chinup', 'latpull', 'negpullup', 'superman'];
const JUMPS = ['jacks', 'highknees', 'jumprope', 'burpee', 'boxjump', 'jumpsquat', 'jog', 'sprint'];

for (const goal of GOALS)
  for (const level of [1, 2, 3] as Level[])
    for (let n = 1; n <= 7; n++)
      for (const equipment of equipmentSets) {
        plans++;
        const answers = { goal, level, equipment, days: Array.from({ length: n }, (_, i) => i), disciplines: [] };
        const p = buildPlan(answers, 1);
        const tag = `${goal} L${level} ${n}d [${equipment}]`;
        if (JSON.stringify(p) !== JSON.stringify(buildPlan(answers, 1))) fail(`${tag}: not deterministic`);
        if (p.sessions.length !== n) fail(`${tag}: ${p.sessions.length} sessions`);
        const lifting = p.sessions.filter((s) => !['cond', 'cardio', 'mob'].includes(s.kind));
        const all = lifting.flatMap((s) => s.blocks.flatMap((b) => b.items.map((i) => i.ex)));
        if (!all.some((x) => EXERCISE_BY_ID[x].muscle === 'legs')) fail(`${tag}: no legs`);
        if (!all.some((x) => PULL.includes(x))) fail(`${tag}: no back`);
        if (!all.some((x) => ['chest', 'shoulders'].includes(EXERCISE_BY_ID[x].muscle))) fail(`${tag}: no push`);
        for (const s of p.sessions) {
          if (s.minutes < 10 || s.minutes > 90) fail(`${tag}: ${s.kind} takes ${s.minutes} min`);
          for (const b of s.blocks)
            for (const i of b.items) {
              const e = EXERCISE_BY_ID[i.ex];
              if (!e) { fail(`${tag}: unknown ${i.ex}`); continue; }
              if (e.equipment !== 'none' && !equipment.includes(e.equipment)) fail(`${tag}: ${i.ex} needs ${e.equipment}`);
              if (e.level > level && !(e.weighted && e.level === 2)) fail(`${tag}: ${i.ex} too hard`);
              if (b.kind === 'sets' && !i.reps && !i.seconds) fail(`${tag}: ${i.ex} has no reps`);
            }
        }
        for (const s of lifting) {
          const exs = s.blocks.flatMap((b) => b.items.map((i) => i.ex));
          if (exs.length < 4) fail(`${tag}: ${s.kind} has only ${exs.length} exercises`);
          if (new Set(exs).size !== exs.length) fail(`${tag}: ${s.kind} repeats an exercise`);
        }
        if (goal === 'weightloss') {
          for (const s of lifting) if (s.blocks[s.blocks.length - 1].kind !== 'steady') fail(`${tag}: ${s.kind} does not end with cardio`);
          if (lifting.length < Math.min(n, 2)) fail(`${tag}: too little strength work`);
          if (level === 1 && p.sessions.some((s) => s.blocks.some((b) => b.items.some((i) => JUMPS.includes(i.ex))))) fail(`${tag}: jumps for a beginner`);
        }
        const c = planContent(p);
        for (const s of c.program!.sessions) {
          const w = findWorkout(s, c);
          if (!w || !buildSteps(w, 'cs', (k, v) => translate('cs', k, v)).length) fail(`${tag}: ${s} cannot be played`);
        }
        if (findProgram(p.id, c) !== c.program) fail(`${tag}: program not found`);
      }

// backup: the newer plan wins on both phones, and a backup from before this feature keeps the local one
const base = { settings: {} as Data['settings'], plan: [], log: [], program: null };
const mk = (now: number): MyPlan => buildPlan({ goal: 'health', level: 1, equipment: [], days: [0], disciplines: [] }, now);
const [older, newer] = [mk(1), mk(2)];
if (merge({ ...base, myPlan: older }, { ...base, myPlan: newer }).myPlan !== newer) fail('sync: newer remote plan lost');
if (merge({ ...base, myPlan: newer }, { ...base, myPlan: older }).myPlan !== newer) fail('sync: newer local plan lost');
if (merge({ ...base, myPlan: older }, base).myPlan !== older) fail('sync: local plan lost');

if (process.argv.includes('--print')) {
  const show = (goal: (typeof GOALS)[number], level: Level, n: number, preset: string) => {
    const p = buildPlan({ goal, level, equipment: EQUIP_PRESETS.find((x) => x.id === preset)!.equipment, days: Array.from({ length: n }, (_, i) => i), disciplines: [] });
    console.log(`\n${goal} · level ${level} · ${n} days · ${preset}`);
    for (const s of p.sessions)
      console.log(`  ${s.kind}${s.variant ?? ''} ${s.minutes}': ${s.blocks.map((b) => `${b.items.map((i) => i.ex).join('+')} ${b.kind === 'sets' ? `${b.sets}×${b.items[0].reps || `${b.items[0].seconds}s`}/${b.rest}` : b.kind === 'interval' ? `${b.rounds}×${b.work}/${b.rest}` : `${b.minutes}'`}`).join(', ')}`);
  };
  show('strength', 1, 3, 'fullgym'); show('strength', 3, 4, 'fullgym'); show('muscle', 2, 5, 'fullgym'); show('muscle', 3, 6, 'fullgym'); show('muscle', 1, 3, 'home');
  show('muscle', 2, 4, 'homegym'); show('fitness', 1, 4, 'home'); show('fitness', 2, 3, 'homegym'); show('weightloss', 1, 3, 'home'); show('weightloss', 1, 4, 'home'); show('weightloss', 2, 5, 'fullgym'); show('weightloss', 3, 7, 'homegym'); show('health', 1, 5, 'fullgym'); show('strength', 2, 3, 'park'); show('strength', 2, 4, 'strongman');
}

console.log(`${plans} plans checked`);
if (errors) {
  console.error(`${errors} problems`);
  process.exit(1);
}
console.log('✓ planner OK');
