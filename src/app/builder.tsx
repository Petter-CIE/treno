import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BellPicker, DayPicker, EquipmentPicker } from '@/components/Pickers';
import { Button, Card, CloseButton, DiscIcon, Icon, Row, T, type IconName } from '@/components/ui';
import { pick } from '@/lib/i18n';
import { buildPlan, GOALS, planContent } from '@/lib/planner';
import { useStore } from '@/lib/store';
import { C } from '@/lib/theme';
import type { Goal, Level } from '@/lib/types';
import { itemText } from '@/lib/workout';

const GOAL_ICON: Record<Goal, IconName> = { strength: 'weight-lifter', muscle: 'arm-flex-outline', weightloss: 'scale-bathroom', fitness: 'fire', health: 'heart-pulse' };
const LEVELS: Level[] = [1, 2, 3];

/** Personal plan: goal → experience → equipment → days → preview. */
export default function Builder() {
  const { t, lang, settings, myPlan, program, startMyPlan } = useStore();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<Goal | null>(myPlan?.goal ?? null);
  const [level, setLevel] = useState<Level | null>(myPlan?.level ?? null);
  const { equipment, trainingDays: days, disciplines } = settings;

  const draft = useMemo(() => {
    if (!goal || !level || !days.length) return null;
    const plan = buildPlan({ goal, level, equipment, days, disciplines });
    return { plan, content: planContent(plan) };
  }, [goal, level, equipment, days, disciplines]);

  const start = () => {
    if (!draft) return;
    const go = () => {
      startMyPlan(draft.plan);
      Alert.alert(t('plan.started'));
      router.dismissTo('/plan');
    };
    if (program) {
      Alert.alert(t('my.start'), t('plan.stopConfirm'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.ok'), onPress: go },
      ]);
    } else go();
  };

  const steps = [
    {
      title: t('my.goalTitle'),
      text: t('my.goalText'),
      ok: !!goal,
      body: GOALS.map((g) => <Option key={g} icon={GOAL_ICON[g]} label={t(`my.goal.${g}`)} hint={t(`my.why.${g}`)} active={goal === g} onPress={() => setGoal(g)} />),
    },
    {
      title: t('my.levelTitle'),
      text: t('my.levelText'),
      ok: !!level,
      body: LEVELS.map((l) => <Option key={l} label={t(`level.${l}`)} hint={t(`my.level.${l}`)} active={level === l} onPress={() => setLevel(l)} />),
    },
    {
      title: t('onb.equipTitle'),
      text: t('my.equipText'),
      ok: true,
      body: (
        <View style={{ gap: 16 }}>
          <EquipmentPicker />
          {equipment.includes('kettlebell') ? (
            <View style={{ gap: 8 }}>
              <T variant="label">{t('set.bells')}</T>
              <BellPicker />
            </View>
          ) : null}
        </View>
      ),
    },
    {
      title: t('onb.daysTitle'),
      text: t('my.daysText'),
      ok: days.length > 0,
      body: (
        <View style={{ gap: 16 }}>
          <DayPicker />
          <T variant="h3">{t('my.perWeek', { n: days.length })}</T>
        </View>
      ),
    },
    {
      title: t('my.name'),
      text: goal && level ? `${t(`my.goal.${goal}`)} · ${t(`level.${level}`)} · ${t('plan.meta', { weeks: draft?.plan.weeks ?? 0, perWeek: days.length })}` : '',
      ok: !!draft,
      body: draft?.plan.sessions.map((s, i) => {
        const w = draft.content.workouts[s.id];
        return (
          <Card key={s.id}>
            <Row gap={12}>
              <DiscIcon d={w.discipline} size={36} />
              <View style={{ flex: 1 }}>
                <T variant="h3">{pick(w.name, lang)}</T>
                <T variant="small">
                  {t(`wd.${days[i]}` as 'wd.0')} · ~{w.minutes} {t('common.min')}
                </T>
              </View>
            </Row>
            {w.blocks.flatMap((b, bi) =>
              b.items.map((it, ii) => (
                <Row key={`${bi}-${ii}`} style={{ justifyContent: 'space-between' }}>
                  <T style={{ flex: 1 }}>{itemText(it, lang, t, b.kind === 'interval' || b.kind === 'steady')}</T>
                  <T variant="muted">{b.kind === 'sets' ? t('my.sets', { n: b.sets }) : b.kind === 'interval' ? `${b.rounds}× ${b.work} s` : `${b.minutes} ${t('common.min')}`}</T>
                </Row>
              )),
            )}
          </Card>
        );
      }),
    },
  ];
  const cur = steps[step];
  const last = step === steps.length - 1;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
      <Row style={{ paddingHorizontal: 16, gap: 6 }}>
        {steps.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? C.accent : C.surface2 }} />
        ))}
      </Row>
      <ScrollView key={step} contentContainerStyle={{ padding: 16, gap: 16 }}>
        <Row style={{ alignItems: 'flex-start' }}>
          <T variant="h1" style={{ flex: 1 }}>
            {cur.title}
          </T>
          <CloseButton label={t('common.cancel')} onPress={() => router.back()} />
        </Row>
        <T variant="muted">{cur.text}</T>
        {cur.body}
        {last ? <T variant="small">{t('my.note', { n: days.length })}</T> : null}
      </ScrollView>
      <Row style={{ paddingHorizontal: 16, paddingTop: 10, gap: 10 }}>
        {step ? <Button label={t('common.back')} variant="ghost" onPress={() => setStep(step - 1)} /> : null}
        <Button label={last ? t('my.start') : t('onb.next')} style={{ flex: 1 }} big disabled={!cur.ok} onPress={() => (last ? start() : setStep(step + 1))} />
      </Row>
    </View>
  );
}

function Option({ label, hint, icon, active, onPress }: { label: string; hint: string; icon?: IconName; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      aria-checked={active}
      style={({ pressed }) => [st.option, active && { borderColor: C.accent, backgroundColor: C.accentDim }, pressed && { opacity: 0.85 }]}
    >
      {icon ? <Icon name={icon} size={26} color={active ? C.accent : C.muted} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="h3">{label}</T>
        <T variant="muted">{hint}</T>
      </View>
      <Icon name={active ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={active ? C.accent : C.faint} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.surface },
});
