export type BaseLang = 'cs' | 'nb' | 'en';
export type ExtraLang = 'de' | 'es' | 'fr' | 'pt' | 'it' | 'pl' | 'sv' | 'da' | 'fi';
export type Lang = BaseLang | ExtraLang;
/** Built-in texts always have cs/nb/en; other languages come from src/locales and fall back to English. */
export type L10n = Record<BaseLang, string> & Partial<Record<ExtraLang, string>>;

export type Discipline = 'kettlebell' | 'gym' | 'bodyweight' | 'calisthenics' | 'cardio' | 'running' | 'mobility';
export type Muscle = 'legs' | 'chest' | 'back' | 'shoulders' | 'arms' | 'core' | 'fullbody' | 'cardio';
export type Equipment =
  | 'kettlebell' | 'dumbbell' | 'barbell' | 'machine' | 'cardio' | 'pullupbar' | 'dipbars' | 'rings' | 'band' | 'jumprope' | 'box'
  | 'sandbag' | 'sled' | 'strongman' | 'none';
export type Metric = 'reps' | 'time' | 'distance';
export type Level = 1 | 2 | 3;

export interface Exercise {
  id: string;
  name: L10n;
  discipline: Discipline;
  muscle: Muscle;
  equipment: Equipment;
  level: Level;
  metric: Metric;
  /** logs a load (kg) */
  weighted: boolean;
  unilateral?: boolean;
  muscles: L10n;
  cues: Record<BaseLang, string[]> & Partial<Record<ExtraLang, string[]>>;
}

/** Why the target is what it is (src/lib/progress.ts). */
export type Why = 'start' | 'seed' | 'reps' | 'weight' | 'again' | 'lighter' | 'back' | 'top';

/** Automatic progression: worked out from the log whenever the personal plan is shown, never stored in the plan. */
export interface Auto {
  /** reps (seconds) the plan starts with */
  lo: number;
  /** suggested weight; missing = the user picks the first one */
  kg?: number;
  why: Why;
}

export interface BlockItem {
  ex: string;
  reps: number;
  seconds?: number;
  auto?: Auto;
}

export type Block =
  | { kind: 'emom'; minutes: number; items: BlockItem[] } // items alternate minute by minute
  | { kind: 'amrap'; minutes: number; items: BlockItem[] }
  | { kind: 'interval'; rounds: number; work: number; rest: number; items: BlockItem[]; restLabel?: 'rest' | 'walk' }
  | { kind: 'sets'; sets: number; rest: number; items: BlockItem[] } // strength sets, manual "done"
  | { kind: 'steady'; minutes: number; items: BlockItem[] }; // continuous cardio / mobility flow

export interface Workout {
  id: string;
  discipline: Discipline;
  name: L10n;
  focus: L10n;
  blocks: Block[];
  minutes: number;
}

export interface Program {
  id: string;
  discipline: Discipline;
  equipment: Equipment[];
  name: L10n;
  description: L10n;
  level: Level;
  weeks: number;
  perWeek: number;
  /** workouts in order; cycles. If weekly is set, week N uses weekly[N-1] instead. */
  sessions: string[];
  weekly?: string[][];
}

export type Goal = 'strength' | 'muscle' | 'weightloss' | 'fitness' | 'health';
export type SessionKind = 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'legs' | 'cond' | 'cardio' | 'mob';

/** One session of the personal plan. Exercises are stored, so an app update does not change a running plan. */
export interface MySession {
  id: string;
  kind: SessionKind;
  /** A, B… when the week has more sessions of the same kind */
  variant?: string;
  discipline: Discipline;
  blocks: Block[];
  minutes: number;
}

/** Plan built from the user's answers (src/lib/planner.ts). */
export interface MyPlan {
  id: string; // my-…
  createdAt: number;
  goal: Goal;
  level: Level;
  equipment: Equipment[];
  days: number[]; // 0 = Monday
  weeks: number;
  sessions: MySession[];
}

export interface PlanEntry {
  id: string;
  date: string; // YYYY-MM-DD
  workout: string;
  programId?: string;
}

export interface LoggedSet {
  ex: string;
  weightKg?: number;
  reps: number;
  sets: number;
  seconds?: number;
  /** per-set detail when logged set by set (watch) */
  detail?: { reps: number; kg?: number }[];
  /** what the personal plan asked for (n = reps or seconds, lo = where the plan started) – drives the progression */
  goal?: { lo: number; n: number; sets: number };
}

export interface LogEntry {
  id: string;
  date: string;
  finishedAt: string;
  workout?: string;
  discipline: Discipline;
  title: string;
  durationSec: number;
  rounds?: number;
  distanceKm?: number;
  sets: LoggedSet[];
  rpe?: number;
  note?: string;
}

export interface Settings {
  lang: Lang | 'auto';
  unit: 'metric' | 'imperial';
  disciplines: Discipline[];
  equipment: Equipment[];
  bells: number[]; // kettlebell sizes owned, kg
  voice: boolean;
  sound: boolean;
  weeklyGoal: number;
  reminder: { enabled: boolean; hour: number; minute: number };
  /** Wear OS watch link (undefined = on) */
  watchSync?: boolean;
  trainingDays: number[]; // 0 = Monday
  onboarded: boolean;
  /** bumped when equipment types change, so saved selections can be migrated */
  equipV?: number;
}
