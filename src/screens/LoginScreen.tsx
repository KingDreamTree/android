import React from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Body, ErrorNotice, Screen, Wordmark, colors, Text, illustrations, radius } from '../components/ui';
import { useApp } from '../state/AppState';
import { useTask } from '../lib/useTask';
import { KAKAO_NOT_CONFIGURED, kakaoConfigured } from '../lib/kakao';

export default function LoginScreen() {
  const { login, error, notice } = useApp(); const task = useTask();
  const start = () => void task.run(async () => { if (!kakaoConfigured) throw new Error(KAKAO_NOT_CONFIGURED); await login(); });
  const { height } = useWindowDimensions();
  return <Screen footer={<View style={{ gap: 12 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="카카오로 시작하기" accessibilityHint={kakaoConfigured ? undefined : KAKAO_NOT_CONFIGURED} accessibilityState={{ disabled: task.busy, busy: task.busy }} disabled={task.busy} onPress={start} style={({ pressed }) => [styles.kakao, (pressed || task.busy) && { opacity: 0.8 }]}>
      <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}><Path fill="#000000" d="M12 3C5.92 3 1 6.81 1 11.5c0 3.02 2.04 5.67 5.1 7.17l-1.02 3.7c-.09.32.27.57.54.38l4.37-2.9c.65.1 1.32.15 2.01.15 6.08 0 11-3.81 11-8.5S18.08 3 12 3Z" /></Svg><Text style={styles.kakaoText}>{task.busy ? '시작하는 중…' : '카카오로 시작하기'}</Text>
    </Pressable>
    <Text style={styles.note}>{kakaoConfigured ? '카카오 계정으로 로그인하고 기록을 안전하게 이어가세요.' : KAKAO_NOT_CONFIGURED}</Text>
  </View>}>
    <View style={{ paddingTop: 16 }}><Wordmark /></View>
    <View style={{ gap: 14, paddingTop: 16 }}>
      <Text style={styles.headline}>내가 원하는 체형,{ '\n' }나에게 맞는 <Text style={{ color: colors.accent }}>루틴.</Text></Text>
      <Body muted>목표와 현재를 비교하고,{ '\n' }오늘의 운동으로 이어가세요.</Body>
    </View>
    <Image source={illustrations.onboardingHero} resizeMode="contain" style={{ width: '100%', height: Math.min(250, Math.max(160, height * 0.25)), marginVertical: 4 }} />
    <View style={styles.steps}>{['체형 비교', '맞춤 루틴', '운동 피드백'].map((label, index) => <View key={label} style={{ flex: 1, gap: 8 }}><Text style={{ color: colors.accent, fontSize: 12 }}>0{index + 1}</Text><Text style={{ color: colors.ink, fontSize: 13 }}>{label}</Text></View>)}</View>
    {notice && !task.error && <View accessibilityRole="alert" style={{ padding: 16, borderRadius: radius.lg, backgroundColor: colors.successSurface, borderWidth: 1, borderColor: colors.success }}><Text style={{ color: colors.success, lineHeight: 22 }}>{notice}</Text></View>}
    <ErrorNotice message={task.error ?? error} />
  </Screen>;
}
const styles = StyleSheet.create({
  headline: { fontSize: 30, lineHeight: 42, fontWeight: '700', color: colors.ink, letterSpacing: -1 },
  steps: { flexDirection: 'row', paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.line },
  kakao: { backgroundColor: '#FEE500', borderRadius: radius.sm, minHeight: 52, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center' },
  kakaoText: { color: 'rgba(0, 0, 0, 0.85)', fontSize: 15, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 17 },
});
