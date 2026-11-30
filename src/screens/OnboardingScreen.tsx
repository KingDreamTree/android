/**
 * First-run onboarding (3 pages). Shown once per device (storage 'onboardingVersion'); the last page continues
 * straight into Kakao login, or home for someone already signed in (rehearsal reset from 마이페이지).
 *
 * Motion: pager-view swipe; the illustration and its chips move slower than the page (parallax, UI thread);
 * the indicator's active dot stretches with the swipe; each page's text enters in sequence the first time it is
 * shown. Reduced motion: no parallax, float or rise — text fades only.
 */
import React from 'react';
import { BackHandler, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PagerView from 'react-native-pager-view';
import Animated, { interpolateColor, useAnimatedStyle, useEvent, useHandler, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { Body, Button, ErrorNotice, Text, Wordmark, colors, gray, illustrations, radius, type } from '../components/ui';
import { IllustrationStage, KakaoButton, Portrait, TextureBackground } from '../components/brand';
import { PressableScale, useReducedMotion } from '../components/motion';
import { duration, easing } from '../theme/motion';
import { useApp } from '../state/AppState';
import { useOnboarding } from '../state/OnboardingState';
import { useTask } from '../lib/useTask';
import { KAKAO_NOT_CONFIGURED, kakaoConfigured } from '../lib/kakao';

/** side: which edge the chip hugs; inset: distance from that edge as a fraction of the art area (≥16dp is guaranteed by the page padding). */
type Chip = { text: string; tone: 'accent' | 'neutral' | 'success'; side: 'left' | 'right'; inset: number; y: number };
type Slide = { key: string; step: string; title: [string, string, string]; body: string; image: number; chips: Chip[]; /** bust render cut at the edges: show it in a round portrait frame */ portrait?: boolean };
/** title = [before, highlighted, after] */
const SLIDES: Slide[] = [
  { key: 'compare', step: '체형 비교', title: ['원하는 몸과 지금의 나,\n', '나란히 비교', '해요'], body: '목표 사진과 현재 사진 두 장이면 충분해요. AI가 부위별 차이를 찾아 유사도로 알려드려요.', image: illustrations.photoGuide,
    chips: [{ text: '목표 사진', tone: 'accent', side: 'left', inset: 0.02, y: 0.18 }, { text: '현재 사진', tone: 'neutral', side: 'right', inset: 0.02, y: 0.52 }] },
  { key: 'routine', step: '맞춤 루틴', title: ['분석 결과로 만든\n나만의 ', '4주 루틴', ''], body: '운동할 수 있는 날만 고르면, 차이가 큰 부위를 중심으로 매일의 운동을 짜드려요.', image: illustrations.onboardingHero,
    chips: [{ text: '주 3일 · 4주 플랜', tone: 'accent', side: 'right', inset: 0.02, y: 0.08 }, { text: '부위별 집중', tone: 'neutral', side: 'left', inset: 0.04, y: 0.62 }] },
  { key: 'coach', step: 'AI 코치 · 변화 기록', title: ['코치와 함께 조정하고,\n', '변화', '는 기록으로'], body: '운동 후 힘들었던 점을 말하면 루틴을 바꿔드려요. 다시 찍은 사진으로 목표에 얼마나 가까워졌는지 확인하세요.', image: illustrations.coachApplied,
    chips: [{ text: '스쿼트 → 레그프레스', tone: 'success', side: 'left', inset: 0, y: 0.1 }, { text: '이번 달 유사도 기록', tone: 'neutral', side: 'right', inset: 0, y: 0.7 }], portrait: true },
];

/** pager-view onPageScroll → shared value (README "Reanimated onPageScroll handler"). */
function usePageScrollHandler(handlers: { onPageScroll: (e: { position: number; offset: number }) => void }, deps?: unknown[]) {
  const { doDependenciesDiffer } = useHandler(handlers as never, deps);
  return useEvent((event: { eventName: string; position: number; offset: number }) => {
    'worklet';
    if (handlers.onPageScroll && event.eventName.endsWith('onPageScroll')) handlers.onPageScroll(event);
  }, ['onPageScroll'], doDependenciesDiffer);
}
const AnimatedPager = Animated.createAnimatedComponent(PagerView);

export default function OnboardingScreen() {
  const app = useApp(); const onboarding = useOnboarding(); const task = useTask();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const pager = React.useRef<PagerView>(null);
  const progress = useSharedValue(0);
  const [page, setPage] = React.useState(0);
  const [visited, setVisited] = React.useState<Set<number>>(() => new Set([0]));
  const last = page === SLIDES.length - 1;

  const scroll = usePageScrollHandler({ onPageScroll: e => { 'worklet'; progress.value = e.position + e.offset; } });
  const go = (to: number) => { pager.current?.setPage(to); };
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (page > 0) { go(page - 1); return true; } return false; });
    return () => sub.remove();
  }, [page]);

  const finish = () => void onboarding.complete();
  const start = () => void task.run(async () => {
    if (!kakaoConfigured) throw new Error(KAKAO_NOT_CONFIGURED);
    await app.login();
    await onboarding.complete();
  });

  return <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <TextureBackground />
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1 }}>
      <View style={styles.top}>
        <Wordmark />
        {!last && <PressableScale accessibilityRole="button" accessibilityLabel="온보딩 건너뛰기" onPress={finish} hitSlop={8} style={styles.skip}><Text style={[type('body2', 'medium'), { color: colors.muted }]}>건너뛰기</Text></PressableScale>}
      </View>
      <AnimatedPager ref={pager as never} style={{ flex: 1 }} initialPage={0} onPageScroll={scroll as never}
        onPageSelected={e => { const p = e.nativeEvent.position; setPage(p); setVisited(v => (v.has(p) ? v : new Set(v).add(p))); }}>
        {SLIDES.map((slide, index) => <View key={slide.key} collapsable={false} style={{ flex: 1 }}>
          <SlideView slide={slide} index={index} progress={progress} width={width} shown={visited.has(index)} reduced={reduced} />
        </View>)}
      </AnimatedPager>
      <View style={styles.bottom}>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={`${SLIDES.length}장 중 ${page + 1}번째`} style={styles.dots}>
          {SLIDES.map((s, i) => <Dot key={s.key} index={i} progress={progress} />)}
        </View>
        <ErrorNotice message={task.error ?? (last ? app.error : null)} />
        {!last ? <Button title="다음" onPress={() => go(page + 1)} />
          : app.signedIn ? <Button title="시작하기" onPress={finish} />
          : <View style={{ gap: 10 }}>
            <KakaoButton onPress={start} busy={task.busy} hint={kakaoConfigured ? undefined : KAKAO_NOT_CONFIGURED} />
            <Text style={[type('caption'), { color: colors.muted, textAlign: 'center' }]}>{kakaoConfigured ? '카카오 계정으로 로그인하고 기록을 안전하게 이어가세요.' : KAKAO_NOT_CONFIGURED}</Text>
          </View>}
      </View>
    </SafeAreaView>
  </View>;
}

