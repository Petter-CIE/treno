import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import VardeHealth from '../../modules/varde-health';
import { toHealthWorkout } from './healthWorkout';
import type { LogEntry } from './types';

/** Health Connect (Android) or Apple Health (iPhone); null on web and in Expo Go. */
export const health = VardeHealth;
export const HEALTH_APP = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';

/**
 * Kept apart from the settings on purpose: the permission belongs to this phone,
 * so the switch must not travel to another one with the backup.
 */
interface HealthState {
  on: boolean;
  /** only workouts finished after the switch was turned on are sent (ISO time) */
  since: string;
  /** log ids already saved there */
  sent: string[];
}

const KEY = 'varde:health';
const OFF: HealthState = { on: false, since: '', sent: [] };
let state: HealthState | null = null;
const listeners = new Set<() => void>();

async function load(): Promise<HealthState> {
  if (state) return state;
  let stored = OFF;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) stored = { ...OFF, ...(JSON.parse(raw) as Partial<HealthState>) };
  } catch {
    // unreadable → off
  }
  // something may have been saved while we were reading
  return (state ??= stored);
}

function save(next: HealthState) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  listeners.forEach((l) => l());
}

export const healthOn = async () => (await load()).on;

export function onHealthChange(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export async function setHealthOn(on: boolean) {
  const s = await load();
  save({ ...s, on, since: on ? new Date().toISOString() : s.since });
}

/** "Delete all data": forget the link too. Workouts already in the health app belong to the user and stay there. */
export function resetHealth() {
  save(OFF);
}

let running = false;
let again: Parameters<typeof syncHealth> | null = null;

/** Save new workouts and remove the ones deleted from the log. Safe to call any time; what fails is retried next time. */
export async function syncHealth(log: LogEntry[], deleted: Record<string, number>): Promise<void> {
  if (!health) return;
  if (running) {
    again = [log, deleted];
    return;
  }
  running = true;
  try {
    const s = await load();
    if (!s.on || !(await health.granted())) return;
    for (const id of s.sent.filter((x) => deleted[x])) {
      if (await health.remove(id).catch(() => false)) save({ ...state!, sent: state!.sent.filter((x) => x !== id) });
    }
    for (const entry of log) {
      if (!state!.on) return;
      if (entry.finishedAt < s.since || state!.sent.includes(entry.id)) continue;
      const w = toHealthWorkout(entry);
      if (w && (await health.write(w).catch(() => false))) save({ ...state!, sent: [...state!.sent, entry.id] });
    }
  } catch {
    // Health Connect is updating or was removed – try again next time
  } finally {
    running = false;
    const next = again;
    again = null;
    if (next) syncHealth(...next);
  }
}
