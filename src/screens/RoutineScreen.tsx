/**
 * 루틴 (Figma 시안 1 "목표 체형 레퍼런스"): week tabs mapped from cycle_no/total_cycles (status only — the data has
 * no per-week plan), "4주간 핵심목표" card, vertical DAY cards (today = yellow border + tinted surface + yellow arrow,
 * done = success check), a coach banner and two compact actions. Tapping a DAY opens its detail (시안 2).
 */
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Body, Button, Card, Empty, ErrorNotice, Header, Screen, Text, colors, illustrations, radius, type } from '../components/ui';
import { FadeIn, PressableScale, ProgressFill } from '../components/motion';
import { Portrait } from '../components/brand';
import { useApp } from '../state/AppState';
import type { RootNavigation } from '../navigation';
import { displayProgress } from '../lib/routine-progress';
import { useTask } from '../lib/useTask';
import { useReanalyze } from '../state/useStartAnalysis';
import { cycleTabs, dayState, weekTabHint, type StepState } from '../lib/routine-view';
import { haptic } from '../components/haptics';
import { dayFocus } from '../lib/home-state';
import { localizePartKeys, partNamesKo } from '../lib/part-names';
import type { RoutineDay } from '../../shared/contracts';

export default function RoutineScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask(); const reanalyze = useReanalyze(task.run);
  const routine = app.routine; const shown = routine ? displayProgress(routine.progress) : null;
  // Server name_ko from the analysis wins over the static map for focus-area keys.
  const known = app.analysis?.parts ?? [];
  const [moreGoal, setMoreGoal] = React.useState(false);
  return <Screen refreshing={app.busy} onRefresh={() => void app.refresh()}>
    <Header title="나의 루틴" />
    <ErrorNotice message={app.error} retry={() => void app.refresh()} />
    {!routine || !shown ? <Empty image={illustrations.runner} title="나만의 운동 리듬을 만들어요" text="일주일에 운동할 수 있는 횟수에 맞춰 4주 루틴을 구성해드려요." action={<Button title="운동 루틴 만들기" onPress={() => nav.navigate('RoutineSetup')} />} /> : <>
      <FadeIn><WeekTabs tabs={cycleTabs(routine.progress, routine.total_cycles)} currentWeek={Math.min(routine.total_cycles, Math.max(1, routine.progress.cycle_no))} /></FadeIn>
      {/* Compact goal card (AG9): one-line headline, one-line body; focus areas live under 더보기 so DAY 1–3 fit the first S23 screen. */}
      <FadeIn index={1}><Card style={{ gap: 8, paddingVertical: 16 }}>
        <Text style={[type('caption', 'bold'), { color: colors.accent }]}>{routine.total_cycles}주간 핵심목표</Text>
        <Text numberOfLines={moreGoal ? undefined : 1} style={[type('subheading', 'bold'), { color: colors.ink }]}>{localizePartKeys(routine.strategy?.headline || routine.goal, known) || '꾸준함이 만드는 나의 변화'}</Text>
        {routine.strategy?.body ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: moreGoal }} accessibilityLabel={moreGoal ? '핵심목표 접기' : '핵심목표 더보기'} onPress={() => setMoreGoal(v => !v)} style={{ gap: 2 }}>
          <Text numberOfLines={moreGoal ? undefined : 1} style={[type('body2'), { color: colors.muted }]}>{localizePartKeys(routine.strategy.body, known)}</Text>
          <Text style={[type('caption', 'bold'), { color: colors.muted }]}>{moreGoal ? '접기' : '더보기'}</Text>
        </Pressable> : null}
        {(moreGoal || !routine.strategy?.body) && routine.focus_areas.length > 0 && <View style={styles.focusRow}>{partNamesKo(routine.focus_areas, known).map(area => <View key={area} style={styles.focusChip}><Text style={[type('caption', 'medium'), { color: colors.ink }]}>{area}</Text></View>)}</View>}
        <View style={{ gap: 6, paddingTop: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[type('caption', 'medium'), { color: colors.muted }]}>주 {routine.exercise_days_per_week}일 · {routine.total_cycles}주</Text>
            <Text style={[type('caption', 'bold'), { color: colors.ink, fontVariant: ['tabular-nums'] }]}>{shown.completedCount} / {shown.totalCount}회 · {shown.percent}%</Text>
          </View>
          <ProgressFill value={shown.percent} height={6} />
        </View>
        {/* In progress the only filled yellow is today's DAY arrow below; the card has no CTA of its own. */}
        {routine.progress.is_completed && <View style={{ gap: 10 }}><Button title="변화된 몸 다시 분석하기" icon="scan-outline" busy={task.busy} onPress={reanalyze} /><ErrorNotice message={task.error} /></View>}
      </Card></FadeIn>
      <View style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={[type('subheading', 'bold'), { color: colors.ink }]}>이번 주 DAY</Text>
        {routine.days.map((day, i) => <FadeIn key={day.day_order} index={i + 2}>
          <DayCard day={day} state={dayState(day.day_order, routine.progress)} onPress={() => nav.navigate('RoutineDay', { dayOrder: day.day_order })} />
        </FadeIn>)}
        <Text style={[type('caption'), { color: colors.muted }]}>주 {routine.exercise_days_per_week}회를 모두 마치면 한 주가 끝나요. 요일은 상관없어요.</Text>
      </View>
      {(routine.notices?.length ? routine.notices : routine.notice ? [{ title: '운동 안내', body: routine.notice }] : []).map((notice, i) => <Card key={i} style={{ gap: 8 }}><Text style={[type('body1', 'bold'), { color: colors.ink }]}>{notice.title}</Text><Body muted style={type('body2')}>{notice.body}</Body></Card>)}
      <PressableScale scaleTo={0.985} accessibilityRole="button" accessibilityLabel="코치에게 루틴 조정 요청" onPress={() => nav.navigate('Coach')} style={styles.coachBanner}>
        <Portrait source={illustrations.coachThinking} size={56} glow={false} />
        <View style={{ flex: 1, gap: 2 }}><Text style={[type('body1', 'bold'), { color: colors.ink }]}>루틴이 힘들거나 아쉽나요?</Text><Text style={[type('caption'), { color: colors.muted }]}>코치에게 말하면 운동을 바꿔드려요</Text></View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </PressableScale>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <CompactAction icon="git-branch-outline" title="변경 이력" onPress={() => nav.navigate('History')} />
        <CompactAction icon="calendar-number-outline" title="운동 횟수 다시 설정" onPress={() => nav.navigate('RoutineSetup')} />
      </View>
      <Text style={[type('caption'), { color: colors.subtle }]}>{routine.disclaimer}</Text>
    </>}
  </Screen>;
}

