import { EXERCISE_BY_ID } from '@/data/exercises';
import { PROGRAM_BY_ID, WORKOUT_BY_ID } from '@/data/programs';
import { withTargets } from './progress';
import { DICTS, pick, type Key } from './i18n';
import type { Block, BlockItem, Discipline, Equipment, Goal, L10n, Lang, Level, LogEntry, MyPlan, MySession, Program, SessionKind, Settings, Workout } from './types';

/**
 * Builds a personal plan from goal, experience, equipment and training days.
 * Pure and deterministic: the same answers always give the same plan. Nothing leaves the phone.
 */
export interface PlanAnswers {
  goal: Goal;
  level: Level;
  equipment: Equipment[];
  /** 0 = Monday */
  days: number[];
  /** what the user likes – only breaks ties between similar exercises */
  disciplines: Discipline[];
}

export const GOALS: Goal[] = ['strength', 'muscle', 'weightloss', 'fitness', 'health'];
const PLAN_WEEKS = 8;

// ── exercise choice ────────────────────────────────────────────────────

/** Movement patterns → exercises that train them, best first. */
const PATTERNS = {
  squat: ['bbsquat', 'legpress', 'goblet', 'pistol', 'squat', 'jumpsquat'],
  hinge: ['bbdeadlift', 'rdl', 'kbdeadlift', 'hipthrust', 'glutebridge'],
  lunge: ['lunge'],
  posterior: ['hipthrust', 'legcurl', 'rdl', 'kbdeadlift', 'glutebridge'],
  hpush: ['bench', 'dbpress', 'dip', 'pushup'],
  vpush: ['ohp', 'logpress', 'kbpress', 'pikepush', 'lateral', 'halo', 'pushup'],
  hpull: ['bbrow', 'cablerow', 'dbrow', 'kbrow', 'ringrow', 'invrow'],
  vpull: ['pullup', 'chinup', 'latpull', 'negpullup', 'superman'],
  side: ['lateral', 'halo'],
  biceps: ['curl'],
  triceps: ['triceps'],
  carry: ['farmers', 'sledpush', 'sbclean'],
  core: ['plank', 'sideplank', 'legraise', 'hollow'],
} as const;
type Pattern = keyof typeof PATTERNS;
/** Isolation work that only stands in for an overhead press when there is no real one. */
const STAND_IN = ['lateral', 'halo'];
type Role = 'main' | 'second' | 'extra';

/** How well a kind of equipment serves a goal. */
const FIT: Record<Goal, Partial<Record<Equipment, number>>> = {
  strength: { barbell: 8, strongman: 6, dumbbell: 5, kettlebell: 5, machine: 4, sandbag: 4, sled: 4, pullupbar: 6, dipbars: 4 },
  muscle: { barbell: 6, dumbbell: 6, machine: 6, kettlebell: 4, strongman: 3, sandbag: 3, sled: 3, pullupbar: 5, dipbars: 4 },
  weightloss: { dumbbell: 5, machine: 5, kettlebell: 5, barbell: 4, pullupbar: 3, dipbars: 2, sandbag: 3, sled: 4, strongman: 2 },
  fitness: { kettlebell: 5, dumbbell: 4, machine: 3, sandbag: 4, sled: 4, barbell: 2, pullupbar: 3, dipbars: 2, strongman: 2 },
  health: { machine: 5, dumbbell: 5, kettlebell: 4, pullupbar: 3, barbell: 2, dipbars: 1, sandbag: 1, sled: 1, strongman: 1 },
};

const has = (a: PlanAnswers, e: Equipment) => e === 'none' || a.equipment.includes(e);

/** Beginners may get a harder lift only if it is loaded (it can start light); never a bodyweight skill they cannot do yet. */
function allowed(id: string, a: PlanAnswers): boolean {
  const e = EXERCISE_BY_ID[id];
  if (!has(a, e.equipment)) return false;
  return e.level <= a.level || (e.weighted && e.level === 2);
}

