import React, { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Header, Label, Row, Screen, colors } from '../components/ui';
import { useStartAnalysis } from '../state/useStartAnalysis';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { loadRoutineVersions } from '../lib/workflows';
import { useTask } from '../lib/useTask';
import { logTime } from '../lib/date-format';
import { localizePartKeys, partNameKo } from '../lib/part-names';
import { readableReason } from '../lib/reason-text';
import type { RoutineVersion } from '../../shared/contracts';
import type { RootNavigation } from '../navigation';

export default function HistoryScreen() {
  const app = useApp(); const task = useTask(); const nav = useNavigation<RootNavigation>();
  const [logs, setLogs] = useState<Awaited<ReturnType<typeof api.logs>>>([]);
  const [revisions, setRevisions] = useState<Awaited<ReturnType<typeof api.revisions>>>([]);
  const [versions, setVersions] = useState<RoutineVersion[]>([]);
  const sessionId = app.session?.session_id; const { run } = task; const start = useStartAnalysis(task.run);
  // Nothing is shown as "empty" until the first load answered (no flicker of empty states while loading).
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(() => void run(async signal => {
    if (!sessionId) { setLoaded(true); return; }
    const [records, changes, history] = await Promise.all([api.logs(sessionId), api.revisions(sessionId), loadRoutineVersions(api, sessionId, Boolean(app.config?.local_demo), signal)]);
    if (!signal.aborted) { setLogs(records); setRevisions(changes); setVersions(history); setLoaded(true); }
  }), [sessionId, run, app.config?.local_demo]);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  return <Screen refreshing={task.busy} onRefresh={refresh} header={<Header title="나의 운동 기록" back={() => nav.goBack()} />}><ErrorNotice message={task.error} retry={refresh} />
    {!loaded ? (task.error ? null : <View accessible accessibilityLabel="기록을 불러오는 중" style={{ paddingVertical: 60, alignItems: 'center' }}><ActivityIndicator color={colors.accent} /></View>)
    : !sessionId || (!app.analysis && !versions.length && !logs.length) ? <Empty icon="scan-outline" title="아직 기록이 없어요" text="체형 분석으로 시작하면 루틴과 운동 기록이 여기에 쌓여요." action={<Button title="체형 분석 시작하기" busy={task.busy} onPress={() => start()} />} />
    : <><Label>완료 기록</Label>
    {!logs.length && <Empty icon="calendar-outline" title="첫 기록을 기다리고 있어요" text="오늘의 운동을 완료하면 여기에 기록돼요." action={app.routine ? <Button title="오늘의 운동 시작" onPress={() => nav.navigate('Workout')} /> : <Button title="루틴 만들기" onPress={() => nav.navigate('RoutineSetup')} />} />}
    {logs.map((log, i) => <Card key={log.workout_log_id}><Row><Badge>{logs.length - i}번째 운동</Badge><View style={{ flex: 1 }} /><Body>{log.cycle_no}주기</Body></Row><Body>{logTime(log.completed_at)}</Body>{log.feedback_text && <Body muted>{log.feedback_text}</Body>}</Card>)}
    {revisions.length > 0 && <Label>루틴은 이렇게 달라졌어요</Label>}{revisions.map(r => <Card key={r.routine_revision_id}><Body>{r.interpretation || '운동 피드백을 루틴에 반영했어요.'}</Body>{r.feedback_text && <Body muted>나의 피드백 · {r.feedback_text}</Body>}{r.contraindications_added?.map((flag, i) => <Body key={i} muted>주의할 부위 · {flag.body_part ? partNameKo(String(flag.body_part)) : readableReason(String(flag.reason ?? ''), '운동 시 주의') ?? '운동 시 주의'}</Body>)}<Body muted style={{ fontSize: 12 }}>{new Date(r.created_at).toLocaleDateString('ko-KR')}</Body></Card>)}
    <Label>루틴 버전 이력</Label>
    {!versions.length && <Body muted>{app.config?.local_demo ? '로컬 체험 서버는 과거 버전 조회를 제공하지 않아요. 현재 루틴은 루틴 탭에서 볼 수 있어요.' : '생성된 루틴이 아직 없어요.'}</Body>}
    {versions.map(v => <Card key={v.month_routine_id}><Row><Badge>버전 {v.version}</Badge><Body>{v.is_active ? '현재 루틴' : v.status === 'DONE' ? '이전 루틴' : v.status === 'FAILED' ? '생성 실패' : '생성 중'}</Body></Row><Body>{localizePartKeys(v.goal) || `주 ${v.exercise_days_per_week}일 운동 계획`}</Body><Button secondary title="이 버전의 운동 보기" disabled={v.status !== 'DONE'} onPress={() => nav.navigate('RoutineVersion', { version: v })} /></Card>)}
    </>}
  </Screen>;
}
