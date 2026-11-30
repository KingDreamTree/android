import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, Empty, ErrorNotice, FeedbackBadge, Header, Screen, Text, colors, illustrations, radius, type } from '../components/ui';
import { FadeIn, PressableScale, useMotionActive, useReducedMotion } from '../components/motion';
import { Portrait } from '../components/brand';
import { QUICK_QUESTIONS, splitChange } from '../lib/coach-view';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { storage } from '../lib/storage';
import { isDefinitiveRejection, type PendingCoachApply } from '../lib/workflows';
import { chatText, decideCoachRetry, toolEventLabel } from '../lib/coach-flow';
import { useTask } from '../lib/useTask';
import type { RootNavigation } from '../navigation';
import { dialog } from '../components/dialog';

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
  const newConversation = () => dialog.alert('현재 루틴으로 새 대화를 시작할까요?', pending ? '적용 요청은 서버에서 계속 처리될 수 있어요. 먼저 현재 루틴과 변경 이력을 확인해주세요.' : '이전 대화를 정리하고 현재 루틴을 기준으로 다시 상담해요.', [{ text: '돌아가기', style: 'cancel' }, { text: '새 대화 시작', onPress: () => void task.run(async () => { await clearPending(); await app.refresh(); await app.saveCoach(null); }) }]);
  const limitReached = Boolean(history && history.turn >= history.max_turns);
  // F-05: when the summary appears, show it from its top (the coach portrait) instead of scrolling to the very end,
  // which cut the portrait under the fixed header on 360×780dp.
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView> | null>(null); const summaryY = React.useRef<number | null>(null);
  const reducedMotion = useReducedMotion();
  React.useEffect(() => {
    if (!finalized) return;
    const id = setTimeout(() => { if (summaryY.current != null) scroll.current?.scrollTo({ y: Math.max(0, summaryY.current - 8), animated: !reducedMotion }); }, 350);
    return () => clearTimeout(id);
  }, [finalized, reducedMotion]);
  const canType = ready && !pending && Boolean(app.routine) && !finalized && !limitReached;
  if (outcome) return <Screen footer={<Button title={outcome === 'applied' ? '바뀐 루틴 보기' : '다음 운동 보러 가기'} onPress={() => outcome === 'applied' ? nav.navigate('Main', { screen: 'Routine' }) : nav.replace('Workout')} />}>
    <Header title="나의 코치" back={() => nav.goBack()} />
    <FadeIn style={{ alignItems: 'center', gap: 16, paddingTop: 24 }}>
      <Portrait source={illustrations.coachApplied} size={168} overscan={1.04} offsetX={0.06} />
      <Text accessibilityRole="header" style={[type('heading2', 'bold'), { color: colors.ink, textAlign: 'center' }]}>{outcome === 'applied' ? '다음 운동부터\n새 루틴으로 진행돼요!' : '오늘 대화는 기록해뒀어요.\n루틴은 그대로예요!'}</Text>
      <Text style={[type('body1'), { color: colors.muted, textAlign: 'center' }]}>{outcome === 'applied' ? '바뀐 내용은 루틴과 변경 이력에서 확인할 수 있어요.' : '다음 운동도 지금 루틴으로 이어가요.'}</Text>
    </FadeIn>
  </Screen>;
  return <Screen scrollRef={scroll} followContent={!finalized} footer={canType ? <Composer value={text} onChange={setText} busy={task.busy} onSend={() => send()} /> : undefined} header={<Header title="나의 코치" back={() => nav.goBack()} right={history ? <Badge>{`대화 ${history.turn}/${history.max_turns}`}</Badge> : undefined} />}>
    {!app.routine ? <Empty title="루틴을 만든 후 이야기해요" text="운동 루틴이 준비되면 피로도와 어려운 동작을 함께 조정할 수 있어요." action={<Button title="루틴 만들기" onPress={() => { if (app.analysis) nav.navigate('RoutineSetup'); else nav.navigate('Main', { screen: 'Home' }); }} />} /> : <>
      {app.config?.local_demo && <Badge>샘플 코치 · 실제 AI 상담은 연결 전입니다</Badge>}
      {!messages.length && !sending && <FadeIn style={{ gap: 14 }}>
        <CoachBubble text={'안녕하세요! 오늘 운동은 어떠셨나요?\n강도, 불편한 동작, 바꾸고 싶은 점을 알려주시면 다음 운동을 함께 조정해볼게요.'} />
        <View style={{ gap: 8, paddingLeft: 48 }}>{QUICK_QUESTIONS.map(value => <PressableScale key={value} haptic="selection" accessibilityRole="button" accessibilityLabel={`빠른 질문: ${value}`} disabled={task.busy || !ready || Boolean(pending)} onPress={() => send(value)} style={styles.quick}>
          <Text style={[type('body2', 'medium'), { color: colors.ink }]}>{value}</Text><Ionicons name="arrow-up-circle-outline" size={18} color={colors.muted} />
        </PressableScale>)}</View>
      </FadeIn>}
      {messages.map((m, i) => m.role === 'user' ? <UserBubble key={i} text={m.text} /> : <CoachBubble key={i} text={m.text} />)}
      {sending ? <><UserBubble text={sending} /><Typing /></> : null}
      {toolBadges.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 48 }}>{toolBadges.map(label => <FeedbackBadge key={label}>{label}</FeedbackBadge>)}</View>}
      <ErrorNotice message={task.error} />
      {pending && <Card style={{ gap: 12 }}><Body>전송한 변경의 적용 결과를 확인하고 있어요.</Body>{canResend ? <Button title="다시 적용" busy={task.busy} onPress={resend} /> : <Button variant="secondary" title="적용 결과 확인" busy={task.busy} onPress={() => void task.run(() => checkPending(pending))} />}<Button variant="ghost" title="현재 루틴 보기" onPress={() => nav.navigate('Main', { screen: 'Routine' })} /></Card>}
      {/* 24dp + hairline between the chat and the summary (시안 5 is its own section). */}
      {finalized && <View onLayout={e => { summaryY.current = e.nativeEvent.layout.y; }} style={{ gap: 12, marginTop: 2, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line }}>
        <FadeIn style={{ alignItems: 'center', gap: 12 }}>
          <Portrait source={illustrations.coachReflection} size={104} />
          <Text accessibilityRole="header" style={[type('subheading', 'bold'), { color: colors.ink, textAlign: 'center' }]}>좋아요! 정리해드릴게요.</Text>
          {finalized.summary ? <Text style={[type('body2'), { color: colors.muted, textAlign: 'center' }]}>{finalized.summary}</Text> : null}
        </FadeIn>
        {finalized.changes.length ? finalized.changes.map((change, i) => <FadeIn key={i} index={i + 1}><ChangeCard what={change.what} why={change.why} /></FadeIn>)
          : <FadeIn index={1}><ChangeCard what="변경 사항 없음" why="지금 루틴을 그대로 유지해도 좋아요." /></FadeIn>}
        <FadeIn index={finalized.changes.length + 2} style={{ gap: 10 }}>
          <Button title={pending ? '적용 결과 확인' : '이대로 적용할게요'} disabled={!ready} busy={task.busy} onPress={apply} />
          <Button variant="outline" title="그대로 둘게요" disabled={task.busy || Boolean(pending)} onPress={() => void task.run(async () => { await app.saveCoach(null); setOutcome('kept'); })} />
        </FadeIn>
      </View>}
      {limitReached && !finalized && <Card style={{ gap: 12 }}><Body>이번 대화를 마쳤어요. 추가로 조정하고 싶은 점은 새 대화에서 알려주세요.</Body><Button variant="secondary" title="새 대화 시작" onPress={newConversation} /></Card>}
      {history && <Button variant="ghost" title="현재 루틴으로 새 대화" icon="refresh" disabled={task.busy || !ready} onPress={newConversation} />}
      <Text style={[type('caption'), { color: colors.subtle }]}>통증이 느껴지는 동작은 멈추고, 지속되면 전문가에게 확인해주세요.</Text>
    </>}
  </Screen>;
}

