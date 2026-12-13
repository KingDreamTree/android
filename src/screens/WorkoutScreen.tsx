import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet } from 'react-native';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, Card, Empty, ErrorNotice, Header, Screen, Text, colors, gray, illustrations, radius, type, yellow } from '../components/ui';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeOut, SlideInLeft, SlideInRight, ZoomIn } from 'react-native-reanimated';
import { FadeIn, PressableScale, enterAnimation, useReducedMotion } from '../components/motion';
import { haptic } from '../components/haptics';
import { IllustrationStage } from '../components/brand';
import { ExerciseMotion, StatChips, useExerciseVideoVisibility } from '../components/exercise';
import { loadText } from '../lib/exercise-format';
import { firstOpenStep, noteCoversRir, restNote, stepLabel } from '../lib/routine-view';
import { dayFocus } from '../lib/home-state';
import { localizePartKeys } from '../lib/part-names';
import type { RoutineExercise } from '../../shared/contracts';
import { useApp } from '../state/AppState';
import { api, type Completion } from '../lib/api';
import { storage } from '../lib/storage';
import { type PendingCompletion } from '../lib/completion';
import { completionState, isDefinitiveRejection } from '../lib/workflows';
import type { TodayRoutine } from '../../shared/contracts';
import { useTask } from '../lib/useTask';
import ExerciseCard from '../components/ExerciseCard';
import { displayProgress } from '../lib/routine-progress';
import { loadView } from '../lib/session-views';
import { useLeaveGuard } from '../state/useLeaveGuard';
import { RestDoneNotice, RestPill, RestTimerSheet, useRestTimer } from '../components/RestTimer';
import { localDate, restoreWorkout, WORKOUT_PROGRESS_KEY, type SavedWorkout } from '../lib/workout-progress';
import { useReanalyze } from '../state/useStartAnalysis';
import type { RootNavigation } from '../navigation';
import { dialog } from '../components/dialog';

