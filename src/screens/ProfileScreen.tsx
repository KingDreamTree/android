import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Badge, Body, Button, Card, ErrorNotice, Field, Header, Label, Row, Screen, colors, metric, radius, s, Text, type } from '../components/ui';
import { AnimatedNumber } from '../components/motion';
import { NavigationRow } from '../components/patterns';
import { KakaoMark } from '../components/brand';
import { useNickname } from '../state/useNickname';
import { displayName, NICKNAME_MAX } from '../lib/nickname';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { useTask } from '../lib/useTask';
import { createTapCounter } from '../lib/onboarding';
import { useOnboarding } from '../state/OnboardingState';
import { haptic } from '../components/haptics';
import { displayProgress } from '../lib/routine-progress';
import { weekDone, weekStrip } from '../lib/home-state';
import type { RootNavigation } from '../navigation';
import { dialog } from '../components/dialog';

const SUPPORT_URL = 'https://github.com/KingDreamTree/android/issues';
const APP_VERSION = Constants.expoConfig?.version ?? '—';

export default function ProfileScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  // Separate tasks: a running logout must not spin the delete button (and vice versa).
  const connectionTask = useTask(); const logoutTask = useTask(); const deleteTask = useTask(); const supportTask = useTask();
  const [connection, setConnection] = useState('');
  // Rehearsal: 5 taps on the version text within 3s show the onboarding again (device flag reset).
  const onboarding = useOnboarding();
  const nick = useNickname(); const nickname = nick.nickname;
  const [editing, setEditing] = useState(false); const [draftName, setDraftName] = useState(''); const [nameError, setNameError] = useState<string | null>(null);
  const saveName = () => void nick.save(draftName).then(result => { if (result.ok) { setEditing(false); haptic.success(); } else { setNameError(result.error); haptic.error(); } });
  // Hidden demo/dev menu (5 taps on the version within 3s): replay onboarding, or show the connection check.
  // The connection card is hidden by default even in dev builds (it was visible in dev-client demos).
  const [debug, setDebug] = useState(false);
  const [versionTap] = useState(() => createTapCounter(5, 3000, () => {
    haptic.success();
    dialog.alert('시연·개발 메뉴', '필요한 항목을 고르세요.', [
      { text: '취소', style: 'cancel' },
      { text: '개발용 연결 상태 보기/숨기기', onPress: () => setDebug(v => !v) },
      { text: '온보딩 다시 보기', onPress: () => void onboarding.reset() },
    ]);
  }));
  const checkConnection = () => void connectionTask.run(async signal => { const result = await api.health(signal); setConnection(result.status === 'ok' ? result.mode === 'local_demo' ? '로컬 체험 서버에 연결되어 있어요. AI 결과는 샘플로 제공돼요.' : '서버에 정상적으로 연결되어 있어요.' : '서버 상태를 다시 확인해주세요.'); });
  const logout = () => dialog.alert('로그아웃할까요?', '이 기기의 로그인 정보와 임시 기록이 지워져요.\n로그아웃해도 서버에 저장된 분석과 운동 기록은 유지돼요.', [{ text: '취소', style: 'cancel' }, { text: '로그아웃', onPress: () => void logoutTask.run(app.logout) }]);
  // Two steps: intent, then the exact scope. Success feedback is shown on the login screen.
  const remove = () => dialog.alert('계정을 탈퇴할까요?', '탈퇴하면 RE:FIT의 모든 기록이 사라져요.', [{ text: '취소', style: 'cancel' }, {
    text: '계속', style: 'destructive', onPress: () => dialog.alert('삭제되는 데이터를 확인해주세요', '• 등록한 사진과 체형 분석 결과\n• 인바디 수치\n• 루틴과 운동·변경 기록\n\n삭제 후에는 복원할 수 없습니다.', [{ text: '취소', style: 'cancel' }, { text: '모두 삭제하고 탈퇴', style: 'destructive', onPress: () => void deleteTask.run(app.deleteAccount) }]),
  }]);
  const contact = () => void supportTask.run(async () => { await Linking.openURL(SUPPORT_URL).catch(() => { throw new Error('문의 페이지를 열지 못했어요. 브라우저에서 ' + SUPPORT_URL + ' 로 접속해주세요.'); }); });
  const shown = app.routine ? displayProgress(app.routine.progress) : null;
  // "이번 주 운동" = days done this week / weekly target (exercise_days_per_week is the target, not days done).
  const week = app.routine ? weekStrip(app.routine.progress, app.routine.exercise_days_per_week) : null;
  const busy = logoutTask.busy || deleteTask.busy;
  const row = (title: string, icon: React.ComponentProps<typeof Ionicons>['name'], action: () => void) => <NavigationRow key={title} icon={icon} title={title} onPress={action} />;
  return <Screen><Header title="마이페이지" />
    <Row style={{ paddingVertical: 16 }}><View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="person-outline" size={27} color={colors.accent} /></View><View style={{ flex: 1, gap: 6 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text numberOfLines={1} style={[type('heading2', 'bold'), { color: colors.ink, flexShrink: 1 }]}>{displayName(nickname)}</Text><Pressable accessibilityRole="button" accessibilityLabel={nickname ? '닉네임 바꾸기' : '닉네임 정하기'} onPress={() => { setDraftName(nickname ?? ''); setNameError(null); setEditing(true); }} hitSlop={4} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="create-outline" size={18} color={colors.muted} /></Pressable></View><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><KakaoMark size={18} /><Text style={[type('caption', 'medium'), { color: colors.ink }]}>카카오 계정 연결됨</Text></View><Body muted style={{ fontSize: 12 }}>{app.user?.created_at ? `${new Date(app.user.created_at).toLocaleDateString('ko-KR')}부터 함께하는 중` : '나의 운동과 변화를 기록하는 공간'}</Body></View></Row>
    {editing && <Card style={{ gap: 12 }}>
      <Field label="닉네임" value={draftName} onChangeText={value => { setDraftName(value); setNameError(null); }} maxLength={24} autoFocus placeholder="홈 인사에 쓸 이름" hint={nameError ?? undefined} returnKeyType="done" onSubmitEditing={saveName} />
      <Text style={[type('caption'), { color: colors.muted }]}>이 기기에만 저장돼요 · 한글·영문·숫자 1~{NICKNAME_MAX}자 · 로그아웃하면 지워져요</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button variant="ghost" title="취소" onPress={() => setEditing(false)} /></View>
        <View style={{ flex: 1 }}><Button title="저장" onPress={saveName} /></View>
      </View>
      {nickname ? <Button variant="ghost" title="닉네임 지우기" onPress={() => void nick.clear().then(() => setEditing(false))} /> : null}
    </Card>}
    <Card style={{ flexDirection: 'row', paddingVertical: 18, paddingHorizontal: 8 }}>{([
      { icon: 'checkmark-done-outline', value: shown?.completedCount ?? null, suffix: '회', title: '완료한 운동' },
      { icon: 'calendar-outline', value: week ? weekDone(week) : null, suffix: week ? `/${week.length}일` : '일', title: '이번 주 운동' },
      { icon: 'pie-chart-outline', value: shown?.percent ?? null, suffix: '%', title: '루틴 진행률' },
    ] as const).map((stat, i) => <View key={stat.title} style={{ flex: 1, flexDirection: 'row' }}>
      {i > 0 && <View style={{ width: 1, marginVertical: 6, backgroundColor: colors.line }} />}
      <View accessible accessibilityLabel={`${stat.title} ${stat.value == null ? '없음' : `${stat.value}${stat.suffix}`}`} style={{ flex: 1, gap: 6, alignItems: 'center' }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={stat.icon} size={16} color={colors.accent} /></View>
        {stat.value == null ? <Text style={[metric.md, { color: colors.muted }]}>—</Text> : <AnimatedNumber value={stat.value} suffix={stat.suffix} style={[metric.md, { color: colors.ink }]} suffixStyle={{ fontSize: 13, color: colors.muted }} />}
        <Text style={[type('caption'), { color: colors.muted }]}>{stat.title}</Text>
      </View>
    </View>)}</Card>
    {/* Sections share one rhythm: label, then rows with hairlines (no extra gap between rows). */}
    <View style={styles.section}><Label>나의 활동</Label><View>
      {row('월별 변화 기록', 'trending-up-outline', () => nav.navigate('Progress'))}
      {row('운동·루틴 변경 기록', 'time-outline', () => nav.navigate('History'))}
      {row('코치와 루틴 조정', 'chatbubble-outline', () => nav.navigate('Coach'))}
    </View></View>
    <View style={styles.section}><Label>도움말</Label><View>{row('문의하기', 'mail-outline', contact)}</View><ErrorNotice message={supportTask.error} /></View>
    {debug && <View style={styles.section}><Label>개발용 · 연결 상태</Label><Card>{connection && <Body muted>{connection}</Body>}<Button variant="secondary" title="서버 연결 확인" busy={connectionTask.busy} onPress={checkConnection} /><ErrorNotice message={connectionTask.error} /></Card></View>}
    <View style={styles.section}><Label>계정</Label><View>
      <NavigationRow icon="log-out-outline" title="로그아웃" onPress={logout} busy={logoutTask.busy} disabled={busy} />
      <NavigationRow icon="person-remove-outline" title={deleteTask.busy ? '계정과 데이터를 삭제하는 중…' : '계정 탈퇴'} tone="danger" onPress={remove} busy={deleteTask.busy} disabled={busy} accessibilityLabel="계정 탈퇴 및 데이터 삭제" />
    </View><ErrorNotice message={logoutTask.error} /><ErrorNotice message={deleteTask.error} /></View>
    <Pressable onPress={versionTap} accessibilityLabel={`RE:FIT 버전 ${APP_VERSION}`} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={[type('caption'), { color: colors.muted, textAlign: 'center' }]}>RE:FIT · 버전 {APP_VERSION}</Text></Pressable>
  </Screen>;
}

const styles = StyleSheet.create({ section: { gap: 4 } });