function score(id: string, rank: number, a: PlanAnswers, role: Role, used: Map<string, number>): number {
  const e = EXERCISE_BY_ID[id];
  let s = FIT[a.goal][e.equipment] ?? 0;
  s -= rank * 0.5;
  if (e.level > a.level) s -= 4;
  if (a.disciplines.includes(e.discipline)) s += 1.5;
  // variety through the week – but strength needs the same main lifts often
  if (!(a.goal === 'strength' && role === 'main')) s -= 2.5 * (used.get(id) ?? 0);
  return s;
}

function choose(p: Pattern, role: Role, a: PlanAnswers, inSession: Set<string>, used: Map<string, number>): string | null {
  let best: string | null = null;
  let bestScore = -Infinity;
  PATTERNS[p].forEach((id, rank) => {
    if (inSession.has(id) || !allowed(id, a)) return;
    const s = score(id, rank, a, role, used) - (p === 'vpush' && STAND_IN.includes(id) ? 4 : 0);
    if (s > bestScore) {
      best = id;
      bestScore = s;
    }
  });
  return best;
}

// ── sets, reps, rest ───────────────────────────────────────────────────

type Dose = [sets: number, reps: number, rest: number];
const byLevel = <V,>(l: Level, v: readonly [V, V, V]): V => v[l - 1];

const DOSE: Record<Goal, Record<Role, readonly [Dose, Dose, Dose]>> = {
  strength: {
    main: [[3, 6, 150], [4, 5, 180], [5, 5, 180]],
    second: [[3, 8, 120], [3, 8, 120], [4, 6, 120]],
    extra: [[2, 12, 60], [3, 10, 75], [3, 10, 75]],
  },
  muscle: {
    main: [[3, 10, 90], [4, 8, 120], [4, 8, 120]],
    second: [[3, 10, 90], [3, 10, 90], [4, 10, 90]],
    extra: [[2, 12, 60], [3, 12, 60], [3, 12, 60]],
  },
  // enough weight and sets to keep the muscle while losing weight
  weightloss: {
    main: [[3, 10, 75], [3, 10, 75], [4, 10, 75]],
    second: [[2, 12, 60], [3, 12, 60], [3, 12, 60]],
    extra: [[2, 12, 45], [2, 12, 45], [3, 12, 45]],
  },
  fitness: {
    main: [[3, 12, 60], [3, 12, 45], [4, 12, 45]],
    second: [[2, 12, 60], [3, 12, 45], [3, 12, 45]],
    extra: [[2, 12, 45], [2, 15, 30], [3, 15, 30]],
  },
  health: {
    main: [[2, 10, 75], [3, 10, 75], [3, 10, 75]],
    second: [[2, 10, 75], [2, 10, 75], [3, 10, 75]],
    extra: [[2, 10, 60], [2, 12, 60], [2, 12, 60]],
  },
};

/** Bodyweight reps depend on what the person can do, not on the goal. */
const BW_REPS: Record<string, readonly [number, number, number]> = {
  pushup: [8, 12, 20], squat: [12, 20, 25], jumpsquat: [8, 10, 12], lunge: [8, 10, 12], glutebridge: [12, 15, 20], superman: [10, 12, 15],
  pullup: [3, 5, 8], chinup: [3, 5, 8], negpullup: [4, 5, 5], dip: [5, 8, 12], pikepush: [6, 8, 10], invrow: [8, 10, 12], ringrow: [8, 10, 12],
  pistol: [3, 3, 5], legraise: [6, 8, 12],
};
const HOLD: Record<string, readonly [number, number, number]> = {
  plank: [30, 45, 60], sideplank: [20, 30, 45], hollow: [15, 20, 30], farmers: [30, 30, 40], sledpush: [20, 20, 25],
};

