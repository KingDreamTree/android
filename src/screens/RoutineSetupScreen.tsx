import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Header, Label, Progress, Screen, Title, colors, Text } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { useTask } from '../lib/useTask';
import { poll } from '../lib/async';
import { ROUTINE_LOADING_STEPS, routineJobPhase } from '../lib/routine-progress';
import { Ionicons } from '@expo/vector-icons';
import type { RootNavigation } from '../navigation';

export default function RoutineSetupScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask();
  const [days, setDays] = useState(app.routine?.exercise_days_per_week || 3); const [phase, setPhase] = useState(0);
  const create = () => void task.run(async signal => {
    if (!app.session) return;
    setPhase(0);
    // The server deduplicates by selected days, not just by job kind.
    const job = await api.createRoutine(app.session.session_id, days, signal);
    await poll(() => api.job(job.job_id, signal), current => {
      if (current.status === 'FAILED') throw new Error(current.error || '맞춤 루틴을 만들지 못했어요. 잠시 후 다시 시도해주세요.');
      return current.status === 'DONE';
    }, { signal, onValue: current => setPhase(p => Math.max(p, routineJobPhase(current.status))) });
    setPhase(3); await app.refresh();
    // Show the whole new routine (strategy, notices, all Days) first, like the web custom-routine screen.
    if (!signal.aborted) nav.navigate('Main', { screen: 'Routine' });
  });
  if (task.busy) return <Screen>
    <Header title="맞춤 루틴 생성" />
    <View style={{ alignItems: 'center', paddingVertical: 28 }}><Ionicons name="barbell-outline" size={72} color={colors.accent} /></View>
    <Title sub="잠시만 기다려주세요! 화면을 닫아도 서버에서 계속 만들어져요.">맞춤 루틴을{ '\n' }생성 중이에요</Title>
    <Progress value={[10, 35, 65, 100][phase]} />
    <Card accessibilityLabel={`맞춤 루틴 생성 ${phase + 1}단계, ${ROUTINE_LOADING_STEPS[phase]}`}>{ROUTINE_LOADING_STEPS.map((text, index) => <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Ionicons name={phase > index ? 'checkmark-circle' : phase === index ? 'ellipse' : 'ellipse-outline'} color={phase >= index ? colors.accent : colors.subtle} size={22} /><Text style={{ fontSize: 15, color: phase >= index ? colors.ink : colors.muted }}>{text}{phase === index ? '…' : ''}</Text></View>)}</Card>
  </Screen>;
  return <Screen footer={app.analysis ? <Button title={`주 ${days}일 루틴 만들기`} onPress={create} /> : undefined}>
    <Header title="운동 루틴 설정" back={() => nav.goBack()} />
    {!app.analysis ? <Empty title="몸의 특징을 먼저 알아볼까요?" text="사진 분석을 마치면 결과에 맞는 루틴을 만들 수 있어요." action={<Button title="홈에서 분석 시작" onPress={() => nav.navigate('Main', { screen: 'Home' })} />} /> : <>
      <Label>운동 횟수</Label><Title sub="꾸준히 지킬 수 있는 횟수면 충분해요. 고른 횟수만큼 운동하면 1주기예요. 요일과 상관없이 4주기 동안 나에게 맞는 리듬을 만들어가요.">일주일에 몇 번{ '\n' }운동할 수 있나요?</Title>
      <Card style={{ paddingVertical: 20, alignItems: 'center' }}><Text style={{ fontSize: 64, lineHeight: 80, fontWeight: '800', color: colors.accent }}>{days}<Text style={{ fontSize: 24, color: colors.muted }}> 일</Text></Text><Badge>일주일에 나를 위한 시간</Badge></Card>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{[1, 2, 3, 4, 5, 6, 7].map(n => <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: n === days }} accessibilityLabel={`주 ${n}일`} disabled={task.busy} onPress={() => setDays(n)} style={{ minWidth: 64, flexGrow: 1, padding: 18, borderRadius: 16, alignItems: 'center', backgroundColor: n === days ? colors.accent : colors.raised, borderWidth: 1, borderColor: n === days ? colors.accent : colors.line }}><Text style={{ fontWeight: '700', fontSize: 17, color: n === days ? colors.onAccent : colors.ink }}>{n}일</Text></Pressable>)}</View>
      <Card><Body>{days >= 6 ? '운동량보다 회복이 먼저예요. 피로와 컨디션에 맞춰 강도를 조절해주세요.' : '운동하는 날 사이에 회복 시간을 두세요. 요일에 얽매이지 않고 다음 Day를 이어가면 돼요.'}</Body></Card>
      <ErrorNotice message={task.error} />
    </>}
  </Screen>;
}
