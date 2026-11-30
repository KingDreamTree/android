/**
 * First-run onboarding (3 pages). Shown once per device (storage 'onboardingVersion'); the last page continues
 * straight into Kakao login, or home for someone already signed in (rehearsal reset from 마이페이지).
 *
 * Each page shows 1–2 decorative mini UI cards (a preview of the feature) beside the art, never over the face or
 * hands. They rise after the text the first time the page is shown.
 * Motion: pager-view swipe; the illustration and its cards move slower than the page (parallax, UI thread);
 * the indicator's active dot stretches with the swipe; each page's text enters in sequence the first time it is
 * shown. Reduced motion: no parallax, float or rise — text fades only, cards are static.
 */
import React from 'react';
import { BackHandler, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PagerView from 'react-native-pager-view';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useEvent, useHandler, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { Body, Button, ErrorNotice, Text, Wordmark, colors, elevation, gray, illustrations, radius, type } from '../components/ui';
import { IllustrationStage, KakaoButton, Portrait, RadialGlow, TextureBackground } from '../components/brand';
import { PressableScale, useReducedMotion } from '../components/motion';
import { duration, easing } from '../theme/motion';
import { useApp } from '../state/AppState';
import { useOnboarding } from '../state/OnboardingState';
import { useTask } from '../lib/useTask';
import { KAKAO_NOT_CONFIGURED, kakaoConfigured } from '../lib/kakao';

/** cards: which mini UI preview the page shows; the art moves aside (artShift, fraction of the stage width) to make room. */
type Slide = { key: string; step: string; title: [string, string, string]; body: string; image: number; cards: 'compare' | 'routine' | 'coach'; artShift: number; /** bust render cut at the edges: show it in a round portrait frame */ portrait?: boolean };
/** title = [before, highlighted, after] */
const SLIDES: Slide[] = [
  { key: 'compare', step: '체형 비교', title: ['원하는 몸과 지금의 나,\n', '나란히 비교', '해요'], body: '목표와 현재 사진 두 장으로\n부위별 차이를 알려드려요.', image: illustrations.photoGuide, cards: 'compare', artShift: -0.17 },
  { key: 'routine', step: '맞춤 루틴', title: ['분석 결과로 만든\n나만의 ', '4주 루틴', ''], body: '운동 횟수만 고르면\n약한 부위 중심으로 루틴을 짜드려요.', image: illustrations.onboardingHero, cards: 'routine', artShift: 0.12 },
  { key: 'coach', step: 'AI 코치 · 변화 기록', title: ['코치와 함께 조정하고,\n', '변화', '는 기록으로'], body: '힘들었던 점을 말하면 루틴을 바꾸고,\n변화는 매달 기록해요.', image: illustrations.coachApplied, cards: 'coach', artShift: 0.04, portrait: true },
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
  const [artArea, setArtArea] = React.useState(0);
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
      <View style={{ flex: 1 }}>
      {/* One light in the room behind all pages: never clipped by a page or the art area (see RoomGlow). */}
      <RoomGlow progress={progress} width={width} artArea={artArea} />
      <AnimatedPager ref={pager as never} style={{ flex: 1 }} initialPage={0} onPageScroll={scroll as never}
        onPageSelected={e => { const p = e.nativeEvent.position; setPage(p); setVisited(v => (v.has(p) ? v : new Set(v).add(p))); }}>
        {SLIDES.map((slide, index) => <View key={slide.key} collapsable={false} style={{ flex: 1 }}>
          <SlideView slide={slide} index={index} progress={progress} width={width} shown={visited.has(index)} reduced={reduced} onArtArea={index === 0 ? setArtArea : undefined} />
        </View>)}
      </AnimatedPager>
      </View>
      <View style={styles.bottom}>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={`${SLIDES.length}장 중 ${page + 1}번째`} style={styles.dots}>
          {SLIDES.map((s, i) => <Dot key={s.key} index={i} progress={progress} />)}
        </View>
        <ErrorNotice message={task.error ?? (last ? app.error : null)} />
        {!last ? <Button title="다음" onPress={() => go(page + 1)} />
          : app.signedIn ? <Button title="시작하기" onPress={finish} />
          : <View style={{ gap: 10 }}>
            <KakaoButton onPress={start} busy={task.busy} hint={kakaoConfigured ? undefined : KAKAO_NOT_CONFIGURED} />
            {!kakaoConfigured && <Text style={[type('caption'), { color: colors.muted, textAlign: 'center' }]}>{KAKAO_NOT_CONFIGURED}</Text>}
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

/* Mini UI cards: decorative previews (hidden from screen readers; the page text says the same). Neutral card
 * surface; Yellow only on text, dots and lines. Font scale is capped so they keep their size next to the art. */
const CARD_W = 148;
const SCALE_CAP = 1.15;
function MiniCard({ children, width = CARD_W, tone = 'neutral' }: React.PropsWithChildren<{ width?: number; tone?: 'neutral' | 'success' }>) {
  return <View style={[styles.card, elevation[1], { width }, tone === 'success' && { backgroundColor: colors.successSurface, borderColor: colors.successBase }]}>{children}</View>;
}
function Caption({ children, color = colors.muted, bold = false }: { children: React.ReactNode; color?: string; bold?: boolean }) {
  return <Text maxFontSizeMultiplier={SCALE_CAP} numberOfLines={1} style={[type('caption', bold ? 'bold' : 'medium'), { color }]}>{children}</Text>;
}
/** A photo slot with a body silhouette and Yellow part dots (fractions of the frame). */
function Frame({ label, dots }: { label: string; dots: [number, number][] }) {
  return <View style={{ flex: 1, gap: 4 }}>
    <Caption>{label}</Caption>
    <View style={styles.frame}>
      <Ionicons name="body" size={40} color={gray[600]} />
      {dots.map(([x, y]) => <View key={`${x}-${y}`} style={[styles.partDot, { left: `${x * 100}%`, top: `${y * 100}%` }]} />)}
    </View>
  </View>;
}
function CompareCard() {
  return <MiniCard>
    <View style={{ flexDirection: 'row', gap: 6 }}>
      <Frame label="목표" dots={[[0.28, 0.3], [0.62, 0.62]]} />
      <Frame label="현재" dots={[[0.28, 0.3], [0.62, 0.62]]} />
    </View>
    <View style={styles.rowBetween}><Caption>유사도</Caption><Text maxFontSizeMultiplier={SCALE_CAP} style={[type('body2', 'bold'), { color: colors.accent, fontVariant: ['tabular-nums'] }]}>70</Text></View>
  </MiniCard>;
}
function RoutineCards() {
  return <View>
    {/* Next day peeks out behind today's card. */}
    <View style={{ marginLeft: 14, marginBottom: -8, opacity: 0.7 }}><MiniCard width={CARD_W - 14}><Caption>DAY 2 · 당기기</Caption></MiniCard></View>
    <MiniCard>
      <View style={styles.rowBetween}><Caption color={colors.accent} bold>DAY 1</Caption><View style={styles.pill}><Caption>주 3회</Caption></View></View>
      <Text maxFontSizeMultiplier={SCALE_CAP} numberOfLines={1} style={[type('body2', 'bold'), { color: colors.ink }]}>밀기</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {[0, 1, 2].map(i => <View key={i} style={styles.setDot} />)}
        <Caption>운동 3개</Caption>
      </View>
    </MiniCard>
  </View>;
}
function SwapCard() {
  return <MiniCard tone="success" width={176}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name="swap-horizontal" size={14} color={colors.success} />
      <Caption color={colors.success} bold>스쿼트 → 레그프레스</Caption>
    </View>
  </MiniCard>;
}
/** Monthly similarity 45 → 55 → 70 as a three-point Yellow line. */
function TrendCard() {
  const w = CARD_W - 20; const h = 30; const values = [45, 55, 70];
  const pts = values.map((v, i) => [Math.round((i / (values.length - 1)) * (w - 8)) + 4, Math.round(h - 4 - ((v - 40) / 35) * (h - 8))] as const);
  return <MiniCard>
    <View style={styles.rowBetween}><Caption>유사도</Caption><Text maxFontSizeMultiplier={SCALE_CAP} style={[type('caption', 'bold'), { color: colors.ink, fontVariant: ['tabular-nums'] }]}>45 → <Text maxFontSizeMultiplier={SCALE_CAP} style={[type('caption', 'bold'), { color: colors.accent }]}>70</Text></Text></View>
    <Svg width={w} height={h}>
      <Polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 3.5 : 2.5} fill={i === pts.length - 1 ? colors.accent : gray[500]} />)}
    </Svg>
  </MiniCard>;
}