/** Coach message: small round avatar + gray bubble (Figma 시안 4). */
function CoachBubble({ text }: { text: string }) {
  return <View accessible accessibilityLabel={`RE:FIT 코치: ${text}`} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: '92%' }}>
    <Portrait source={illustrations.coachThinking} size={40} glow={false} />
    <View style={[styles.bubble, styles.coach]}><Text style={[type('body2'), { color: colors.ink }]}>{text}</Text></View>
  </View>;
}
/** User message: Yellow 500 bubble, Gray 900 text, right aligned. */
function UserBubble({ text }: { text: string }) {
  return <View accessible accessibilityLabel={`나: ${text}`} style={[styles.bubble, styles.user]}><Text style={[type('body2', 'medium'), { color: colors.onAccent }]}>{text}</Text></View>;
}

/** Three dots rising in a wave while the coach is answering (static dim dots under reduced motion). */
function Typing() {
  const reduced = useReducedMotion();
  return <View accessible accessibilityLabel="코치가 답변을 준비하고 있어요" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
    <Portrait source={illustrations.coachThinking} size={40} glow={false} />
    <View style={[styles.bubble, styles.coach, { flexDirection: 'row', gap: 6, paddingVertical: 16 }]}>{[0, 1, 2].map(i => <Dot key={i} index={i} reduced={reduced} />)}</View>
  </View>;
}
function Dot({ index, reduced }: { index: number; reduced: boolean }) {
  // Runs only while the screen is focused, the app is active and motion is allowed (Codex R2); a reply can take
  // up to two minutes, so leaving the screen or turning on "remove animations" must stop it.
  const running = useMotionActive(!reduced);
  const y = useSharedValue(0);
  React.useEffect(() => {
    if (running) y.value = withDelay(index * 140, withRepeat(withSequence(withTiming(1, { duration: 280 }), withTiming(0, { duration: 280 }), withTiming(0, { duration: 260 })), -1));
    else { cancelAnimation(y); y.value = 0; }
    return () => cancelAnimation(y);
  }, [running, index, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * y.value }], opacity: 0.45 + 0.55 * y.value }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.muted }, style]} />;
}

