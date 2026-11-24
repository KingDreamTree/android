import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Card, Empty, ErrorNotice, Header, Label, Row, Screen } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { useTask } from '../lib/useTask';
import type { RootNavigation } from '../navigation';

export default function HistoryScreen() {
  const app = useApp(); const task = useTask(); const nav = useNavigation<RootNavigation>();
  const [logs, setLogs] = useState<Awaited<ReturnType<typeof api.logs>>>([]);
  const [revisions, setRevisions] = useState<Awaited<ReturnType<typeof api.revisions>>>([]);
  const sessionId = app.session?.session_id; const { run } = task;
  const refresh = useCallback(() => void run(async signal => {
    if (!sessionId) return;
    const [records, changes] = await Promise.all([api.logs(sessionId), api.revisions(sessionId)]);
    if (!signal.aborted) { setLogs(records); setRevisions(changes); }
  }), [sessionId, run]);
  useEffect(refresh, [refresh]);
  return <Screen refreshing={task.busy} onRefresh={refresh}><Header title="나의 운동 기록" back={() => nav.goBack()} /><ErrorNotice message={task.error} retry={refresh} /><Label>완료 기록</Label>
    {!logs.length && !task.busy && <Empty icon="calendar-outline" title="첫 기록을 기다리고 있어요" text="오늘의 운동을 완료하면 여기에 기록돼요." />}
    {logs.map((log, i) => <Card key={log.workout_log_id}><Row><Badge>{logs.length - i}번째 운동</Badge><View style={{ flex: 1 }} /><Body>{log.cycle_no}주기</Body></Row><Body>{new Date(log.completed_at).toLocaleString('ko-KR')}</Body></Card>)}
    {revisions.length > 0 && <Label>루틴은 이렇게 달라졌어요</Label>}{revisions.map(r => <Card key={r.routine_revision_id}><Body>{r.interpretation || '운동 피드백을 루틴에 반영했어요.'}</Body><Body muted style={{ fontSize: 12 }}>{new Date(r.created_at).toLocaleDateString('ko-KR')}</Body></Card>)}
  </Screen>;
}
