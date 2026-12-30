import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';
import { Group, ListRow, SwitchRow } from '@/components/ui';
import { HEALTH_APP, health, healthOn, onHealthChange, setHealthOn } from '@/lib/health';
import { useStore } from '@/lib/store';
import { C } from '@/lib/theme';
import type { HealthAvailability } from '../../modules/varde-health';

const INSTALL_URL = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';

/** Settings group for Health Connect / Apple Health. Renders nothing where neither exists. */
export function HealthSettings() {
  const { t } = useStore();
  const [avail, setAvail] = useState<HealthAvailability>('no');
  const [on, setOn] = useState(false);
  const [granted, setGranted] = useState(true);
  const app = HEALTH_APP;

  const refresh = useCallback(() => {
    if (!health) return;
    health.availability().then(setAvail).catch(() => setAvail('no'));
    healthOn().then(setOn);
    health.granted().then(setGranted).catch(() => setGranted(false));
  }, []);
  useFocusEffect(refresh);
  useEffect(() => {
    const off = onHealthChange(refresh);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      off();
      sub.remove();
    };
  }, [refresh]);

  if (!health || avail === 'no') return null;

  /** Ask for the permission. Android stops showing the screen after two refusals, so offer the way through its settings. */
  const connect = async () => {
    if (avail === 'install') {
      Alert.alert(app, t('set.healthInstall'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: 'Google Play', onPress: () => Linking.openURL(INSTALL_URL).catch(() => {}) },
      ]);
      return;
    }
    const ok = await health!.request().catch(() => false);
    if (!ok) {
      setGranted(false);
      Alert.alert(app, t('set.healthDenied', { app }), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('set.healthOpen', { app }), onPress: () => health!.open().catch(() => {}) },
      ]);
      return;
    }
    if (!on) await setHealthOn(true);
    refresh();
    if (app === 'Health Connect') Alert.alert(app, t('set.healthOn'));
  };

  return (
    <Group title={t('set.gHealth')}>
      <SwitchRow icon="heart-pulse" iconColor={C.danger} label={t('set.healthSync', { app })} hint={t('set.healthHint', { app })} value={on} onChange={(v) => (v ? connect() : setHealthOn(false))} />
      {on && !granted ? <ListRow icon="alert-circle-outline" iconColor={C.danger} label={t('set.healthFix')} onPress={connect} /> : null}
    </Group>
  );
}