function strengthBlock(ex: string, role: Role, a: PlanAnswers): Block {
  let [sets, reps, rest] = byLevel(a.level, DOSE[a.goal][role]);
  if (ex === 'bbdeadlift') {
    // heavy on the back: fewer sets, never high reps
    sets = Math.min(sets, 3);
    reps = Math.min(reps, 8);
  }
  if (ex === 'sbclean') reps = Math.min(reps, 6);
  if (BW_REPS[ex]) {
    reps = byLevel(a.level, BW_REPS[ex]);
    // long breaks only pay off for the heavy bodyweight lifts
    if (!['pullup', 'chinup', 'dip', 'pistol'].includes(ex)) rest = Math.min(rest, 90);
  }
  const item: BlockItem = HOLD[ex] ? { ex, reps: 0, seconds: byLevel(a.level, HOLD[ex]) } : { ex, reps };
  return { kind: 'sets', sets, rest: HOLD[ex] ? Math.min(rest, 60) : rest, items: [item] };
}

// ── what a session is made of ──────────────────────────────────────────

type Slot = [Pattern, Role];
/** Variants A, B, C… of each strength session. */
const SLOTS: Record<'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs', Slot[][]> = {
  full: [
    [['squat', 'main'], ['hpush', 'main'], ['hpull', 'second'], ['posterior', 'extra'], ['core', 'extra'], ['biceps', 'extra']],
    [['hinge', 'main'], ['vpush', 'main'], ['vpull', 'second'], ['lunge', 'extra'], ['core', 'extra'], ['triceps', 'extra']],
    [['squat', 'main'], ['hpush', 'main'], ['vpull', 'second'], ['hinge', 'second'], ['carry', 'extra'], ['core', 'extra']],
  ],
  upper: [
    [['hpush', 'main'], ['hpull', 'main'], ['vpush', 'second'], ['vpull', 'second'], ['biceps', 'extra'], ['triceps', 'extra']],
    [['vpush', 'main'], ['vpull', 'main'], ['hpush', 'second'], ['hpull', 'second'], ['side', 'extra'], ['biceps', 'extra']],
  ],
  lower: [
    [['squat', 'main'], ['hinge', 'second'], ['lunge', 'extra'], ['posterior', 'extra'], ['core', 'extra']],
    [['hinge', 'main'], ['squat', 'second'], ['posterior', 'extra'], ['carry', 'extra'], ['core', 'extra'], ['lunge', 'extra']],
  ],
  push: [
    [['hpush', 'main'], ['vpush', 'second'], ['hpush', 'second'], ['side', 'extra'], ['triceps', 'extra']],
    [['vpush', 'main'], ['hpush', 'second'], ['hpush', 'second'], ['side', 'extra'], ['triceps', 'extra']],
  ],
  pull: [
    [['hpull', 'main'], ['vpull', 'second'], ['hpull', 'second'], ['biceps', 'extra'], ['core', 'extra']],
    [['vpull', 'main'], ['hpull', 'second'], ['vpull', 'second'], ['biceps', 'extra'], ['core', 'extra']],
  ],
  legs: [
    [['squat', 'main'], ['hinge', 'second'], ['lunge', 'extra'], ['posterior', 'extra'], ['core', 'extra']],
    [['hinge', 'main'], ['squat', 'second'], ['posterior', 'extra'], ['lunge', 'extra'], ['core', 'extra']],
  ],
};
type StrengthKind = keyof typeof SLOTS;
const isStrength = (k: SessionKind): k is StrengthKind => k in SLOTS;

