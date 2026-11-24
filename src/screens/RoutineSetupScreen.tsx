import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Header, Label, Screen, Title, colors } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { useTask } from '../lib/useTask';
import type { RootNavigation } from '../navigation';

export default function RoutineSetupScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask();
  const [days, setDays] = useState(app.routine?.exercise_days_per_week || 3);
  const create = () => void task.run(async signal => {
    if (!app.session) return;
    // A resumed screen first follows any existing routine job, avoiding an extra version.
    const { items } = await api.jobs(app.session.session_id, signal);
    const running = [...items].reverse().find(j => j.kind === 'ROUTINE_GEN' && ['PENDING', 'PROCESSING'].includes(j.status));
    const job = running || await api.createRoutine(app.session.session_id, days, signal);
    await api.waitJob(job.job_id, signal); await app.refresh();
    if (!signal.aborted) nav.replace('Workout');
  });
  return <Screen footer={app.analysis ? <Button title={task.busy ? '나에게 맞는 루틴 구성 중…' : `주 ${days}일 루틴 만들기`} busy={task.busy} onPress={create} /> : undefined}>
    <Header title="운동 루틴 설정" back={() => nav.goBack()} />
    {!app.analysis ? <Empty title="몸의 특징을 먼저 알아볼까요?" text="사진 분석을 마치면 결과에 맞는 루틴을 만들 수 있어요." action={<Button title="홈에서 분석 시작" onPress={() => nav.navigate('Main')} />} /> : <>
      <Label>운동 횟수</Label><Title sub="꾸준히 지킬 수 있는 횟수면 충분해요. 4주기 동안 나에게 맞는 리듬을 만들어가요.">일주일에 몇 번{ '\n' }운동할 수 있나요?</Title>
      <Card style={{ paddingVertical: 20, alignItems: 'center' }}><Text style={{ fontSize: 64, lineHeight: 80, fontWeight: '800', color: colors.accent }}>{days}<Text style={{ fontSize: 24, color: colors.muted }}> 일</Text></Text><Badge>일주일에 나를 위한 시간</Badge></Card>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{[1, 2, 3, 4, 5, 6, 7].map(n => <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: n === days }} accessibilityLabel={`주 ${n}일`} disabled={task.busy} onPress={() => setDays(n)} style={{ minWidth: 64, flexGrow: 1, padding: 18, borderRadius: 16, alignItems: 'center', backgroundColor: n === days ? colors.accent : '#333333', borderWidth: 1, borderColor: n === days ? colors.accent : colors.line }}><Text style={{ fontWeight: '700', fontSize: 17, color: n === days ? colors.onAccent : colors.ink }}>{n}일</Text></Pressable>)}</View>
      <Card><Body>{days >= 6 ? '운동량보다 회복이 먼저예요. 피로와 컨디션에 맞춰 강도를 조절해주세요.' : '운동하는 날 사이에 회복 시간을 두세요. 요일에 얽매이지 않고 다음 Day를 이어가면 돼요.'}</Body></Card>
      {task.busy && <Body muted>루틴 구성에는 잠시 시간이 걸려요. 화면을 닫아도 서버에서 계속 만들어져요.</Body>}
      <ErrorNotice message={task.error} />
    </>}
  </Screen>;
}