export default function WorkoutScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask();
  const [checked, setChecked] = useState<number[]>([]); const [pending, setPending] = useState<PendingCompletion | null>(null); const [done, setDone] = useState(false);
  const [today, setToday] = useState<TodayRoutine | null>(null); const [ready, setReady] = useState(false);
  // Presentation only: which exercise is in focus, slide direction, list/step view, posture-guide sheet.
  const [step, setStep] = useState(0); const [direction, setDirection] = useState<1 | -1>(1);
  const [listView, setListView] = useState(false); const [guide, setGuide] = useState<RoutineExercise | null>(null);
  const reduced = useReducedMotion();
  const [restOpen, setRestOpen] = useState(false);
  const sessionId = app.session?.session_id; const { run } = task; const reanalyze = useReanalyze(task.run);
  const progress = today?.progress; const day = today?.day;
  const load = useCallback(() => void run(async signal => {
    if (!sessionId) { setToday(null); setReady(true); return; }
    setReady(false);
    // 404 = no routine today (empty state + "루틴 만들기"); network errors and 5xx stay errors.
    const [daily, saved] = await Promise.all([loadView(() => api.today(sessionId, signal)), storage.get<PendingCompletion>('pendingCompletion')]);
    if (!daily.ok) throw daily.error;
    if (!signal.aborted) { setToday(daily.value); setPending(saved?.sessionId === sessionId ? saved : null); setReady(true); }
  }), [sessionId, run]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { setChecked([]); setDone(false); setStep(0); }, [today?.month_routine_id, today?.cycle_no, day?.day_order]);
  // In-progress workout survives leaving or restarting the app (lib/workout-progress.ts). Restore once per workout
  // identity, then save every change; the saved state is dropped once the completion is recorded.
  const identity = sessionId && today && day ? { sessionId, routineId: today.month_routine_id, cycleNo: today.cycle_no, dayOrder: day.day_order, date: localDate(new Date()) } : null;
  const identityKey = identity ? JSON.stringify(identity) : null;
  const restored = React.useRef<string | null>(null);
  useEffect(() => {
    if (!identity || !identityKey || restored.current === identityKey) return;
    let alive = true;
    void storage.get<SavedWorkout>(WORKOUT_PROGRESS_KEY).then(saved => {
      if (!alive) return;
      const back = restoreWorkout(saved, identity, day!.exercises.map(e => e.order_index));
      if (back) { setChecked(back.checked); setStep(back.step); }
      restored.current = identityKey;
    }, () => { restored.current = identityKey; });
    return () => { alive = false; };
  }, [identityKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!identity || done || restored.current !== identityKey) return;
    void storage.set(WORKOUT_PROGRESS_KEY, { ...identity, checked, step } satisfies SavedWorkout).catch(() => undefined);
  }, [checked, step, identityKey, done]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (done) void storage.remove(WORKOUT_PROGRESS_KEY).catch(() => undefined); }, [done]);
  useLeaveGuard(checked.length > 0 && !done, '운동을 잠시 멈출까요?', '체크한 운동은 오늘 이어서 할 수 있어요. 완료 버튼을 눌러야 기록돼요.', '계속 운동');
  const clearPending = async () => { await storage.remove('pendingCompletion'); setPending(null); };
  const complete = () => void task.run(async () => {
    if (!sessionId || !today || !day || !progress || !ready) return;
    let saved = pending;
    if (saved) {
      const state = await completionState(api, saved);
      if (state !== 'retry') {
        await clearPending(); await app.refresh(); setToday(await api.today(sessionId));
        throw new Error(state === 'recorded' ? '이미 저장된 운동 기록이 있어 화면을 새로고침했어요.' : '루틴이 변경되어 오늘의 운동을 갱신했어요. 확인 후 다시 완료해주세요.');
      }
    } else {
      const [latest, logs] = await Promise.all([api.today(sessionId), api.logs(sessionId)]);
      if (latest.month_routine_id !== today.month_routine_id || latest.cycle_no !== today.cycle_no || latest.day.day_order !== day.day_order || latest.progress.is_completed) {
        setToday(latest); throw new Error('오늘의 운동이 변경됐어요. 갱신된 내용을 확인해주세요.');
      }
      const body: Completion = { cycle_no: progress.cycle_no, day_order: day.day_order, feedback_text: null };
      saved = { sessionId, routineId: today.month_routine_id, body, logIds: logs.map(log => log.workout_log_id) };
      await storage.set('pendingCompletion', saved); setPending(saved);
    }
    try { await api.complete(saved.sessionId, saved.body); }
    catch (error) {
      if (isDefinitiveRejection(error)) { await clearPending(); await app.refresh(); setToday(await api.today(sessionId)); }
      throw error;
    }
    await clearPending();
    // Feedback for this workout starts a new coach conversation (web setCoach(null)),
    // unless an earlier apply is still unconfirmed: that one must stay visible.
    if (!(await storage.get('pendingCoachApply'))) await app.saveCoach(null);
    setDone(true); await app.refresh();
    haptic.success();
  });
  const confirm = () => pending || checked.length === day?.exercises.length ? complete() : dialog.alert('여기까지 완료할까요?', '체크하지 않은 운동이 남아 있어요. 지금 상태로 완료 기록을 남겨요.', [{ text: '계속 운동', style: 'cancel' }, { text: '완료하기', onPress: complete }]);
  const exercises = day?.exercises ?? [];
  const current = exercises[Math.min(step, Math.max(0, exercises.length - 1))] ?? null;
  const media = useExerciseVideoVisibility(listView ? undefined : current?.order_index);
  const allChecked = exercises.length > 0 && checked.length === exercises.length;
  const rest = useRestTimer(listView ? null : current?.rest_sec);
  const goTo = (to: number) => {
    if (to === step || to < 0 || to >= exercises.length) return;
    setDirection(to > step ? 1 : -1); setStep(to); haptic.selection();
  };
  const finishCurrent = () => {
    if (!current) return;
    const next = checked.includes(current.order_index) ? checked : [...checked, current.order_index];
    setChecked(next);
    const open = firstOpenStep(exercises.map(e => e.order_index), next);
    if (next.length < exercises.length && open !== step) { setDirection(open > step ? 1 : -1); setStep(open); }
  };

  if (done) return <Screen footer={<View style={{ gap: 10 }}><Button title="코치에게 피드백 남기기" icon="chatbubble-ellipses-outline" onPress={() => nav.replace('Coach')} /><Button variant="secondary" title="홈으로 돌아가기" onPress={() => nav.navigate('Main', { screen: 'Home' })} /></View>}>
    <Header title="오늘의 운동" back={() => nav.goBack()} />
    <View style={{ alignItems: 'center', gap: 18, paddingTop: 12 }}>
      <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(12).stiffness(160)}><IllustrationStage source={illustrations.workoutComplete} width={220} height={220} /></Animated.View>
      <FadeIn index={2} style={{ alignItems: 'center', gap: 8 }}>
        <Text accessibilityRole="header" style={[type('heading1', 'bold'), { color: colors.ink, textAlign: 'center' }]}>오늘의 나에게,{'\n'}잘했어요!</Text>
        <Text style={[type('body1'), { color: colors.muted, textAlign: 'center' }]}>작은 실천이 하나 더 쌓였어요.</Text>
      </FadeIn>
      {day && <FadeIn index={3} style={styles.summary}>{[`DAY ${progress ? displayProgress(progress).nextDay : day.day_order}`, `운동 ${day.exercises.length}개`, day.estimated_duration_min ? `약 ${day.estimated_duration_min}분` : null].filter((v): v is string => Boolean(v)).map(label => <View key={label} style={styles.summaryChip}><Ionicons name="checkmark-circle" size={14} color={colors.successBase} /><Text style={[type('body2', 'medium'), { color: colors.ink }]}>{label}</Text></View>)}</FadeIn>}
    </View>
  </Screen>;

  const showWorkout = (ready || today ? Boolean(day) && !(progress?.is_completed && !pending) : false) && exercises.length > 0;
  const label = stepLabel(step, exercises);
  const footer = !(ready && day && (!progress?.is_completed || pending)) || (!pending && exercises.length === 0) ? undefined
    : listView || pending ? <Button title={pending ? '저장 중인 완료 기록 다시 보내기' : '오늘 운동 완료'} busy={task.busy} onPress={confirm} />
    : <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
        <Text numberOfLines={1} style={[type('caption', 'medium'), { color: colors.muted, flex: 1 }]}>{label.step}{label.next ? <Text style={{ color: colors.ink }}>{`  ·  다음  ${label.next}`}</Text> : null}</Text>
        {/* Early finish only while more than the current exercise is left (F-18): on the last one it would duplicate the main button. */}
        {!allChecked && exercises.length - checked.length > 1 && step < exercises.length - 1 && <Pressable accessibilityRole="button" accessibilityLabel="여기까지 하고 완료 기록하기" onPress={confirm} style={{ minHeight: 48, minWidth: 48, paddingLeft: 12, justifyContent: 'center' }}><Text style={[type('caption', 'medium'), { color: colors.muted, textDecorationLine: 'underline' }]}>여기까지 완료</Text></Pressable>}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button variant="secondary" title="자세 가이드" icon="body-outline" onPress={() => current && setGuide(current)} /></View>
        <View style={{ flex: 1.3 }}>{allChecked
          ? <Button title="오늘 운동 완료" icon="checkmark-done" busy={task.busy} onPress={confirm} />
          : current && checked.includes(current.order_index)
            ? <Button title="다음 운동" icon="arrow-forward" onPress={finishCurrent} />
            : <Button title="이 운동 완료" icon="checkmark" onPress={finishCurrent} />}</View>
      </View>
    </View>;

  return <Screen scrollRef={media.scrollRef} onScroll={media.measure} refreshing={task.busy} onRefresh={load} footer={footer} header={<Header title={day ? `DAY ${progress ? displayProgress(progress).nextDay : day.day_order} 루틴` : '오늘의 운동'} back={() => nav.goBack()} right={showWorkout ? <PressableScale accessibilityRole="button" accessibilityLabel={listView ? '한 운동씩 보기' : '전체 목록 보기'} onPress={() => { setListView(v => !v); haptic.selection(); }} hitSlop={8} style={styles.toggle}><Ionicons name={listView ? 'albums-outline' : 'list-outline'} size={20} color={colors.ink} /></PressableScale> : undefined} />}>
    {!day && <ErrorNotice message={task.error} retry={load} />}
    {/* Loading or a failed load is not "no routine": show the empty state only when the server said so. */}
    {!ready && !today ? (task.error ? null : <View accessible accessibilityLabel="오늘의 운동을 불러오는 중" style={{ paddingVertical: 60, alignItems: 'center' }}><ActivityIndicator color={colors.accent} /></View>) : !day || (progress?.is_completed && !pending) ? (progress?.is_completed
      ? <Empty image={illustrations.workoutComplete} title="4주 루틴을 모두 마쳤어요" text="꾸준히 쌓은 변화를 사진으로 다시 비교해보세요." action={<View style={{ gap: 10 }}><Button title="변화된 몸 다시 분석하기" icon="scan-outline" onPress={reanalyze} /><Button secondary title="운동 기록 보기" onPress={() => nav.navigate('History')} /></View>} />
      : <Empty title="오늘의 루틴을 준비해볼까요?" text="먼저 나에게 맞는 운동 루틴을 만들어주세요." action={<Button title="루틴 만들기" onPress={() => nav.navigate('RoutineSetup')} />} />) : <>
      {exercises.length === 0 && !pending ? <Empty icon="barbell-outline" title="오늘 운동 목록이 비어 있어요" text="루틴 정보를 다시 불러와 주세요. 계속 비어 있으면 루틴을 다시 만들어주세요." action={<Button title="다시 불러오기" icon="refresh" busy={task.busy} onPress={load} />} /> : <>
      {/* Title + segments + step card share one 12dp-gap block so the whole step fits a 360×780dp screen. */}
      <View style={{ gap: 12 }}>
        <View style={{ gap: 2 }}>
          <Text accessibilityLabel={`${[dayFocus(day), `운동 ${exercises.length}개`].filter(Boolean).join(', ')}, ${checked.length}개 완료`} numberOfLines={1} style={[type('caption'), { color: colors.muted }]}>{[dayFocus(day), `운동 ${exercises.length}개`, day.estimated_duration_min ? `약 ${day.estimated_duration_min}분` : null].filter(Boolean).join(' · ')}</Text>
        </View>
        <Segments exercises={exercises} checked={checked} step={listView ? -1 : step} onPick={listView ? undefined : goTo} />
        {rest.finished && !restOpen && <RestDoneNotice onPress={() => setRestOpen(true)} onDismiss={rest.dismissFinished} />}
        {pending && <Card><Body>이전에 전송한 기록의 저장 여부를 확인해야 해요. 다시 보내도 한 번만 기록돼요.</Body></Card>}
        <ErrorNotice message={task.error} retry={load} />
        {listView
          ? <View style={{ gap: 12 }}>{exercises.map(e => <ExerciseCard key={e.order_index} exercise={e} checked={checked.includes(e.order_index)} onToggle={() => setChecked(list => list.includes(e.order_index) ? list.filter(id => id !== e.order_index) : [...list, e.order_index])} />)}</View>
          : current && <Animated.View key={current.order_index} entering={reduced ? enterAnimation(true) : (direction > 0 ? SlideInRight : SlideInLeft).duration(280)} exiting={reduced ? undefined : FadeOut.duration(120)}>
            <StepCard exercise={current} tile={media.tile} covered={Boolean(guide) || restOpen} index={step} done={checked.includes(current.order_index)} onUncheck={() => setChecked(list => list.filter(id => id !== current.order_index))} restSlot={rest.timer ? <RestPill timer={rest.timer} onPress={() => setRestOpen(true)} /> : null} />
          </Animated.View>}
      </View>
      </>}
      <Text style={[type('caption'), { color: colors.subtle }]}>{today?.disclaimer}</Text>
    </>}
    <GuideSheet exercise={guide} onClose={() => setGuide(null)} />
    {current && <RestTimerSheet visible={restOpen} onClose={() => { setRestOpen(false); rest.dismissFinished(); }} exerciseName={current.name} control={rest} />}
  </Screen>;
}