/** 시안 5 change card: "스쿼트 → 레그프레스" shown as from → to, with the reason below. */
function ChangeCard({ what, why }: { what: string; why: string }) {
  const parts = splitChange(what);
  return <View accessible accessibilityLabel={`${what}. ${why}`} style={styles.change}>
    {'from' in parts
      ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}><Text style={[type('body1', 'bold'), { color: colors.muted }]}>{parts.from}</Text><Ionicons name="arrow-forward" size={16} color={colors.accent} /><Text style={[type('body1', 'bold'), { color: colors.ink }]}>{parts.to}</Text></View>
      : <Text style={[type('body1', 'bold'), { color: colors.ink, textAlign: 'center' }]}>{parts.text}</Text>}
    {why ? <Text style={[type('caption'), { color: colors.muted, textAlign: 'center' }]}>{why}</Text> : null}
  </View>;
}

/** Capsule input + round send button that turns yellow once there is text (Figma form + send icon). */
function Composer({ value, onChange, busy, onSend }: { value: string; onChange: (v: string) => void; busy: boolean; onSend: () => void }) {
  const ready = Boolean(value.trim()) && !busy;
  return <View style={styles.composer}>
    <TextInput accessibilityLabel="코치에게 보내기" placeholder="RE:FIT 코치에게 물어보세요" placeholderTextColor={colors.placeholder} value={value} onChangeText={onChange} multiline maxLength={2000} editable={!busy}
      style={[type('body2'), { flex: 1, maxHeight: 120, color: colors.ink, paddingVertical: 10, paddingHorizontal: 4 }]} />
    <PressableScale haptic={ready ? 'tap' : false} accessibilityRole="button" accessibilityLabel="보내기" accessibilityState={{ disabled: !ready, busy }} disabled={!ready} onPress={onSend}
      style={[styles.send, { backgroundColor: ready ? colors.accent : colors.raised }]}>
      <Ionicons name="paper-plane" size={18} color={ready ? colors.onAccent : colors.subtle} />
    </PressableScale>
  </View>;
}

const styles = StyleSheet.create({
  bubble: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20 },
  coach: { flexShrink: 1, backgroundColor: colors.raised, borderTopLeftRadius: 6 },
  user: { alignSelf: 'flex-end', maxWidth: '82%', backgroundColor: colors.accent, borderBottomRightRadius: 6 },
  quick: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 48, paddingHorizontal: 14, borderRadius: radius.chip, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  change: { gap: 6, padding: 16, borderRadius: radius.card, backgroundColor: colors.raised },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, borderRadius: radius.chip, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineStrong },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