function strengthBlocks(kind: StrengthKind, nth: number, a: PlanAnswers, used: Map<string, number>): Block[] {
  const max = byLevel(a.level, [5, 5, 6]);
  const inSession = new Set<string>();
  const blocks: Block[] = [];
  // with little equipment some slots stay empty – core work fills the session up to four exercises
  const slots: Slot[] = [...SLOTS[kind][nth % SLOTS[kind].length], ['core', 'extra'], ['core', 'extra']];
  const planned = slots.length - 2;
  for (const [i, [pattern, role]] of slots.entries()) {
    if (blocks.length >= (i < planned ? max : 4)) break;
    const ex = choose(pattern, role, a, inSession, used);
    if (!ex) continue;
    inSession.add(ex);
    used.set(ex, (used.get(ex) ?? 0) + 1);
    blocks.push(strengthBlock(ex, role, a));
  }
  if (a.goal === 'weightloss') blocks.push(finisher(nth, a));
  return blocks;
}

/** Losing weight: every strength session ends with ten easy minutes, so there is cardio even in a short week. */
const finisher = (nth: number, a: PlanAnswers): Block => ({ kind: 'steady', minutes: 10, items: [{ ex: has(a, 'cardio') ? (nth % 2 ? 'rower' : 'bike') : 'walk', reps: 0 }] });

const walk5: Block = { kind: 'steady', minutes: 5, items: [{ ex: 'walk', reps: 0 }] };

/** Odd ones are a circuit, even ones intervals on a machine or outside. */
function conditioning(nth: number, a: PlanAnswers): Block[] {
  if (nth % 2 === 0) {
    const first = (ids: string[]) => ids.find((id) => has(a, EXERCISE_BY_ID[id].equipment) && EXERCISE_BY_ID[id].level <= a.level);
    // beginners who want to lose weight get the circuit without jumps, which is easier on the joints
    const lowImpact = a.goal === 'weightloss' && a.level === 1;
    const items = lowImpact ? [first(['swing2', 'lunge']), 'pushup', 'squat', 'mountain', 'glutebridge'] : [first(['swing2', 'boxjump', 'burpee', 'jacks']), first(['pushup']), first(['jumpsquat', 'squat']), first(['mountain']), first(['jumprope', 'highknees'])];
    return [
      {
        kind: 'interval',
        rounds: byLevel(a.level, [3, 4, 5]),
        work: byLevel(a.level, [30, 35, 40]),
        rest: byLevel(a.level, [30, 25, 20]),
        items: items.filter((x): x is string => !!x).map((ex) => ({ ex, reps: 0 })),
      },
    ];
  }
  if (has(a, 'cardio')) {
    const easy: Block = { kind: 'steady', minutes: 5, items: [{ ex: 'bike', reps: 0 }] };
    return [easy, { kind: 'interval', rounds: byLevel(a.level, [6, 6, 8]), work: byLevel(a.level, [60, 120, 120]), rest: byLevel(a.level, [90, 90, 60]), items: [{ ex: 'bike', reps: 0 }] }, easy];
  }
  return [
    walk5,
    { kind: 'interval', rounds: byLevel(a.level, [8, 7, 6]), work: byLevel(a.level, [60, 120, 180]), rest: byLevel(a.level, [90, 60, 60]), restLabel: 'walk', items: [{ ex: 'jog', reps: 0 }] },
    walk5,
  ];
}

function easyCardio(nth: number, a: PlanAnswers): Block[] {
  const extra = a.goal === 'weightloss' ? 10 : 0;
  const minutes = byLevel(a.level, [20, 30, 40]) + extra;
  if (has(a, 'cardio')) return [{ kind: 'steady', minutes, items: [{ ex: nth % 2 ? 'rower' : 'bike', reps: 0 }] }];
  if (a.level === 1) return [{ kind: 'steady', minutes: 30 + extra, items: [{ ex: 'walk', reps: 0 }] }];
  return [walk5, { kind: 'steady', minutes: minutes - 5, items: [{ ex: 'jog', reps: 0 }] }];
}

/** The post-workout stretch, twice through, as a session of its own. */
const mobility = (): Block[] => WORKOUT_BY_ID.mob_recovery.blocks.map((b) => (b.kind === 'interval' ? { ...b, rounds: 2 } : b));

