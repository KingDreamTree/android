import React from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Body, ErrorNotice, Screen, Wordmark, colors } from '../components/ui';
import { useApp } from '../state/AppState';
import { useTask } from '../lib/useTask';

export default function LoginScreen() {
  const { login } = useApp(); const task = useTask();
  const { height } = useWindowDimensions();
  return <Screen footer={<View style={{ gap: 12 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Google로 시작하기, 체험 로그인" disabled={task.busy} onPress={() => void task.run(login)} style={({ pressed }) => [styles.google, pressed && { opacity: 0.8 }]}>
      <Text style={styles.googleMark}>G</Text><Text style={styles.googleText}>{task.busy ? '시작하는 중…' : 'Google로 시작하기'}</Text>
    </Pressable>
    <Text style={styles.note}>지금은 Google 계정 연결 없이 체험 로그인으로 시작합니다.</Text>
  </View>}>
    <View style={{ paddingTop: 16 }}><Wordmark /></View>
    <View style={{ gap: 14, paddingTop: 16 }}>
      <Text style={styles.headline}>내가 원하는 체형,{ '\n' }나에게 맞는 <Text style={{ color: colors.accent }}>루틴.</Text></Text>
      <Body muted>목표와 현재를 비교하고,{ '\n' }오늘의 운동으로 이어가세요.</Body>
    </View>
    <Image source={require('../../assets/onboarding-hero-phone.png')} resizeMode="contain" style={{ width: '100%', height: Math.min(250, Math.max(160, height * 0.25)), marginVertical: 4 }} />
    <View style={styles.steps}>{['체형 비교', '맞춤 루틴', '운동 피드백'].map((label, index) => <View key={label} style={{ flex: 1, gap: 8 }}><Text style={{ color: colors.accent, fontSize: 12 }}>0{index + 1}</Text><Text style={{ color: colors.ink, fontSize: 13 }}>{label}</Text></View>)}</View>
    <ErrorNotice message={task.error} />
  </Screen>;
}
const styles = StyleSheet.create({
  headline: { fontSize: 30, lineHeight: 42, fontWeight: '700', color: colors.ink, letterSpacing: -1 },
  steps: { flexDirection: 'row', paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.line },
  google: { backgroundColor: colors.white, borderRadius: 12, minHeight: 52, padding: 14, flexDirection: 'row', gap: 16, alignItems: 'center', justifyContent: 'center' },
  googleMark: { fontSize: 22, fontWeight: '800', color: '#4285F4' },
  googleText: { color: colors.onAccent, fontSize: 15, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 17 },
});
