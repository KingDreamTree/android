import React, { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Field, Header, Screen, Title, colors, s } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { storage } from '../lib/storage';
import { findAppliedRevision, isDefinitiveRejection, type PendingCoachApply } from '../lib/workflows';
import { useTask } from '../lib/useTask';
import type { RootNavigation } from '../navigation';

export default function CoachScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask();
  const [text, setText] = useState(''); const [sending, setSending] = useState('');
  const [pending, setPending] = useState<PendingCoachApply | null>(null); const [ready, setReady] = useState(false);
  useEffect(() => { let active = true; void storage.get<PendingCoachApply>('pendingCoachApply').then(saved => {
    if (active) { setPending(saved?.sessionId === app.session?.session_id ? saved : null); setReady(true); }
  }).catch(() => task.setError('적용 중인 변경을 확인하지 못했어요. 화면을 다시 열어주세요.')); return () => { active = false; }; }, [app.session?.session_id, task.setError]);
  const history = app.coach; const finalized = history?.finalized;
  const messages = history?.messages.filter(m => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.trim()) || [];
  const send = (value = text) => void task.run(async signal => {
    if (!app.session || !value.trim()) return;
    setSending(value.trim());
    try {
      // Preserve assistant tool_calls and tool replies exactly as returned.
      const response = await api.coach(app.session.session_id, [...(history?.messages || []), { role: 'user', content: value.trim() }], signal);
      if (signal.aborted) return;
      await app.saveCoach(response); setText('');
    } finally { if (!signal.aborted) setSending(''); }
  });
  const clearPending = async () => { await storage.remove('pendingCoachApply'); setPending(null); };
  const finish = async (message: string) => {
    await clearPending(); await app.saveCoach(null); await app.refresh();
    Alert.alert('루틴 확인', message, [{ text: '확인', onPress: () => nav.goBack() }]);
  };
  const checkPending = async (saved: PendingCoachApply) => {
    const [revisions, routine] = await Promise.all([api.revisions(saved.sessionId), api.routine(saved.sessionId)]);
    const localVersionChanged = app.config?.local_demo && saved.routineVersion !== undefined && routine.version > saved.routineVersion;
    if (findAppliedRevision(saved, revisions) || localVersionChanged) { await finish('서버에서 루틴 변경을 확인했어요. 최신 루틴과 변경 이력을 확인해주세요.'); return; }
    await app.refresh();
    throw new Error('아직 적용 결과를 확인하지 못했어요. 잠시 후 다시 확인해주세요. 같은 변경을 중복 전송하지 않고 있어요.');
  };
  const apply = () => void task.run(async signal => {
    if (!app.session || !history || !ready) return;
    if (pending) { await checkPending(pending); return; }
    const [routine, revisions] = await Promise.all([api.routine(app.session.session_id, signal), api.revisions(app.session.session_id)]);
    if (routine.month_routine_id !== app.routine?.month_routine_id) { await app.refresh(); throw new Error('상담 중 루틴이 바뀌었어요. 현재 루틴으로 새 대화를 시작해주세요.'); }
    const saved: PendingCoachApply = { sessionId: app.session.session_id, routineId: routine.month_routine_id, routineVersion: routine.version, revisionIds: revisions.map(r => r.routine_revision_id), summary: history.finalized?.summary || '', messages: history.messages };
    await storage.set('pendingCoachApply', saved); setPending(saved);
    try {
      const result = await api.applyCoach(saved.sessionId, saved.messages, signal);
      await finish(result.no_change ? '현재 루틴을 유지했어요. 상담 내용은 변경 이력에서 확인할 수 있어요.' : '제안한 변경을 루틴에 반영했어요.');
    } catch (error) {
      if (isDefinitiveRejection(error)) await clearPending();
      throw error;
    }
  });
  const newConversation = () => Alert.alert('현재 루틴으로 새 대화를 시작할까요?', pending ? '적용 요청은 서버에서 계속 처리될 수 있어요. 먼저 현재 루틴과 변경 이력을 확인해주세요.' : '이전 대화를 정리하고 현재 루틴을 기준으로 다시 상담해요.', [{ text: '돌아가기', style: 'cancel' }, { text: '새 대화 시작', onPress: () => void task.run(async () => { await clearPending(); await app.refresh(); await app.saveCoach(null); }) }]);
  const limitReached = Boolean(history && history.turn >= history.max_turns);
  return <Screen footer={ready && !pending && app.routine && !finalized && !limitReached ? <><Field label="코치에게 보내기" placeholder="어떤 운동이 어렵거나 불편했나요?" value={text} onChangeText={setText} multiline maxLength={2000} editable={!task.busy} style={{ maxHeight: 130 }} /><Button title="보내기" icon="arrow-up" busy={task.busy} disabled={!text.trim()} onPress={() => send()} /></> : undefined}>
    <Header title="나의 코치" back={() => nav.goBack()} right={history ? <Badge>{history.turn} / {history.max_turns}</Badge> : undefined} />
    {!app.routine ? <Empty title="루틴을 만든 후 이야기해요" text="운동 루틴이 준비되면 피로도와 어려운 동작을 함께 조정할 수 있어요." /> : <>
      {app.config?.local_demo && <Badge>샘플 코치 · 실제 AI 상담은 연결 전입니다</Badge>}
      <Title sub="운동의 강도, 불편한 동작, 바꾸고 싶은 점을 알려주세요.">오늘 운동,{ '\n' }어떠셨나요?</Title>
      {!messages.length && <Card><Body>안녕하세요! 오늘 몸의 느낌에 맞춰 다음 운동을 함께 조정해볼게요.</Body>{['운동 강도가 조금 높았어요', '이 운동을 다른 동작으로 바꾸고 싶어요', '운동 중 불편한 부위가 있었어요'].map(value => <Button key={value} secondary title={value} disabled={task.busy || !ready || Boolean(pending)} onPress={() => send(value)} />)}</Card>}
      {messages.map((m, i) => <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '94%', borderRadius: 20, borderBottomRightRadius: m.role === 'user' ? 6 : 20, backgroundColor: m.role === 'user' ? '#414036' : '#333333', padding: 18, borderWidth: 1, borderColor: colors.line, gap: 7 }}>{m.role === 'assistant' && <Text style={{ fontSize: 11, color: colors.accent, fontWeight: '800' }}>RE:FIT COACH</Text>}<Body>{m.content}</Body></View>)}
      {sending && <Card><Body>{sending}</Body><Body muted>코치가 답변을 준비하고 있어요…</Body></Card>}
      {history?.tool_events.some(t => t.name === 'flag_contraindication') && <Badge>불편한 부위를 이후 운동 구성에 참고할게요</Badge>}
      <ErrorNotice message={task.error} />
      {pending && <Card><Body>전송한 변경의 적용 결과를 확인하고 있어요.</Body><Button secondary title="적용 결과 확인" busy={task.busy} onPress={() => void task.run(() => checkPending(pending))} /><Button secondary title="현재 루틴 보기" onPress={() => nav.navigate('Main', { screen: 'Routine' })} /></Card>}
      {finalized && <Card style={{ borderColor: '#FFE250' }}><Badge>변경 제안</Badge><Text style={s.subtitle}>{finalized.summary}</Text>{finalized.changes.map((change, i) => <View key={i} style={{ gap: 5 }}><Body>{change.what}</Body><Body muted>{change.why}</Body></View>)}<Button title={pending ? "적용 결과 확인" : "이 변경을 루틴에 적용"} disabled={!ready} busy={task.busy} onPress={apply} /><Button secondary title="현재 루틴 유지" disabled={task.busy || Boolean(pending)} onPress={() => void task.run(async () => { await app.saveCoach(null); nav.goBack(); })} /></Card>}
      {history && <Button secondary title="현재 루틴으로 새 대화" disabled={task.busy || !ready} onPress={newConversation} />}
      {limitReached && !finalized && <Card><Body>이번 대화를 마쳤어요. 추가로 조정하고 싶은 점은 새 대화에서 알려주세요.</Body><Button secondary title="새 대화 시작" onPress={() => void task.run(() => app.saveCoach(null))} /></Card>}
      <Body muted style={{ fontSize: 12 }}>통증이 느껴지는 동작은 멈추고, 지속되면 전문가에게 확인해주세요.</Body>
    </>}
  </Screen>;
}