/** Week tabs are status, not navigation: tapping one explains it; future weeks show a lock. */
function WeekTabs({ tabs, currentWeek }: { tabs: { week: number; state: StepState }[]; currentWeek: number }) {
  const [hint, setHint] = React.useState<string | null>(null);
  return <View style={{ gap: 8 }}>
    <View style={styles.tabs}>{tabs.map(tab => {
      const current = tab.state === 'current'; const locked = tab.state === 'upcoming';
      return <Pressable key={tab.week} accessibilityRole="button" accessibilityState={{ selected: current, disabled: locked }} accessibilityLabel={`${tab.week}주차, ${tab.state === 'done' ? '완료' : current ? '진행 중' : '잠김'}`}
        onPress={() => { haptic.selection(); setHint(weekTabHint(tab.week, tab.state, currentWeek)); }} style={[styles.tab, current && { borderBottomColor: colors.accent }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {tab.state === 'done' && <Ionicons name="checkmark" size={14} color={colors.successBase} />}
          {locked && <Ionicons name="lock-closed-outline" size={12} color={colors.muted} />}
          <Text style={[type('body2', current ? 'bold' : 'medium'), { color: current ? colors.ink : colors.muted }]}>{tab.week}주차</Text>
        </View>
      </Pressable>;
    })}</View>
    {hint && <FadeIn key={hint} distance={4}><Text accessibilityLiveRegion="polite" style={[type('caption'), { color: colors.muted }]}>{hint}</Text></FadeIn>}
  </View>;
}

function DayCard({ day, state, onPress }: { day: RoutineDay; state: StepState; onPress: () => void }) {
  const current = state === 'current'; const done = state === 'done';
  const focus = dayFocus(day);
  const meta = [`운동 ${day.exercises.length}개`, day.estimated_duration_min ? `약 ${day.estimated_duration_min}분` : null].filter(Boolean).join(' · ');
  return <PressableScale scaleTo={0.985} haptic="selection" onPress={onPress} accessibilityRole="button" accessibilityLabel={`DAY ${day.day_order}${focus ? `, ${focus}` : ''}, ${meta}, ${done ? '완료' : current ? '오늘 할 차례' : '예정'}. 상세 보기`}
    style={[styles.day, current && { borderColor: colors.accent, backgroundColor: colors.selected }]}>
    <View style={{ flex: 1, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={[type('heading2', 'bold'), { color: current ? colors.accent : colors.ink }]}>DAY {day.day_order}</Text>
        {current && <View style={styles.todayPill}><Text style={[type('caption', 'bold'), { color: colors.accent }]}>오늘</Text></View>}
        {done && <View style={styles.donePill}><Ionicons name="checkmark" size={12} color={colors.success} /><Text style={[type('caption', 'bold'), { color: colors.success }]}>완료</Text></View>}
      </View>
      {focus ? <Text style={[type('body2', 'medium'), { color: colors.ink }]} numberOfLines={1}>{focus}</Text> : null}
      <Text style={[type('caption'), { color: colors.muted }]}>{meta}</Text>
    </View>
    <View style={[styles.arrow, { backgroundColor: current ? colors.accent : colors.raised }]}><Ionicons name="arrow-forward" size={18} color={current ? colors.onAccent : colors.ink} /></View>
  </PressableScale>;
}

function CompactAction({ icon, title, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; onPress: () => void }) {
  return <PressableScale accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.compact}>
    <Ionicons name={icon} size={18} color={colors.ink} /><Text style={[type('body2', 'medium'), { color: colors.ink, flexShrink: 1 }]} numberOfLines={1}>{title}</Text>
  </PressableScale>;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  focusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  focusChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.chip, backgroundColor: colors.raised },
  day: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, minHeight: 96, borderRadius: radius.dayCard, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  arrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  todayPill: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: radius.chip, borderWidth: 1, borderColor: colors.accent },
  donePill: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.chip, backgroundColor: colors.successSurface },
  coachBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  compact: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.control, backgroundColor: colors.raised },
});
