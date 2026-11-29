import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Header, Label, Progress, Screen, Title, colors, illustrations } from '../components/ui';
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
import { useReanalyze } from '../state/useStartAnalysis';
import type { RootNavigation } from '../navigation';

export default function WorkoutScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask();
  const [checked, setChecked] = useState<number[]>([]); const [pending, setPending] = useState<PendingCompletion | null>(null); const [done, setDone] = useState(false);
  const [today, setToday] = useState<TodayRoutine | null>(null); const [ready, setReady] = useState(false);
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
  useEffect(() => { setChecked([]); setDone(false); }, [today?.month_routine_id, today?.cycle_no, day?.day_order]);
  useLeaveGuard(checked.length > 0 && !done, '운동을 그만할까요?', '체크한 운동은 저장되지 않아요. 완료 기록은 [오늘 운동 완료]를 눌러야 남아요.');
  const clearPending = async () => { await storage.remove('pendingCompletion'); setPending(null); };
  const complete = () => void task.run(async () => {
    if (!sessionId || !today || !day || !progress || !ready) return;
    let saved = pending;
    if (saved) {
      const state = await completionState(api, saved);
      if (state !== 'retry') {
        await clearPending(); await app.refresh(); setToday(await api.today(sessionId));
        throw new Error(state === 'recorded' ? '서버에서 새 운동 기록을 확인했어요. 오늘의 운동을 갱신했으니 기록을 확인해주세요.' : '루틴이 변경되어 오늘의 운동을 갱신했어요. 확인 후 다시 완료해주세요.');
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
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  });
  const confirm = () => pending || checked.length === day?.exercises.length ? complete() : Alert.alert('오늘 운동을 완료했나요?', '운동 기록에 오늘의 완료를 남겨요.', [{ text: '아직 운동 중', style: 'cancel' }, { text: '완료 기록', onPress: complete }]);
  if (done) return <Screen><Header title="오늘의 운동" back={() => nav.goBack()} /><Empty image={illustrations.workoutComplete} title="오늘의 나에게, 잘했어요!" text="작은 실천이 하나 더 쌓였어요. 운동 중 느낀 점을 코치에게 알려주세요." action={<Button title="코치에게 피드백 남기기" onPress={() => nav.replace('Coach')} />} /><Button secondary title="홈으로 돌아가기" onPress={() => nav.navigate('Main', { screen: 'Home' })} /></Screen>;
  return <Screen refreshing={task.busy} onRefresh={load} footer={ready && day && (!progress?.is_completed || pending) ? <Button title={pending ? '저장 중인 완료 기록 다시 보내기' : '오늘 운동 완료'} busy={task.busy} onPress={confirm} /> : undefined}>
    <Header title="오늘의 운동" back={() => nav.goBack()} />
    {!day && <ErrorNotice message={task.error} retry={load} />}
    {/* Loading or a failed load is not "no routine": show the empty state only when the server said so. */}
    {!ready && !today ? (task.error ? null : <View accessible accessibilityLabel="오늘의 운동을 불러오는 중" style={{ paddingVertical: 60, alignItems: 'center' }}><ActivityIndicator color={colors.accent} /></View>) : !day || (progress?.is_completed && !pending) ? (progress?.is_completed
      ? <Empty image={illustrations.workoutComplete} title="4주기 루틴을 모두 마쳤어요" text="꾸준히 쌓은 변화를 사진으로 다시 비교해보세요." action={<View style={{ gap: 10 }}><Button title="변화된 몸 다시 분석하기" icon="scan-outline" onPress={reanalyze} /><Button secondary title="운동 기록 돌아보기" onPress={() => nav.navigate('History')} /></View>} />
      : <Empty title="오늘의 루틴을 준비해볼까요?" text="먼저 나에게 맞는 운동 루틴을 만들어주세요." action={<Button title="루틴 만들기" onPress={() => nav.navigate('RoutineSetup')} />} />) : <>
      <Label>오늘의 루틴</Label><Badge>{`Day ${progress ? displayProgress(progress).nextDay : day.day_order} · ${progress?.cycle_no ?? 1}주기`}</Badge><Title sub={day.estimated_duration_min ? `약 ${day.estimated_duration_min}분 · ${day.exercises.length}가지 운동` : undefined}>{day.title || '오늘도 한 걸음 더'}</Title>
      <Progress value={day.exercises.length ? checked.length / day.exercises.length * 100 : 0} /><Body muted>마친 운동을 체크하며 내 속도로 진행해요.</Body>
      {pending && <Card><Body>이전에 전송한 기록의 저장 여부를 확인해야 해요. 다시 보내도 한 번만 기록돼요.</Body></Card>}
      <ErrorNotice message={task.error} retry={load} />
      {day.exercises.map(e => <ExerciseCard key={e.order_index} exercise={e} checked={checked.includes(e.order_index)} onToggle={() => setChecked(list => list.includes(e.order_index) ? list.filter(id => id !== e.order_index) : [...list, e.order_index])} />)}
      <Body muted style={{ fontSize: 12 }}>{today?.disclaimer}</Body>
    </>}
  </Screen>;
}