/**
 * One segment per exercise: checked = Yellow 500, in focus = Yellow 700, others = raised.
 * Each segment is its own 24dp-tall button (+12dp hit slop above and below = 48dp) with a TalkBack label.
 */
function Segments({ exercises, checked, step, onPick }: { exercises: RoutineExercise[]; checked: number[]; step: number; onPick?: (i: number) => void }) {
  return <View style={{ flexDirection: 'row', gap: 4 }}>
    {exercises.map((e, i) => {
      const done = checked.includes(e.order_index); const now = i === step;
      return <Pressable key={e.order_index} disabled={!onPick} onPress={() => onPick?.(i)} hitSlop={{ top: 12, bottom: 12 }}
        accessibilityRole="button" accessibilityState={{ selected: now, disabled: !onPick }} accessibilityLabel={`${i + 1}번째 운동 ${e.name}, ${done ? '완료' : now ? '지금 보는 운동' : '남음'}`}
        style={{ flex: 1, height: 24, justifyContent: 'center' }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: done ? colors.accent : now ? yellow[700] : colors.raised }} />
      </Pressable>;
    })}
  </View>;
}

/** Fixed height of the step illustration (dp): keeps header + title + segments + card + footer on one S23 screen. */
const STEP_ART_HEIGHT = 168;
function StepCard({ exercise: e, index, done, onUncheck, restSlot, tile, covered }: { exercise: RoutineExercise; tile: ReturnType<typeof useExerciseVideoVisibility>["tile"]; covered: boolean; index: number; done: boolean; onUncheck: () => void; restSlot?: React.ReactNode }) {
  const notes = [e.rir != null ? `약 ${e.rir}회 여유를 남기고 멈춰요` : null, restNote(e)].filter(Boolean).join(' · ');
  return <Card style={[{ gap: 10, padding: 16, borderRadius: radius.dayCard }, done && { borderColor: colors.successBase }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 }}>
      <View style={styles.stepBadge}><Text style={[type('caption', 'bold'), { color: colors.onAccent }]}>운동 {index + 1}</Text></View>
      {e.muscle_group ? <Text numberOfLines={1} style={[type('caption', 'medium'), { color: colors.muted, flexShrink: 1 }]}>{localizePartKeys(e.muscle_group)}</Text> : null}
      <View style={{ flex: 1 }} />
      {restSlot}
      {done && <Pressable accessibilityRole="button" accessibilityLabel={`${e.name} 완료 취소`} onPress={onUncheck} hitSlop={12} style={styles.donePill}><Ionicons name="checkmark-circle" size={14} color={colors.successBase} /><Text style={[type('caption', 'bold'), { color: colors.success }]}>완료</Text></Pressable>}
    </View>
    <Text numberOfLines={1} style={[type('heading2', 'bold'), { color: colors.ink }]}>{e.name}</Text>
    <ExerciseMotion exercise={e} height={STEP_ART_HEIGHT} tile={tile} covered={covered} />
    {/* The chips carry sets/reps/weight (no separate summary line); rest that did not fit stays in the note. */}
    <StatChips exercise={e} />
    {notes ? <Text numberOfLines={2} style={[type('caption'), { color: colors.muted }]}>{notes}</Text> : null}
  </Card>;
}

