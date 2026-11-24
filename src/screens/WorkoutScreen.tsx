import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Header, Label, Progress, Screen, Title } from '../components/ui';
import { useApp } from '../state/AppState';
import { api, type Completion } from '../lib/api';
import { storage } from '../lib/storage';
import { completionFor, type PendingCompletion } from '../lib/completion';
import { useTask } from '../lib/useTask';
import ExerciseCard from '../components/ExerciseCard';
import type { RootNavigation } from '../navigation';

export default function WorkoutScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask();
  const [checked, setChecked] = useState<number[]>([]); const [pending, setPending] = useState<PendingCompletion | null>(null); const [done, setDone] = useState(false);
  const routine = app.routine; const progress = routine?.progress;
  const day = routine?.days.find(d => d.day_order === progress?.next_day_order);
  const { setError } = task;
  useEffect(() => { void storage.get<PendingCompletion>('pendingCompletion').then(setPending).catch(() => setError('저장 중인 운동 기록을 읽지 못했어요. 다시 열어주세요.')); }, [setError]);
  const complete = () => void task.run(async () => {
    if (!app.session || !routine || !day || !progress) return;
    const body: Completion = { month_routine_id: routine.month_routine_id, cycle_no: progress.cycle_no, day_order: day.day_order, feedback_text: null };
    const saved = completionFor(app.session.session_id, body, pending);
    // Persist before transmission; a lost response can safely replay this exact tuple.
    await storage.set('pendingCompletion', saved); setPending(saved);
    await api.complete(saved.sessionId, saved.body); await storage.remove('pendingCompletion');
    setPending(null); setDone(true); await app.refresh();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  });
  const confirm = () => pending || checked.length === day?.exercises.length ? complete() : Alert.alert('오늘 운동을 완료했나요?', '운동 기록에 오늘의 완료를 남겨요.', [{ text: '아직 운동 중', style: 'cancel' }, { text: '완료 기록', onPress: complete }]);
  if (done) return <Screen><Header title="오늘의 운동" back={() => nav.goBack()} /><Empty icon="checkmark-circle-outline" title="오늘의 나에게, 잘했어요!" text="작은 실천이 하나 더 쌓였어요. 운동 중 느낀 점을 코치에게 알려주세요." action={<Button title="코치에게 피드백 남기기" onPress={() => nav.replace('Coach')} />} /><Button secondary title="홈으로 돌아가기" onPress={() => nav.navigate('Main')} /></Screen>;
  return <Screen footer={day && (!progress?.is_completed || pending) ? <Button title={pending ? '저장 중인 완료 기록 다시 보내기' : '오늘 운동 완료'} busy={task.busy} onPress={confirm} /> : undefined}>
    <Header title="오늘의 운동" back={() => nav.goBack()} />
    {!day || (progress?.is_completed && !pending) ? <Empty title={progress?.is_completed ? '4주기 루틴을 모두 마쳤어요' : '오늘의 루틴을 준비해볼까요?'} text={progress?.is_completed ? '꾸준히 쌓아온 운동 기록을 확인해보세요.' : '먼저 나에게 맞는 운동 루틴을 만들어주세요.'} action={<Button title={progress?.is_completed ? '운동 기록 보기' : '루틴 만들기'} onPress={() => nav.navigate(progress?.is_completed ? 'History' : 'RoutineSetup')} />} /> : <>
      <Label>오늘의 루틴</Label><Badge>{progress?.cycle_no}주기 · Day {day.day_order}</Badge><Title sub={day.estimated_duration_min ? `약 ${day.estimated_duration_min}분 · ${day.exercises.length}가지 운동` : undefined}>{day.title || '오늘도 한 걸음 더'}</Title>
      <Progress value={day.exercises.length ? checked.length / day.exercises.length * 100 : 0} /><Body muted>마친 운동을 체크하며 내 속도로 진행해요.</Body>
      {pending && <Card><Body>이전에 전송한 기록의 저장 여부를 확인해야 해요. 다시 보내도 한 번만 기록돼요.</Body></Card>}
      <ErrorNotice message={task.error} />
      {day.exercises.map(e => <ExerciseCard key={e.order_index} exercise={e} checked={checked.includes(e.order_index)} onToggle={() => setChecked(list => list.includes(e.order_index) ? list.filter(id => id !== e.order_index) : [...list, e.order_index])} />)}
      <Body muted style={{ fontSize: 12 }}>{routine?.disclaimer}</Body>
    </>}
  </Screen>;
}
