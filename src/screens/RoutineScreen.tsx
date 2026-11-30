import React, { useState } from 'react';
import { ScrollView, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Header, Label, Progress, Row, Screen, Title, colors, s, Text } from '../components/ui';
import { useApp } from '../state/AppState';
import ExerciseCard from '../components/ExerciseCard';
import type { RootNavigation } from '../navigation';
import { displayProgress } from '../lib/routine-progress';
import { useTask } from '../lib/useTask';
import { useReanalyze } from '../state/useStartAnalysis';

export default function RoutineScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask(); const reanalyze = useReanalyze(task.run); const [selected, setSelected] = useState<number | null>(null);
  const routine = app.routine; const shown = routine ? displayProgress(routine.progress) : null; const day = routine?.days.find(d => d.day_order === (selected ?? routine.progress.next_day_order)) || routine?.days[0];
  return <Screen refreshing={app.busy} onRefresh={() => void app.refresh()}>
    <Header title="나의 루틴" right={routine ? <Badge>{routine.progress.cycle_no}주기</Badge> : undefined} /><ErrorNotice message={app.error} retry={() => void app.refresh()} />
    {!routine ? <Empty icon="barbell-outline" title="나만의 운동 리듬을 만들어요" text="일주일에 운동할 수 있는 횟수에 맞춰 4주 루틴을 구성해드려요." action={<Button title="운동 루틴 만들기" onPress={() => nav.navigate('RoutineSetup')} />} /> : <>
      <Label>맞춤형 루틴</Label><Title sub={routine.strategy?.body || routine.goal || undefined}>{routine.strategy?.headline || '꾸준함이 만드는\n나의 변화'}</Title>
      <Card><Row><Text style={[s.subtitle, { flex: 1 }]}>주 {routine.exercise_days_per_week}일 · {routine.total_cycles}주기</Text><Badge>{shown!.completedCount} / {shown!.totalCount}회</Badge></Row><Progress value={shown!.percent} /><Body muted>{routine.progress.is_completed ? '이번 루틴을 모두 마쳤어요. 쌓아온 변화를 돌아보세요.' : `Day ${shown!.nextDay} 차례예요 · ${routine.progress.cycle_no}주기`}</Body><Body style={{ fontSize: 12, color: colors.info }}>주기란? 주 {routine.exercise_days_per_week}회 운동을 모두 마치면 1주기예요. 요일은 상관없고, {routine.total_cycles}주기를 마치면 이번 루틴이 끝나요.</Body>{routine.progress.is_completed ? <><Button title="변화된 몸 다시 분석하기" icon="scan-outline" busy={task.busy} onPress={reanalyze} /><Button secondary title="운동 기록 돌아보기" onPress={() => nav.navigate('History')} /><ErrorNotice message={task.error} /></> : <Button title="오늘의 운동 시작" onPress={() => nav.navigate('Workout')} />}</Card>
      <Label>운동 계획</Label><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{routine.days.map(d => <Pressable key={d.day_order} accessibilityRole="button" accessibilityState={{ selected: day?.day_order === d.day_order }} onPress={() => setSelected(d.day_order)} style={{ minHeight: 48, padding: 14, borderRadius: 14, backgroundColor: day?.day_order === d.day_order ? colors.accent : colors.surface }}><Text style={{ color: day?.day_order === d.day_order ? colors.onAccent : colors.ink, fontWeight: '700' }}>Day {d.day_order}</Text></Pressable>)}</ScrollView>
      {day && <><Row><Text style={[s.subtitle, { flex: 1 }]}>{day.title || `Day ${day.day_order}`}</Text>{day.estimated_duration_min && <Badge>약 {day.estimated_duration_min}분</Badge>}</Row>{day.exercises.map(e => <ExerciseCard key={`${day.day_order}:${e.order_index}`} exercise={e} />)}</>}
      {(routine.notices?.length ? routine.notices : routine.notice ? [{ title: '운동 안내', body: routine.notice }] : []).map((notice, i) => <Card key={i}><Text style={s.subtitle}>{notice.title}</Text><Body muted>{notice.body}</Body></Card>)}
      <Button secondary title="코치에게 루틴 조정 요청" icon="chatbubble-ellipses-outline" onPress={() => nav.navigate('Coach')} />
      <Button secondary title="루틴 버전과 변경 이력" onPress={() => nav.navigate('History')} />
      <Button secondary title="운동 횟수 다시 설정" onPress={() => nav.navigate('RoutineSetup')} />
      <Body muted style={{ fontSize: 12 }}>{routine.disclaimer}</Body>
    </>}
  </Screen>;
}
