import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useStore } from '@/lib/store';
import { logFromWatch, type WatchLog } from '@/lib/watchLog';
import { sendPlanToWatch, wear as VardeWear } from '@/lib/wear';

/** Keeps the Wear OS watch in sync: sends upcoming workouts, takes in workouts finished on the watch. */
export function WearBridge() {
  const { ready, plan, log, settings, lang, t, addLog, workoutOf } = useStore();
  const addRef = useRef(addLog);
  const findRef = useRef(workoutOf);
  useEffect(() => {
    addRef.current = addLog;
    findRef.current = workoutOf;
  }, [addLog, workoutOf]);

  // incoming logs: live while the app runs, plus anything that arrived meanwhile
  useEffect(() => {
    if (!VardeWear || !ready) return;
    const mod = VardeWear;
    const take = (json: string) => {
      try {
        addRef.current(logFromWatch(JSON.parse(json) as WatchLog, findRef.current));
      } catch {
        // malformed item – ignore
      }
    };
    const collect = () => mod.collectLogs().then((list) => list.forEach(take)).catch(() => {});
    collect();
    const sub = mod.addListener('onLog', ({ json }) => take(json));
    const app = AppState.addEventListener('change', (s) => s === 'active' && collect());
    return () => {
      sub.remove();
      app.remove();
    };
  }, [ready]);

  // outgoing plan (debounced; the Data Layer ignores identical data)
  useEffect(() => {
    if (!VardeWear || !ready) return;
    const h = setTimeout(() => {
      sendPlanToWatch({ plan, log, settings, lang, t, workoutOf });
    }, 1500);
    return () => clearTimeout(h);
  }, [ready, plan, log, settings, lang, t, workoutOf]);

  return null;
}
