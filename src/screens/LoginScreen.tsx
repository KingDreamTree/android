import React from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ErrorNotice, Text, Wordmark, colors, illustrations, radius, type } from '../components/ui';
import { IllustrationStage, KakaoButton, TextureBackground } from '../components/brand';
import { FadeIn, useReducedMotion } from '../components/motion';
import { useApp } from '../state/AppState';
import { useTask } from '../lib/useTask';
import { KAKAO_NOT_CONFIGURED, kakaoConfigured } from '../lib/kakao';

/** Same tone as the onboarding: concrete texture, glowing 3D figure, one Kakao CTA. Login logic is unchanged. */
export default function LoginScreen() {
  const { login, error, notice } = useApp(); const task = useTask();
  const start = () => void task.run(async () => { if (!kakaoConfigured) throw new Error(KAKAO_NOT_CONFIGURED); await login(); });
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const artH = Math.round(Math.min(280, Math.max(170, height * 0.3)));
  return <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <TextureBackground />
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1 }}>
      {/* Scrolls when large fonts or a short screen need more room than the window (never overlaps the footer). */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <FadeIn><Wordmark /></FadeIn>
        <FadeIn index={1} style={{ gap: 12, paddingTop: 20 }}>
          <Text accessibilityRole="header" style={[type('heading1', 'bold'), { color: colors.ink }]}>내가 원하는 체형,{'\n'}나에게 맞는 <Text style={[type('heading1', 'bold'), { color: colors.accent }]}>루틴.</Text></Text>
          <Text style={[type('body1'), { color: colors.muted }]}>목표와 현재를 비교하고, 오늘의 운동으로 이어가세요.</Text>
        </FadeIn>
        <FadeIn index={2} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <IllustrationStage source={illustrations.onboardingHero} width={Math.min(width - 40, Math.round(artH * 1.34))} height={artH} float={!reduced} />
        </FadeIn>
        <FadeIn index={3} style={styles.steps}>
          {['체형 비교', '맞춤 루틴', 'AI 코치'].map((label, index) => <View key={label} style={{ flex: 1, gap: 4 }}>
            <Text style={[type('caption', 'bold'), { color: colors.accent }]}>0{index + 1}</Text>
            <Text style={[type('body2', 'medium'), { color: colors.ink }]}>{label}</Text>
          </View>)}
        </FadeIn>
      </ScrollView>
      <View style={styles.footer}>
        {notice && !task.error && <View accessibilityRole="alert" style={styles.notice}><Text style={[type('body2'), { color: colors.success }]}>{notice}</Text></View>}
        <ErrorNotice message={task.error ?? error} />
        <KakaoButton onPress={start} busy={task.busy} hint={kakaoConfigured ? undefined : KAKAO_NOT_CONFIGURED} />
        <Text style={[type('caption'), { color: colors.muted, textAlign: 'center' }]}>{kakaoConfigured ? '카카오 계정으로 로그인하고 기록을 안전하게 이어가세요.' : KAKAO_NOT_CONFIGURED}</Text>
      </View>
    </SafeAreaView>
  </View>;
}
const styles = StyleSheet.create({
  body: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12 },
  steps: { flexDirection: 'row', paddingTop: 16, paddingBottom: 8, borderTopWidth: 1, borderTopColor: colors.line },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 12 },
  notice: { padding: 16, borderRadius: radius.card, backgroundColor: colors.successSurface, borderWidth: 1, borderColor: colors.successBase },
});
