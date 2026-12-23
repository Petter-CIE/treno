import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Chip, Icon, Row, Section, Stepper, T, Wrap } from '@/components/ui';
import { EXERCISE_BY_ID } from '@/data/exercises';
import { fmtDuration, today } from '@/lib/dates';
import { pick } from '@/lib/i18n';
import { session } from '@/lib/session';
import { useStore } from '@/lib/store';
import { C, FONT } from '@/lib/theme';
import { nextTarget, weightStep } from '@/lib/progress';
import type { LoggedSet, LogEntry } from '@/lib/types';
import { distUnit, fmtPace, fmtWeight, fromKg, toKg, toKm, weightUnit } from '@/lib/units';
import { exName, lastWeightKg, loggableItems, targetText, workoutHasDistance, type Loggable } from '@/lib/workout';

export default function Summary() {
  const { t, lang, settings, log, addLog } = useStore();
  const insets = useSafeAreaInsets();
  const res = session.getResult();

  const items = useMemo(() => (res ? loggableItems(res.workout) : []), [res]);
  const lastWeight = (ex: string) => lastWeightKg(ex, log, settings);

  const [weights, setWeights] = useState<Record<string, number>>(() =>
    Object.fromEntries(items.filter((i) => EXERCISE_BY_ID[i.ex]?.weighted).map((i) => [i.ex, i.auto?.kg ?? lastWeight(i.ex)])),
  );
  // personal plan: what was really done, prefilled with the target
  const planned = items.filter((i) => i.goal);
  const [did, setDid] = useState<Record<string, { n: number; sets: number }>>(() =>
    Object.fromEntries(planned.map((i) => [i.ex, { n: i.goal!.n, sets: Math.min(i.goal!.sets, res?.doneSets[i.ex] ?? 0) }])),
  );
  const [rpe, setRpe] = useState<number | undefined>();
  const [note, setNote] = useState('');
  const [dist, setDist] = useState('');

  if (!res) return <Redirect href="/" />;
  const hasDistance = workoutHasDistance(res.workout);
  const distNum = parseFloat(dist.replace(',', '.'));
  const km = hasDistance && distNum > 0 ? toKm(distNum, settings.unit) : undefined;

  const otherWeights = Object.keys(weights).filter((ex) => !(ex in did));

  const toSet = (i: Loggable): LoggedSet => {
    const d = did[i.ex];
    if (!i.goal || !d) return { ex: i.ex, reps: i.reps, sets: i.sets, seconds: i.seconds, weightKg: weights[i.ex] };
    return { ex: i.ex, reps: i.seconds ? 0 : d.n, sets: d.sets, seconds: i.seconds ? d.n : undefined, weightKg: weights[i.ex] || undefined, goal: i.goal };
  };
  /** what the plan will ask for after this workout */
  const nextText = (i: Loggable) => {
    const now: LogEntry = { id: '', date: today(), finishedAt: '~', discipline: res.workout.discipline, title: '', durationSec: 0, sets: [toSet(i)], rpe };
    const next = nextTarget(i.ex, i.goal!.lo, !!i.seconds, [now, ...log], settings, today());
    return targetText({ sets: i.goal!.sets, n: next.n, kg: next.kg, timed: !!i.seconds }, settings.unit);
  };

  const weightPicker = (ex: string) => {
    const e = EXERCISE_BY_ID[ex];
    const kg = weights[ex];
    if (e?.equipment === 'kettlebell' && settings.bells.length)
      return (
        <Wrap>
          {settings.bells.map((b) => (
            <Chip key={b} label={fmtWeight(b, settings.unit)} active={kg === b} onPress={() => setWeights({ ...weights, [ex]: b })} />
          ))}
        </Wrap>
      );
    const shown = Math.round(fromKg(kg, settings.unit) * 2) / 2;
    return (
      <Stepper
        label={weightUnit(settings.unit)}
        value={shown}
        step={settings.unit === 'imperial' ? 5 : e?.equipment === 'dumbbell' ? weightStep(e, shown, 'metric') : 2.5}
        min={0}
        max={500}
        onChange={(v) => setWeights({ ...weights, [ex]: toKg(v, settings.unit) })}
      />
    );
  };

  const save = () => {
    const sets = items.map(toSet).filter((s) => s.sets > 0);
    addLog({
      date: today(),
      finishedAt: new Date().toISOString(),
      workout: res.workout.id === 'custom' ? undefined : res.workout.id,
      discipline: res.workout.discipline,
      title: pick(res.workout.name, lang),
      durationSec: res.durationSec,
      rounds: res.rounds,
      distanceKm: km,
      sets,
      rpe,
      note: note.trim() || undefined,
    });
    session.clearResult();
    router.replace('/');
  };

  const discard = () => {
    session.clearResult();
    router.replace('/');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 8 }}>
          <View style={st.badge}>
            <Icon name={res.completed ? 'trophy' : 'check'} size={40} color={C.accent} />
          </View>
          <T variant="h1">{t('sum.title')}</T>
          <T variant="muted">{pick(res.workout.name, lang)}</T>
        </View>

        <Row gap={10}>
          <Card style={{ flex: 1, alignItems: 'center' }}>
            <T variant="h2">{fmtDuration(res.durationSec)}</T>
            <T variant="small">{t('sum.duration')}</T>
          </Card>
          {res.rounds ? (
            <Card style={{ flex: 1, alignItems: 'center' }}>
              <T variant="h2">{res.rounds}</T>
              <T variant="small">{t('sum.rounds')}</T>
            </Card>
          ) : null}
          {km ? (
            <Card style={{ flex: 1, alignItems: 'center' }}>
              <T variant="h2">{fmtPace(res.durationSec, km, settings.unit).split(' ')[0]}</T>
              <T variant="small">
                {t('sum.pace')} /{distUnit(settings.unit)}
              </T>
            </Card>
          ) : null}
        </Row>

        {hasDistance ? (
          <Section title={t('sum.distance', { u: distUnit(settings.unit) })}>
            <TextInput value={dist} onChangeText={setDist} keyboardType="decimal-pad" placeholder="5.0" placeholderTextColor={C.faint} style={st.input} />
          </Section>
        ) : null}

        {planned.length ? (
          <Section title={t('sum.results')}>
            {planned.map((i) => {
              const d = did[i.ex];
              const goal = i.goal!;
              const set = (patch: Partial<typeof d>) => setDid({ ...did, [i.ex]: { ...d, ...patch } });
              return (
                <Card key={i.ex}>
                  <T style={{ fontWeight: '700' }}>{exName(i.ex, lang)}</T>
                  <T variant="small">{t('sum.goal', { x: targetText({ sets: goal.sets, n: goal.n, kg: i.auto?.kg, timed: !!i.seconds }, settings.unit) })}</T>
                  {/* sets need attention only when some were skipped */}
                  {(res.doneSets[i.ex] ?? 0) < goal.sets ? <Stepper label={t('sum.sets')} value={d.sets} min={0} max={goal.sets} onChange={(sets) => set({ sets })} /> : null}
                  {d.sets ? (
                    <>
                      {i.ex in weights ? weightPicker(i.ex) : null}
                      <Stepper label={t(i.seconds ? 'sum.weakestSec' : 'sum.weakest')} value={d.n} step={i.seconds ? 5 : 1} min={0} max={600} onChange={(n) => set({ n })} />
                      <Row gap={6}>
                        <Icon name="trending-up" size={18} color={C.accent} />
                        <T variant="small" style={{ flex: 1, color: C.text }}>
                          {t('sum.next', { x: nextText(i) })}
                        </T>
                      </Row>
                    </>
                  ) : null}
                </Card>
              );
            })}
          </Section>
        ) : null}

        {otherWeights.length ? (
          <Section title={t('sum.weights')}>
            {otherWeights.map((ex) => (
              <Card key={ex}>
                <T style={{ fontWeight: '700' }}>{exName(ex, lang)}</T>
                {weightPicker(ex)}
              </Card>
            ))}
          </Section>
        ) : null}

        <Section title={t('sum.rpe')}>
          <Wrap gap={6}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <Chip key={n} label={`${n}`} active={rpe === n} onPress={() => setRpe(rpe === n ? undefined : n)} color={n >= 9 ? C.danger : n >= 7 ? C.accent : C.good} />
            ))}
          </Wrap>
        </Section>

        <Section title={t('sum.note')}>
          <TextInput value={note} onChangeText={setNote} placeholder={t('sum.notePh')} placeholderTextColor={C.faint} style={[st.input, { minHeight: 70 }]} multiline />
        </Section>

        <Button label={t('sum.save')} icon="check" big onPress={save} />
        <Button label={t('sum.discard')} variant="ghost" onPress={discard} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  badge: { width: 80, height: 80, borderRadius: 40, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center' },
  input: { fontFamily: FONT[500], backgroundColor: C.surface, color: C.text, borderRadius: 14, padding: 14, fontSize: 16 },
});