// ── the week ───────────────────────────────────────────────────────────

const FITNESS_WEEK: SessionKind[][] = [
  ['full'],
  ['full', 'cond'],
  ['full', 'cond', 'full'],
  ['full', 'cond', 'full', 'cond'],
  ['full', 'cond', 'full', 'cond', 'full'],
  ['full', 'cond', 'full', 'mob', 'cond', 'full'],
  ['full', 'cond', 'full', 'mob', 'cond', 'full', 'mob'],
];
/** Two or three strength days protect the muscle, the rest burns energy. */
const WEIGHTLOSS_WEEK: SessionKind[][] = [
  ['full'],
  ['full', 'full'],
  ['full', 'cardio', 'full'],
  ['full', 'cond', 'full', 'cardio'],
  ['full', 'cardio', 'full', 'cond', 'full'],
  ['full', 'cardio', 'full', 'cond', 'full', 'cardio'],
  ['full', 'cardio', 'full', 'cond', 'full', 'cardio', 'mob'],
];
const HEALTH_WEEK: SessionKind[][] = [
  ['full'],
  ['full', 'full'],
  ['full', 'cardio', 'full'],
  ['full', 'cardio', 'full', 'mob'],
  ['full', 'cardio', 'full', 'cardio', 'mob'],
  ['full', 'cardio', 'full', 'mob', 'full', 'cardio'],
  ['full', 'cardio', 'full', 'mob', 'full', 'cardio', 'mob'],
];

/** Kinds of session for each training day, in order. */
export function weekLayout(a: PlanAnswers): SessionKind[] {
  const n = Math.min(7, Math.max(1, a.days.length));
  if (a.goal === 'weightloss') return WEIGHTLOSS_WEEK[n - 1];
  if (a.goal === 'fitness') return FITNESS_WEEK[n - 1];
  if (a.goal === 'health') return HEALTH_WEEK[n - 1];

  const loaded = a.equipment.some((e) => e === 'barbell' || e === 'dumbbell' || e === 'machine' || e === 'kettlebell');
  const gym = has(a, 'barbell') || has(a, 'machine');
  // more lifting than this does not help at that level or with that equipment – the other days are for recovery
  const cap = !loaded ? 3 : !gym ? 4 : byLevel(a.level, [4, 5, 6]);
  const s = Math.min(n, cap);
  const lifting: SessionKind[] =
    s <= 3 ? Array<SessionKind>(s).fill('full')
    : s === 4 ? ['upper', 'lower', 'upper', 'lower']
    : s === 5 ? ['upper', 'lower', 'push', 'pull', 'legs']
    : ['push', 'pull', 'legs', 'push', 'pull', 'legs'];

  // spread the lighter days evenly between the lifting days
  const light = n - s;
  const out: SessionKind[] = [];
  let next = 0;
  lifting.forEach((k, i) => {
    out.push(k);
    while (next < light && Math.ceil(((next + 1) * s) / (light + 1)) === i + 1) {
      out.push(next % 2 ? 'cardio' : 'mob');
      next++;
    }
  });
  return out;
}

/** Rough length, rounded to 5 minutes. */
function estimateMinutes(blocks: Block[]): number {
  let sec = 0;
  for (const b of blocks) {
    sec += 20;
    if (b.kind === 'interval') sec += b.rounds * b.items.length * (b.work + b.rest);
    else if (b.kind === 'sets') for (const i of b.items) sec += b.sets * ((i.seconds ?? i.reps * 4) * (EXERCISE_BY_ID[i.ex].unilateral ? 2 : 1) + b.rest);
    else sec += b.minutes * 60;
  }
  return Math.max(5, Math.round(sec / 300) * 5);
}

