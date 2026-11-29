import React from 'react';
import { Image, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Body, Button, Card, ErrorNotice, Label, Progress, Row, Screen, Title, Wordmark, colors, s, Text, illustrations } from '../components/ui';
import { useApp } from '../state/AppState';
import { useTask } from '../lib/useTask';
import { useMeasureOptions, useNewMeasurement, useReanalyze, useStartAnalysis } from '../state/useStartAnalysis';
import { displayProgress } from '../lib/routine-progress';
import type { RootNavigation } from '../navigation';

export default function HomeScreen() {
  const app = useApp(); const task = useTask(); const nav = useNavigation<RootNavigation>();
  const start = useStartAnalysis(task.run); const reanalyze = useReanalyze(task.run);
  const newMeasurement = useNewMeasurement(task.run); const options = useMeasureOptions();
  const progress = app.routine?.progress; const shown = progress ? displayProgress(progress) : null;
  const day = app.routine?.days.find(d => d.day_order === progress?.next_day_order);
  return <Screen refreshing={app.busy} onRefresh={() => void app.refresh()}>
    <Row style={{ minHeight: 48 }}><Wordmark /><View style={{ flex: 1 }} /><Pressable accessibilityRole="button" accessibilityLabel="나의 기록" onPress={() => nav.navigate('History')} hitSlop={6} style={{ padding: 13, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="time-outline" size={22} color={colors.ink} /></Pressable></Row>
    <View style={{ paddingTop: 8, gap: 8 }}><Label>{app.routine ? '오늘의 루틴' : app.analysis ? '분석이 준비됐어요' : '체형 분석부터 시작하세요'}</Label><Title sub={app.routine ? `주 ${app.routine.exercise_days_per_week}일 · ${progress?.cycle_no}주기` : app.analysis ? '분석 결과를 확인하고 운동 일수를 선택하세요.' : '비교할 사진 두 장이면 준비가 끝나요.'}>{app.routine ? '오늘은 어떤 운동을 할까요?' : app.analysis ? '나의 분석을 확인하고,\n운동으로 이어가세요.' : '목표를 정하고,\n나의 루틴을 만들어보세요.'}</Title></View>
    <ErrorNotice message={task.error || app.error} retry={() => void app.refresh()} />
    {app.routine ? <Card style={{ gap: 18 }}>
      <Row><Badge>DAY {shown?.nextDay ?? 1}</Badge><View style={{ flex: 1 }} />{day?.estimated_duration_min ? <Body muted style={{ fontSize: 12 }}>약 {day.estimated_duration_min}분</Body> : null}</Row>
      <Text style={[s.title, { fontSize: 25 }]}>{progress?.is_completed ? '이번 루틴을 완료했어요' : day?.title}</Text>
      <Body muted>{shown?.completedCount ?? 0} / {shown?.totalCount ?? 0}회 완료</Body><Progress value={shown?.percent ?? 0} />
      {progress?.is_completed ? <><Button title="변화된 몸 다시 분석하기" icon="scan-outline" busy={task.busy} onPress={reanalyze} /><Button secondary title="운동 기록 돌아보기" onPress={() => nav.navigate('History')} /></> : <Button title="오늘의 운동 시작" onPress={() => nav.navigate('Workout')} />}
    </Card> : <Card style={{ padding: 20, gap: 18 }}>
      <Row style={{ alignItems: 'center' }}><View style={{ flex: 1, gap: 10 }}><Badge>01 · 체형 비교</Badge><Text style={s.subtitle}>현재와 목표를{ '\n' }나란히 확인하세요</Text><Body muted style={{ fontSize: 13 }}>사진 등록 → 분석 → 루틴</Body></View><Image source={illustrations.runner} style={{ width: 100, height: 135 }} resizeMode="contain" /></Row>
      <Button title={app.analysis ? '분석 결과 확인' : app.session ? '분석 이어하기' : '체형 분석 시작'} busy={task.busy} onPress={() => app.analysis ? nav.navigate('Main', { screen: 'Analysis' }) : start()} />
    </Card>}
    <View style={{ gap: 6 }}><Row><Text style={[s.subtitle, { flex: 1 }]}>나의 활동</Text><Text style={{ fontSize: 12, color: colors.muted }}>RE:FIT</Text></Row>
      {[
        { icon: 'scan-outline' as const, title: '체형 비교 분석', detail: app.analysis ? '부위별 결과 확인' : '분석 전', onPress: () => app.analysis ? nav.navigate('Main', { screen: 'Analysis' }) : start() },
        { icon: 'barbell-outline' as const, title: '운동 루틴', detail: app.routine ? `주 ${app.routine.exercise_days_per_week}일 계획` : '분석 후 생성', onPress: () => nav.navigate('Main', { screen: 'Routine' }) },
        { icon: 'chatbubble-outline' as const, title: '운동 피드백', detail: '강도와 동작 조정', onPress: () => nav.navigate('Coach') },
      ].map(item => <Pressable key={item.title} accessibilityRole="button" onPress={item.onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.line, opacity: pressed ? 0.6 : 1 })}><Ionicons name={item.icon} size={23} color={colors.ink} /><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.ink, fontSize: 15, fontWeight: '600' }}>{item.title}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{item.detail}</Text></View><Ionicons name="chevron-forward" size={17} color={colors.muted} /></Pressable>)}
    </View>
    {options.newMeasurement && !app.routine?.progress.is_completed && <Button secondary title="새로 측정하기" icon="camera-reverse-outline" busy={task.busy} onPress={newMeasurement} />}
    <Body muted style={{ fontSize: 11 }}>{app.config?.local_demo ? '로컬 체험 · 분석과 코치는 샘플이며 운동 기록은 저장됩니다.' : '사진 기반 비교는 운동 계획을 위한 참고 정보예요.'}</Body>
  </Screen>;
}
