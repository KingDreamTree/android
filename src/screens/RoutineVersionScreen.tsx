import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Body, Card, ErrorNotice, Header, Screen, Title, colors, Text, radius } from '../components/ui';
import ExerciseCard from '../components/ExerciseCard';
import { api, ApiError } from '../lib/api';
import { useApp } from '../state/AppState';
import { useTask } from '../lib/useTask';
import type { RoutineDay } from '../../shared/contracts';
import type { RootStackParams } from '../navigation';

export default function RoutineVersionScreen({ route, navigation }: NativeStackScreenProps<RootStackParams, 'RoutineVersion'>) {
  const { version } = route.params; const app = useApp(); const task = useTask();
  const [selected, setSelected] = useState(1); const [day, setDay] = useState<RoutineDay | null>(null);
  const { run } = task;
  const load = useCallback(() => void run(async signal => {
    setDay(null);
    const data = await api.day(version.month_routine_id, selected, signal).catch(error => {
      const cached = app.routine?.month_routine_id === version.month_routine_id ? app.routine.days.find(d => d.day_order === selected) : null;
      if (error instanceof ApiError && error.status === 404 && cached) return cached;
      throw error;
    });
    if (!signal.aborted) setDay(data);
  }), [selected, version.month_routine_id, app.routine, run]);
  useEffect(load, [load]);
  return <Screen refreshing={task.busy} onRefresh={load}>
    <Header title="루틴 버전 상세" back={() => navigation.goBack()} /><Badge>버전 {version.version} · {version.is_active ? '현재 루틴' : '이전 루틴'}</Badge>
    <Title sub={`주 ${version.exercise_days_per_week}일`}>{version.goal || '나의 운동 계획'}</Title>
    {!version.is_active && <Body muted>이전에 구성한 운동을 확인하는 화면이에요. 운동 완료는 현재 루틴에서 기록해주세요.</Body>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {Array.from({ length: version.exercise_days_per_week }, (_, i) => i + 1).map(n => <Pressable key={n} disabled={task.busy} accessibilityRole="button" accessibilityState={{ selected: selected === n }} onPress={() => setSelected(n)} style={{ minHeight: 48, justifyContent: 'center', padding: 14, borderRadius: radius.md, backgroundColor: selected === n ? colors.selected : colors.surface, borderWidth: 1, borderColor: selected === n ? colors.lineStrong : colors.line }}><Text style={{ color: selected === n ? colors.accent : colors.ink, fontWeight: selected === n ? '700' : '400' }}>Day {n}</Text></Pressable>)}
    </ScrollView>
    <ErrorNotice message={task.error} retry={load} />
    {!day && task.busy && <View accessible accessibilityLabel={`Day ${selected} 운동을 불러오는 중`} style={{ paddingVertical: 40, alignItems: 'center' }}><ActivityIndicator color={colors.accent} /></View>}
    {day && <><Card><Body>{day.title || `Day ${selected}`}</Body><Body muted>{day.exercises.length}가지 운동{day.estimated_duration_min ? ` · 약 ${day.estimated_duration_min}분` : ''}</Body></Card>{day.exercises.map(e => <ExerciseCard key={`${selected}:${e.order_index}`} exercise={e} />)}</>}
  </Screen>;
}
