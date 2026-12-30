import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { health, syncHealth } from '@/lib/health';
import { useStore } from '@/lib/store';

/** Saves finished workouts (phone and watch) to Health Connect / Apple Health when the user turned it on. */
export function HealthBridge() {
  const { ready, log, deleted } = useStore();
  const latest = useRef({ log, deleted });
  useEffect(() => {
    latest.current = { log, deleted };
    if (health && ready) syncHealth(log, deleted ?? {});
  }, [ready, log, deleted]);

  // the permission may have been changed in the system settings
  useEffect(() => {
    if (!health || !ready) return;
    const run = () => syncHealth(latest.current.log, latest.current.deleted ?? {});
    const app = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => app.remove();
  }, [ready]);

  return null;
}