export function buildPlan(a: PlanAnswers, now = Date.now()): MyPlan {
  const kinds = weekLayout(a);
  const id = `my-${now.toString(36)}`;
  const used = new Map<string, number>();
  const seen: Partial<Record<SessionKind, number>> = {};
  const sessions = kinds.map((kind, i): MySession => {
    const nth = seen[kind] ?? 0;
    seen[kind] = nth + 1;
    const blocks = isStrength(kind) ? strengthBlocks(kind, nth, a, used) : kind === 'cond' ? conditioning(nth, a) : kind === 'cardio' ? easyCardio(nth, a) : mobility();
    const variant = kinds.filter((k) => k === kind).length > 1 ? 'ABCDEFG'[nth] : undefined;
    const main = EXERCISE_BY_ID[(blocks.find((b) => b !== walk5) ?? blocks[0]).items[0].ex];
    return { id: `${id}-${i}`, kind, variant, discipline: main.discipline, blocks, minutes: estimateMinutes(blocks) };
  });
  return { id, createdAt: now, goal: a.goal, level: a.level, equipment: [...a.equipment], days: [...a.days], weeks: PLAN_WEEKS, sessions };
}

// ── stored plan → what the screens use ─────────────────────────────────

const LANGS = Object.keys(DICTS) as Lang[];
const l10n = (f: (l: Lang) => string) => Object.fromEntries(LANGS.map((l) => [l, f(l)])) as L10n;

function toWorkout(s: MySession, h?: History): Workout {
  const exs = [...new Set(s.blocks.flatMap((b) => b.items.map((i) => i.ex)))].filter((x) => EXERCISE_BY_ID[x]).slice(0, 3);
  return {
    id: s.id,
    discipline: s.discipline,
    name: l10n((l) => DICTS[l][`my.kind.${s.kind}` as Key] + (s.variant ? ` ${s.variant}` : '')),
    focus: l10n((l) => exs.map((x) => pick(EXERCISE_BY_ID[x].name, l)).join(', ')),
    blocks: h ? withTargets(s.blocks, h.log, h.settings, h.today) : s.blocks,
    minutes: s.minutes,
  };
}

/** What the automatic progression is worked out from. */
export interface History {
  log: LogEntry[];
  settings: Pick<Settings, 'unit' | 'bells'>;
  today: string;
}

export interface MyContent {
  program: Program | null;
  workouts: Record<string, Workout>;
}

/** Names are looked up when shown, so the plan follows a change of language. With a history the sets carry today's targets. */
export function planContent(p: MyPlan | null | undefined, h?: History): MyContent {
  if (!p) return { program: null, workouts: {} };
  const workouts = p.sessions.map((s) => toWorkout(s, h));
  const needed = new Set(p.sessions.flatMap((s) => s.blocks.flatMap((b) => b.items.map((i) => EXERCISE_BY_ID[i.ex]?.equipment))));
  return {
    program: {
      id: p.id,
      discipline: p.sessions[0].discipline,
      equipment: p.equipment.filter((e) => needed.has(e)),
      name: l10n((l) => DICTS[l]['my.name']),
      description: l10n((l) => `${DICTS[l][`my.goal.${p.goal}` as Key]}. ${DICTS[l][`my.why.${p.goal}` as Key]}`),
      level: p.level,
      weeks: p.weeks,
      perWeek: p.sessions.length,
      sessions: p.sessions.map((s) => s.id),
      // every weekday keeps its own session, also when the plan starts mid-week
      weekly: [p.sessions.map((s) => s.id)],
    },
    workouts: Object.fromEntries(workouts.map((w) => [w.id, w])),
  };
}

/** Built-in or personal workout. */
export const findWorkout = (id: string | undefined, my: MyContent): Workout | undefined => (id ? (WORKOUT_BY_ID[id] ?? my.workouts[id]) : undefined);
export const findProgram = (id: string | undefined, my: MyContent): Program | undefined => (id ? (PROGRAM_BY_ID[id] ?? (my.program?.id === id ? my.program : undefined)) : undefined);