/** 자세 가이드 bottom sheet: note, RIR, load basis and inline motion. */
function GuideSheet({ exercise: e, onClose }: { exercise: RoutineExercise | null; onClose: () => void }) {
  const media = useExerciseVideoVisibility(e?.order_index);
  // Read from the activity's provider before entering the modal window.
  const { bottom } = useSafeAreaInsets();
  return <Modal visible={Boolean(e)} transparent animationType="slide" onRequestClose={onClose} onShow={media.measure} statusBarTranslucent navigationBarTranslucent>
    <Pressable accessibilityLabel="자세 가이드 닫기" onPress={onClose} style={styles.backdrop} />
    {e && <View style={[styles.sheet, { paddingBottom: Math.max(20, bottom + 12) }]}>
      <View style={styles.grabber} />
      <ScrollView ref={media.scrollRef} onScroll={media.measure} scrollEventThrottle={64} contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
        <Text accessibilityRole="header" style={[type('subheading', 'bold'), { color: colors.ink }]}>{e.name} 자세 가이드</Text>
        <ExerciseMotion exercise={e} height={150} tile={media.tile} />
        {e.note ? <Body style={type('body2')}>{e.note}</Body> : <Body muted style={type('body2')}>이 운동에는 별도 안내가 없어요. 위에서 동작을 확인해보세요.</Body>}
        {e.rir != null && !noteCoversRir(e.note) && <Body muted style={type('body2')}>약 {e.rir}회 여유를 남기고 멈춰요.</Body>}
        {restNote(e) ? <Body muted style={type('body2')}>{restNote(e)}</Body> : null}
        {e.load_guide && <Body muted style={type('body2')}>무게 {loadText(e)} · {localizePartKeys(e.load_guide.basis)}</Body>}
        <Button variant="secondary" title="닫기" onPress={onClose} />
      </ScrollView>
    </View>}
  </Modal>;
}

const styles = StyleSheet.create({
  toggle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.surface },
  stepBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.chip, backgroundColor: colors.accent },
  donePill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.chip, backgroundColor: colors.successSurface },
  summary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  summaryChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.chip, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { maxHeight: '80%', padding: 20, paddingTop: 10, gap: 12, borderTopLeftRadius: radius.dayCard, borderTopRightRadius: radius.dayCard, backgroundColor: colors.surface, boxShadow: '0px -4px 20px rgba(0, 0, 0, 0.36)' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: gray[600] },
});