/** Fades (and, with motion, rises 14dp) as `value` goes 0 → 1. */
function Rise({ value, reduced, children }: React.PropsWithChildren<{ value: SharedValue<number>; reduced: boolean }>) {
  const style = useAnimatedStyle(() => ({ opacity: value.value, transform: [{ translateY: reduced ? 0 : (1 - value.value) * 14 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Art height for the page's art area (large fonts / short screens shrink it, never overlap the text). */
const artHeight = (width: number, artArea: number) => Math.max(120, Math.min(300, Math.round(width * 0.78), artArea ? artArea - 16 : 300));
const CARDS_MIN_ART = 190;
/** Horizontal offset of the page's art (cards push it aside), in dp. */
const artOffset = (slide: Slide, width: number, artH: number) => (artH >= CARDS_MIN_ART ? Math.round(slide.artShift * (width - 48)) : 0);

/**
 * The Yellow glow behind the characters, drawn once at screen level instead of inside each page: the art area
 * clips (overflow hidden, 24dp page padding) and so does each pager page, which cut the glow into straight
 * edges once the art moved aside. Its centre follows the character of the page in view (artShift included) and
 * glides between pages with the swipe; its diameter is capped per page so the gradient is fully transparent
 * before the screen edge and the area above the pager. Linear interpolation between two capped pages stays
 * inside both caps, so mid-swipe frames never clip either.
 */
function RoomGlow({ progress, width, artArea }: { progress: SharedValue<number>; width: number; artArea: number }) {
  const artH = artHeight(width, artArea);
  const cy = artArea / 2;
  const geo = SLIDES.map(slide => {
    const cx = width / 2 + artOffset(slide, width, artH);
    const size = Math.max(0, Math.min(Math.round(artH * 1.25), 2 * Math.min(cx, width - cx) - 8, 2 * cy - 8));
    return { cx, size };
  });
  const max = Math.max(1, ...geo.map(g => g.size));
  const pages = geo.map((_, i) => i);
  const xs = geo.map(g => g.cx - max / 2); const scales = geo.map(g => g.size / max);
  const style = useAnimatedStyle(() => ({ transform: [
    { translateX: interpolate(progress.value, pages, xs, 'clamp') },
    { scale: interpolate(progress.value, pages, scales, 'clamp') },
  ] }));
  if (!artArea) return null;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: cy - max / 2, width: max, height: max }, style]}>
    <RadialGlow width={max} />
  </Animated.View>;
}

function SlideView({ slide, index, progress, width, shown, reduced, onArtArea }: { slide: Slide; index: number; progress: SharedValue<number>; width: number; shown: boolean; reduced: boolean; onArtArea?: (h: number) => void }) {
  // Parallax: the page itself moves by -width per page; the art drifts back 40% of that, cards 20% (closer = faster).
  const art = useAnimatedStyle(() => ({ transform: [{ translateX: reduced ? 0 : (progress.value - index) * width * 0.4 }] }));
  const near = useAnimatedStyle(() => ({ transform: [{ translateX: reduced ? 0 : (progress.value - index) * width * 0.2 }] }));
  const enter = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  const cards = useSharedValue(0);
  React.useEffect(() => {
    if (!shown) return;
    enter.forEach((v, i) => { v.value = withDelay(i * 80, withTiming(1, { duration: reduced ? duration.reduced : duration.slow, easing: easing.decelerate })); });
    // Cards follow the text (after the body starts), so the page reads title → body → preview.
    cards.value = reduced ? 1 : withDelay(3 * 80 + 120, withTiming(1, { duration: duration.slow, easing: easing.decelerate }));
    // enter values are stable shared values
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, reduced]);
  // The art fits whatever height is left after the text (large fonts / short screens shrink it, never overlap it).
  const [artArea, setArtArea] = React.useState(0);
  const artH = artHeight(width, artArea);
  const stageW = width - 48;
  // Below this the cards would crowd the art (very short screens / huge fonts): show the art alone, centred.
  const withCards = artH >= CARDS_MIN_ART;
  const shift = artOffset(slide, width, artH);
  const cardStyle = useAnimatedStyle(() => ({ opacity: cards.value, transform: [{ translateY: reduced ? 0 : (1 - cards.value) * 14 }] }));
  return <View style={{ flex: 1, paddingHorizontal: 24 }}>
    <View onLayout={e => { const h = Math.round(e.nativeEvent.layout.height); setArtArea(h); onArtArea?.(h); }} style={{ flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ width: stageW, height: artH + 12, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[art, { left: shift }]}>{slide.portrait
          ? <View style={{ marginTop: withCards ? 24 : 0 }}><Portrait source={slide.image} size={Math.round(artH * (withCards ? 0.7 : 0.74))} overscan={1.04} offsetX={0.06} glow={false} /></View>
          : <IllustrationStage source={slide.image} width={Math.round(artH * (withCards ? 0.86 : 0.92))} height={withCards ? Math.round(artH * 0.94) : artH} glow={false} float={!reduced} />}</Animated.View>
        {withCards && <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, near]}>
          <Animated.View style={[StyleSheet.absoluteFill, cardStyle]}>
            {slide.cards === 'compare' && <View style={{ position: 'absolute', right: 0, bottom: '6%' }}><CompareCard /></View>}
            {slide.cards === 'routine' && <View style={{ position: 'absolute', left: 0, bottom: '4%' }}><RoutineCards /></View>}
            {slide.cards === 'coach' && <>
              <View style={{ position: 'absolute', left: 0, top: 0 }}><SwapCard /></View>
              <View style={{ position: 'absolute', right: 0, bottom: 0 }}><TrendCard /></View>
            </>}
          </Animated.View>
        </Animated.View>}
      </View>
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
  card: { padding: 10, gap: 6, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairlight, backgroundColor: 'rgba(45,45,45,0.96)' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  frame: { height: 60, borderRadius: 8, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  partDot: { position: 'absolute', width: 7, height: 7, marginLeft: -3.5, marginTop: -3.5, borderRadius: 4, backgroundColor: colors.accent },
  pill: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.chip, backgroundColor: colors.raised },
  setDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent },
});
