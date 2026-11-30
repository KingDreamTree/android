import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Body, Button, Card, ErrorNotice, Header, Label, Row, Screen, colors, s } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { useTask } from '../lib/useTask';
import type { RootNavigation } from '../navigation';

export default function ProfileScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask();
  const [connection, setConnection] = useState('');
  const checkConnection = () => void task.run(async signal => { const result = await api.health(signal); setConnection(result.status === 'ok' ? result.mode === 'local_demo' ? '로컬 체험 서버에 연결되어 있어요. AI 결과는 샘플로 제공돼요.' : '서버에 정상적으로 연결되어 있어요.' : '서버 상태를 다시 확인해주세요.'); });
  const remove = () => Alert.alert('계정과 데이터를 삭제할까요?', '사진, 분석 결과, 인바디, 운동 기록이 삭제됩니다. 삭제 후 복원할 수 없습니다.', [{ text: '취소', style: 'cancel' }, { text: '모두 삭제', style: 'destructive', onPress: () => void task.run(app.deleteAccount) }]);
  return <Screen><Header title="마이페이지" />
    <Row style={{ paddingVertical: 16 }}><View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="person-outline" size={27} color={colors.accent} /></View><View style={{ flex: 1, gap: 6 }}><Text style={[s.subtitle, { fontSize: 23 }]}>카카오 회원</Text><Body muted style={{ fontSize: 12 }}>나의 운동과 변화를 기록하는 공간</Body></View></Row>
    <Card><Row>{[[String(app.routine?.progress.completed_count || 0), '완료한 운동'], [app.routine ? `${app.routine.exercise_days_per_week}일` : '—', '주간 운동'], [app.analysis ? '1' : '0', '현재 분석']].map(([value, title]) => <View key={title} style={{ flex: 1, gap: 7, alignItems: 'center' }}><Text style={{ color: colors.accent, fontSize: 26, fontWeight: '600' }}>{value}</Text><Text style={{ fontSize: 11, color: colors.muted }}>{title}</Text></View>)}</Row></Card>
    <Label>나의 활동</Label>
    {[
      { title: '운동 기록', icon: 'calendar-outline' as const, action: () => nav.navigate('Progress') },
      { title: '루틴 피드백', icon: 'chatbubble-outline' as const, action: () => nav.navigate('Coach') },
    ].map(item => <Pressable key={item.title} accessibilityRole="button" onPress={item.action} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line }}><Ionicons name={item.icon} size={20} color={colors.ink} /><Text style={{ flex: 1, color: colors.ink, fontSize: 15 }}>{item.title}</Text><Ionicons name="chevron-forward" size={16} color={colors.muted} /></Pressable>)}
    <Label>연결 상태</Label><Card>{connection && <Body muted>{connection}</Body>}<Button secondary title="서버 연결 확인" busy={task.busy} onPress={checkConnection} /></Card>
    <Label>계정</Label><Card><Badge>카카오 로그인</Badge><Body muted style={{ fontSize: 13 }}>로그아웃하면 이 기기의 로그인 정보와 임시 기록이 지워져요. 서버에 저장된 분석과 운동 기록은 유지돼요.</Body><Button secondary title="로그아웃" busy={task.busy} onPress={() => void task.run(app.logout)} /></Card>
    <Pressable accessibilityRole="button" disabled={task.busy} onPress={remove} style={{ paddingVertical: 14 }}><Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center', textDecorationLine: 'underline' }}>계정 및 데이터 삭제</Text></Pressable><ErrorNotice message={task.error} />
    <Body muted style={{ textAlign: 'center', fontSize: 11 }}>RE:FIT · Version 1.0.0</Body>
  </Screen>;
}