function Dot({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(progress.value - index));
    return { width: 8 + 16 * near, backgroundColor: interpolateColor(near, [0, 1], [gray[700], colors.accent]) };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

function ChipView({ chip }: { chip: Chip }) {
  const palette = chip.tone === 'accent' ? { bg: 'rgba(58,56,47,0.95)', fg: colors.accent, border: colors.hairlight }
    : chip.tone === 'success' ? { bg: colors.successSurface, fg: colors.success, border: colors.successBase }
    : { bg: 'rgba(59,59,59,0.92)', fg: colors.ink, border: colors.line };
  return <View style={[styles.chip, { backgroundColor: palette.bg, borderColor: palette.border }]}><Text style={[type('caption', 'bold'), { color: palette.fg }]}>{chip.text}</Text></View>;
}

/** Fades (and, with motion, rises 14dp) as `value` goes 0 → 1. */
function Rise({ value, reduced, children }: React.PropsWithChildren<{ value: SharedValue<number>; reduced: boolean }>) {
  const style = useAnimatedStyle(() => ({ opacity: value.value, transform: [{ translateY: reduced ? 0 : (1 - value.value) * 14 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function SlideView({ slide, index, progress, width, shown, reduced }: { slide: Slide; index: number; progress: SharedValue<number>; width: number; shown: boolean; reduced: boolean }) {
  // Parallax: the page itself moves by -width per page; the art drifts back 40% of that, chips 20% (closer = faster).
  const art = useAnimatedStyle(() => ({ transform: [{ translateX: reduced ? 0 : (progress.value - index) * width * 0.4 }] }));
  const near = useAnimatedStyle(() => ({ transform: [{ translateX: reduced ? 0 : (progress.value - index) * width * 0.2 }] }));
  const enter = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  React.useEffect(() => {
    if (!shown) return;
    enter.forEach((v, i) => { v.value = withDelay(i * 80, withTiming(1, { duration: reduced ? duration.reduced : duration.slow, easing: easing.decelerate })); });
    // enter values are stable shared values
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, reduced]);
  // The art fits whatever height is left after the text (large fonts / short screens shrink it, never overlap it).
  const [artArea, setArtArea] = React.useState(0);
  const artH = Math.max(120, Math.min(300, Math.round(width * 0.78), artArea ? artArea - 16 : 300));
  return <View style={{ flex: 1, paddingHorizontal: 24 }}>
    <View onLayout={e => setArtArea(Math.round(e.nativeEvent.layout.height))} style={{ flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Animated.View style={art}>{slide.portrait
        ? <Portrait source={slide.image} size={Math.round(artH * 0.86)} overscan={1.04} offsetX={0.06} />
        : <IllustrationStage source={slide.image} width={Math.round(artH * 0.92)} height={artH} float={!reduced} />}</Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, near]}>
        {slide.chips.map(chip => <View key={chip.text} style={{ position: 'absolute', top: `${chip.y * 100}%`, [chip.side]: `${chip.inset * 100}%` }}><ChipView chip={chip} /></View>)}
      </Animated.View>
    </View>
    {/* Text scrolls inside the page if it outgrows ~half of it (200% font scale), so it never runs under the footer. */}
    <ScrollView style={{ flexGrow: 0, maxHeight: '58%' }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }} showsVerticalScrollIndicator={false} nestedScrollEnabled>
      <Rise value={enter[0]} reduced={reduced}><Text style={[type('caption', 'bold'), { color: colors.accent }]}>{`0${index + 1} · ${slide.step}`}</Text></Rise>
      <Rise value={enter[1]} reduced={reduced}><Text accessibilityRole="header" style={[type('heading1', 'bold'), { color: colors.ink }]}>{slide.title[0]}<Text style={[type('heading1', 'bold'), { color: colors.accent }]}>{slide.title[1]}</Text>{slide.title[2]}</Text></Rise>
      <Rise value={enter[2]} reduced={reduced}><Body muted>{slide.body}</Body></Rise>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, minHeight: 56 },
  skip: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' },
  bottom: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 16 },
  dots: { flexDirection: 'row', gap: 6, alignSelf: 'center', height: 8, alignItems: 'center' },
  dot: { height: 8, borderRadius: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.chip, borderWidth: 1 },
});
