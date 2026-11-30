import React, { useEffect, useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Field, Header, Screen, Title, colors, s, Text, illustrations, Row } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { storage } from '../lib/storage';
import { isDefinitiveRejection, type PendingCoachApply } from '../lib/workflows';
import { chatText, decideCoachRetry, toolEventLabel } from '../lib/coach-flow';
import { useTask } from '../lib/useTask';
import type { RootNavigation } from '../navigation';

export default function CoachScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask();
  const [text, setText] = useState(''); const [sending, setSending] = useState('');
  const [pending, setPending] = useState<PendingCoachApply | null>(null); const [ready, setReady] = useState(false);
  // After apply/keep: the web's feedback-applied / feedback-kept confirmation instead of closing right away.
  const [outcome, setOutcome] = useState<'applied' | 'kept' | null>(null);
  // Set only after the revision list confirmed the pending apply did not land.
  const [canResend, setCanResend] = useState(false);
  useEffect(() => { let active = true; void storage.get<PendingCoachApply>('pendingCoachApply').then(saved => {
    if (active) { setPending(saved?.sessionId === app.session?.session_id ? saved : null); setReady(true); }
  }).catch(() => task.setError('적용 중인 변경을 확인하지 못했어요. 화면을 다시 열어주세요.')); return () => { active = false; }; }, [app.session?.session_id, task.setError]);
  const history = app.coach; const finalized = history?.finalized;
  const messages = (history?.messages || []).flatMap(m => { const text = ['user', 'assistant'].includes(m.role) ? chatText(m.content) : null; return text ? [{ role: m.role, text }] : []; });
  const toolBadges = [...new Set((history?.tool_events || []).map(toolEventLabel))];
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
  const finish = async (result: 'applied' | 'kept') => {
    await clearPending(); setCanResend(false); await app.saveCoach(null); await app.refresh(); setOutcome(result);
  };
  // Re-reads revisions and the active routine and decides again (also right before a re-send).
  // If the server cannot be read we cannot rule out a landed apply: never re-send in that case.
  const decide = async (saved: PendingCoachApply) => {
    const [revisions, routine] = await Promise.all([api.revisions(saved.sessionId), api.routine(saved.sessionId)]);
    return decideCoachRetry(saved, revisions, routine);
  };
  const explain = async (decision: 'stale' | 'wait' | 'resend') => {
    await app.refresh();
    if (decision === 'stale') throw new Error('그사이 루틴이 바뀌어서 이 변경은 다시 보내지 않아요. 현재 루틴으로 새 대화를 시작해주세요.');
    if (decision === 'wait') throw new Error('보낸 변경을 서버가 아직 처리 중일 수 있어요. 1분쯤 뒤에 [적용 결과 확인]을 다시 눌러주세요.');
    setCanResend(true);
    throw new Error('지금은 서버에 적용된 변경이 보이지 않아요. [다시 적용]을 누르면 한 번 더 확인한 뒤 같은 내용을 보내요.');
  };
  const checkPending = async (saved: PendingCoachApply) => {
    setCanResend(false);
    const decision = await decide(saved);
    if (decision === 'applied') { await finish('applied'); return; }
    await explain(decision);
  };
  const resend = () => void task.run(async signal => {
    if (!pending || !canResend) return;
    setCanResend(false);
    // (a) Never trust the earlier check: decide again with fresh data right before sending.
    const decision = await decide(pending);
    if (decision === 'applied') { await finish('applied'); return; }
    if (decision !== 'resend') { await explain(decision); return; }
    const resent = { ...pending, sentAt: Date.now() };
    await storage.set('pendingCoachApply', resent); setPending(resent);
    try {
      const result = await api.applyCoach(resent.sessionId, resent.messages, signal);
      await finish(result.no_change ? 'kept' : 'applied');
    } catch (error) { if (isDefinitiveRejection(error)) await clearPending(); throw error; }
  });
  // (b) A different session or routine version makes the earlier "다시 적용" check meaningless.
  useEffect(() => { setCanResend(false); }, [app.session?.session_id, app.routine?.month_routine_id, app.routine?.version]);
  const apply = () => void task.run(async signal => {
    if (!app.session || !history || !ready) return;
    if (pending) { await checkPending(pending); return; }
    const [routine, revisions] = await Promise.all([api.routine(app.session.session_id, signal), api.revisions(app.session.session_id)]);
    if (routine.month_routine_id !== app.routine?.month_routine_id) { await app.refresh(); throw new Error('상담 중 루틴이 바뀌었어요. 현재 루틴으로 새 대화를 시작해주세요.'); }
    const saved: PendingCoachApply = { sessionId: app.session.session_id, routineId: routine.month_routine_id, routineVersion: routine.version, revisionIds: revisions.map(r => r.routine_revision_id), summary: history.finalized?.summary || '', messages: history.messages, sentAt: Date.now() };
    await storage.set('pendingCoachApply', saved); setPending(saved);
    try {
      const result = await api.applyCoach(saved.sessionId, saved.messages, signal);
      await finish(result.no_change ? 'kept' : 'applied');
    } catch (error) {
      if (isDefinitiveRejection(error)) await clearPending();
      throw error;
    }
  });
  const newConversation = () => Alert.alert('현재 루틴으로 새 대화를 시작할까요?', pending ? '적용 요청은 서버에서 계속 처리될 수 있어요. 먼저 현재 루틴과 변경 이력을 확인해주세요.' : '이전 대화를 정리하고 현재 루틴을 기준으로 다시 상담해요.', [{ text: '돌아가기', style: 'cancel' }, { text: '새 대화 시작', onPress: () => void task.run(async () => { await clearPending(); await app.refresh(); await app.saveCoach(null); }) }]);
  const limitReached = Boolean(history && history.turn >= history.max_turns);
  if (outcome) return <Screen><Header title="나의 코치" back={() => nav.goBack()} />
    <Empty image={illustrations.coachApplied} title={outcome === 'applied' ? '다음 운동부터 새 루틴으로 진행돼요!' : '오늘 대화는 기록해뒀어요. 루틴은 그대로예요!'} text={outcome === 'applied' ? '바뀐 내용은 루틴과 변경 이력에서 확인할 수 있어요.' : '다음 운동도 지금 루틴으로 이어가요.'}
      action={<Button title={outcome === 'applied' ? '바뀐 루틴 보기' : '다음 운동 보러 가기'} onPress={() => outcome === 'applied' ? nav.navigate('Main', { screen: 'Routine' }) : nav.replace('Workout')} />} />
  </Screen>;
  return <Screen followContent footer={ready && !pending && app.routine && !finalized && !limitReached ? <><Field label="코치에게 보내기" placeholder="어떤 운동이 어렵거나 불편했나요?" value={text} onChangeText={setText} multiline maxLength={2000} editable={!task.busy} style={{ maxHeight: 130 }} /><Button title="보내기" icon="arrow-up" busy={task.busy} disabled={!text.trim()} onPress={() => send()} /></> : undefined}>
    <Header title="나의 코치" back={() => nav.goBack()} right={history ? <Badge>{history.turn} / {history.max_turns}</Badge> : undefined} />
    {!app.routine ? <Empty title="루틴을 만든 후 이야기해요" text="운동 루틴이 준비되면 피로도와 어려운 동작을 함께 조정할 수 있어요." action={<Button title="루틴 만들기" onPress={() => { if (app.analysis) nav.navigate('RoutineSetup'); else nav.navigate('Main', { screen: 'Home' }); }} />} /> : <>
      {app.config?.local_demo && <Badge>샘플 코치 · 실제 AI 상담은 연결 전입니다</Badge>}
      <Title sub="운동의 강도, 불편한 동작, 바꾸고 싶은 점을 알려주세요.">오늘 운동,{ '\n' }어떠셨나요?</Title>
      {!messages.length && <Card><Row><Image source={illustrations.coachApplied} accessible={false} resizeMode="contain" style={{ width: 72, height: 68 }} /><Text style={{ flex: 1, color: colors.accent, fontWeight: '700' }}>RE:FIT 코치</Text></Row><Body>안녕하세요! 오늘 몸의 느낌에 맞춰 다음 운동을 함께 조정해볼게요.</Body>{['운동 강도가 조금 높았어요', '이 운동을 다른 동작으로 바꾸고 싶어요', '운동 중 불편한 부위가 있었어요'].map(value => <Button key={value} secondary title={value} disabled={task.busy || !ready || Boolean(pending)} onPress={() => send(value)} />)}</Card>}
      {messages.map((m, i) => <View key={i} accessible accessibilityLabel={`${m.role === 'user' ? '나' : 'RE:FIT 코치'}: ${m.text}`} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '94%', borderRadius: 20, borderBottomRightRadius: m.role === 'user' ? 6 : 20, backgroundColor: m.role === 'user' ? colors.selected : colors.raised, padding: 18, borderWidth: 1, borderColor: colors.line, gap: 7 }}>{m.role === 'assistant' && <Text style={{ fontSize: 11, color: colors.accent, fontWeight: '800' }}>RE:FIT COACH</Text>}<Body>{m.text}</Body></View>)}
      {sending && <Card><Body>{sending}</Body><Row><Image source={illustrations.coachThinking} accessible={false} resizeMode="contain" style={{ width: 54, height: 61 }} /><Body muted>코치가 답변을 준비하고 있어요…</Body></Row></Card>}
      {toolBadges.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{toolBadges.map(label => <Badge key={label}>{label}</Badge>)}</View>}
      <ErrorNotice message={task.error} />
      {pending && <Card><Body>전송한 변경의 적용 결과를 확인하고 있어요.</Body>{canResend ? <Button title="다시 적용" busy={task.busy} onPress={resend} /> : <Button secondary title="적용 결과 확인" busy={task.busy} onPress={() => void task.run(() => checkPending(pending))} />}<Button secondary title="현재 루틴 보기" onPress={() => nav.navigate('Main', { screen: 'Routine' })} /></Card>}
      {finalized && <Card style={{ borderColor: colors.accent }}><Row><Image source={illustrations.coachReflection} accessible={false} resizeMode="contain" style={{ width: 66, height: 72 }} /><Badge>변경 제안</Badge></Row><Text style={s.subtitle}>{finalized.summary}</Text>{finalized.changes.length ? finalized.changes.map((change, i) => <View key={i} style={{ gap: 5 }}><Body>{change.what}</Body><Body muted>{change.why}</Body></View>) : <View style={{ gap: 5 }}><Body>변경 사항 없음</Body><Body muted>지금 루틴을 그대로 유지해도 좋아요.</Body></View>}<Button title={pending ? "적용 결과 확인" : "이 변경을 루틴에 적용"} disabled={!ready} busy={task.busy} onPress={apply} /><Button secondary title="현재 루틴 유지" disabled={task.busy || Boolean(pending)} onPress={() => void task.run(async () => { await app.saveCoach(null); setOutcome('kept'); })} /></Card>}
      {history && <Button secondary title="현재 루틴으로 새 대화" disabled={task.busy || !ready} onPress={newConversation} />}
      {limitReached && !finalized && <Card><Body>이번 대화를 마쳤어요. 추가로 조정하고 싶은 점은 새 대화에서 알려주세요.</Body><Button secondary title="새 대화 시작" onPress={newConversation} /></Card>}
      <Body muted style={{ fontSize: 12 }}>통증이 느껴지는 동작은 멈추고, 지속되면 전문가에게 확인해주세요.</Body>
    </>}
  </Screen>;
}
