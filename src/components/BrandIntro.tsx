/**
 * Brand intro that takes over from the native splash. Its first frame is pixel-identical to the splash
 * (Gray 900, wordmark outlines on the same 220dp canvas in the screen centre, everything else at opacity 0 /
 * identity transform), so hiding the splash on its first layout shows no cut.
 *
 * full (first run, ~1.6s, "landing + light sweep"): the room darkens (concrete texture + vignette), the wordmark
 *   lifts a little and lands with weight (contact shadow, one heavy haptic, a ≤120ms 2.5dp shake), a narrow Yellow 500
 *   band sweeps across the glyphs (clipped to the letter shapes), then the tagline appears.
 * short (returning, ~220ms): texture/vignette fade + a 3dp micro settle. No haptic, shake or sweep.
 * reduced motion: fades only, no haptic.
 * Every number lives in lib/intro-timeline.ts (also the spec for the demo-video reproduction).
 *
 * The parent keeps it on top of the real content and sets `leaving` once that content is ready; it then fades
 * out and calls `onHidden`. A spinner appears only if content is still not ready well after the intro ended.
 */
import React from 'react';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, yellow } from '../theme/tokens';
import { type } from '../theme/typography';
import { BRAND_CANVAS, WORDMARK_FIT, WORDMARK_RE } from './brand-paths';
import { FloorShadow, SPLASH_IMAGE_WIDTH, TextureBackground, WordmarkLayer } from './brand';
import { FadeIn, useReducedMotion } from './motion';
import { haptic } from './haptics';
import { Text } from './ui';
import { FULL, LEAVE, REDUCED, SHORT, introLength, slowSpinnerAfter, type Bezier } from '../lib/intro-timeline';

export const INTRO_TAGLINE = '목표 체형까지, 나에게 맞는 루틴으로';
export { introLength };

const bez = (c: Bezier) => Easing.bezier(c[0], c[1], c[2], c[3]);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

export default function BrandIntro({ mode, leaving, onLayout, onFinished, onHidden }: { mode: 'full' | 'short'; leaving: boolean; onLayout?: (e: LayoutChangeEvent) => void; onFinished: () => void; onHidden: () => void }) {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  // Every value starts at the splash-identical state.
  const dark = useSharedValue(0); const y = useSharedValue(0); const s = useSharedValue(1);
  const shadow = useSharedValue(0); const shadowX = useSharedValue(0.7); const shake = useSharedValue(0);
  const sweepX = useSharedValue<number>(FULL.sweep.fromX); const tagline = useSharedValue(0);
  const veil = useSharedValue(1); const lift = useSharedValue(0);
  const [slow, setSlow] = React.useState(false);
  React.useEffect(() => { const timer = setTimeout(() => setSlow(true), slowSpinnerAfter(mode, reduced)); return () => clearTimeout(timer); }, [mode, reduced]);

  React.useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (reduced) {
      const r = mode === 'full' ? REDUCED.full : REDUCED.short;
      dark.value = withTiming(1, { duration: r.dark.duration, easing: bez(REDUCED.curve) });
      if (mode === 'full') tagline.value = withDelay(REDUCED.full.tagline.start, withTiming(1, { duration: REDUCED.full.tagline.duration, easing: bez(REDUCED.curve) }));
    } else if (mode === 'short') {
      dark.value = withTiming(1, { duration: SHORT.dark.duration, easing: bez(SHORT.dark.curve) });
      y.value = withSequence(
        withTiming(SHORT.settle.up.translateY, { duration: SHORT.settle.up.duration, easing: bez(SHORT.settle.up.curve) }),
        withTiming(SHORT.settle.down.translateY, { duration: SHORT.settle.down.duration, easing: bez(SHORT.settle.down.curve) }));
    } else {
      const F = FULL;
      dark.value = withTiming(1, { duration: F.dark.duration, easing: bez(F.dark.curve) });
      y.value = withSequence(
        withTiming(F.lift.translateY, { duration: F.lift.duration, easing: bez(F.lift.curve) }),
        withTiming(F.fall.translateY, { duration: F.fall.duration, easing: bez(F.fall.curve) }),
        withTiming(F.settle.translateY, { duration: F.settle.duration, easing: bez(F.settle.curve) }));
      s.value = withSequence(
        withTiming(F.lift.scale, { duration: F.lift.duration, easing: bez(F.lift.curve) }),
        withTiming(F.fall.scale, { duration: F.fall.duration, easing: bez(F.fall.curve) }),
        withTiming(F.settle.scale, { duration: F.settle.duration, easing: bez(F.settle.curve) }));
      shadow.value = withDelay(F.shadow.buildStart, withSequence(
        withTiming(F.shadow.buildOpacity, { duration: F.shadow.buildDuration, easing: bez(F.fall.curve) }),
        withTiming(F.shadow.spikeOpacity, { duration: F.shadow.spikeDuration, easing: bez(F.settle.curve) }),
        withTiming(F.shadow.restOpacity, { duration: F.shadow.fadeDuration, easing: bez(F.settle.curve) })));
      shadowX.value = withDelay(F.shadow.buildStart, withSequence(
        withTiming(1, { duration: F.shadow.buildDuration, easing: bez(F.fall.curve) }),
        withTiming(F.shadow.spikeScaleX, { duration: F.shadow.spikeDuration, easing: bez(F.settle.curve) }),
        withTiming(1, { duration: F.shadow.fadeDuration, easing: bez(F.settle.curve) })));
      shake.value = withDelay(F.shake.start, withSequence(...F.shake.steps.map(step => withTiming(step.y, { duration: step.duration, easing: Easing.linear }))));
      sweepX.value = withDelay(F.sweep.start, withTiming(F.sweep.toX, { duration: F.sweep.duration, easing: bez(F.sweep.curve) }));
      tagline.value = withDelay(F.tagline.start, withTiming(1, { duration: F.tagline.duration, easing: bez(F.tagline.curve) }));
      timers.push(setTimeout(() => haptic.land(), F.contact));
    }
    timers.push(setTimeout(onFinished, introLength(mode, reduced)));
    return () => timers.forEach(clearTimeout);
    // Runs once per mount: the intro never restarts (the parent remounts it to replay).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (!leaving) return;
    const out = mode === 'short' ? LEAVE.short : LEAVE.full;
    veil.value = withTiming(0, { duration: out, easing: bez(LEAVE.curve) });
    if (!reduced && mode === 'full') lift.value = withTiming(1, { duration: out, easing: bez(LEAVE.curve) });
    const timer = setTimeout(onHidden, out + 20);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }));
  const darkStyle = useAnimatedStyle(() => ({ opacity: dark.value }));
  const stageStyle = useAnimatedStyle(() => ({ transform: [{ translateY: shake.value }] }));
  const markStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { scale: s.value * (1 + (LEAVE.scale - 1) * lift.value) }] }));
  const shadowStyle = useAnimatedStyle(() => ({ opacity: shadow.value, transform: [{ scaleX: shadowX.value }] }));
  const taglineStyle = useAnimatedStyle(() => ({ opacity: tagline.value, transform: [{ translateY: reduced ? 0 : (1 - tagline.value) * FULL.tagline.translateY }] }));
  const sweepProps = useAnimatedProps(() => ({ x: sweepX.value }));
  const bloomProps = useAnimatedProps(() => {
    const W = FULL.sweep;
    const p = Math.min(1, Math.max(0, (sweepX.value - W.fromX) / (W.toX - W.fromX)));
    return { x: sweepX.value + W.width / 2 - W.bloomWidth / 2, opacity: Math.sin(Math.PI * p) };
  });
  const sweeping = mode === 'full' && !reduced;

  return <Animated.View onLayout={onLayout} pointerEvents={leaving ? 'none' : 'auto'} accessible accessibilityLabel={`RE:FIT. ${INTRO_TAGLINE}`} style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, zIndex: 20 }, veilStyle]}>
    {/* Darkness: concrete texture + vignette, both invisible on the first (splash-identical) frame. */}
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, darkStyle]}>
      <TextureBackground intensity={FULL.dark.textureOpacity} />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs><RadialGradient id="introVignette" cx="50%" cy="48%" rx="75%" ry="60%"><Stop offset="0.45" stopColor="#000000" stopOpacity={0} /><Stop offset="1" stopColor="#000000" stopOpacity={0.6} /></RadialGradient></Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#introVignette)" />
      </Svg>
    </Animated.View>
    <Animated.View style={[StyleSheet.absoluteFill, styles.center, stageStyle]}>
      {/* Contact shadow just under the glyphs (ink bottom ≈ canvas 585/1024 → +16dp below centre). */}
      <Animated.View pointerEvents="none" style={[styles.layer, { marginTop: 46 }, shadowStyle]}><FloorShadow width={170} /></Animated.View>
      <Animated.View style={markStyle}>
        <View style={{ width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH }}>
          <View style={StyleSheet.absoluteFill}><WordmarkLayer part="re" /></View>
          <View style={StyleSheet.absoluteFill}><WordmarkLayer part="fit" /></View>
          {/* Light sweep: a band clipped to the letter shapes plus a faint unclipped bloom travelling with it. */}
          {sweeping && <Svg width={SPLASH_IMAGE_WIDTH} height={SPLASH_IMAGE_WIDTH} viewBox={`0 0 ${BRAND_CANVAS} ${BRAND_CANVAS}`} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <ClipPath id="introGlyphs">{[...WORDMARK_RE, ...WORDMARK_FIT].map(d => <Path key={d.slice(0, 24)} d={d} />)}</ClipPath>
              <LinearGradient id="introBand" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={yellow[500]} stopOpacity={0} />
                <Stop offset="0.25" stopColor={yellow[500]} stopOpacity={FULL.sweep.edgeOpacity} />
                <Stop offset="0.5" stopColor={yellow[100]} stopOpacity={FULL.sweep.coreOpacity} />
                <Stop offset="0.75" stopColor={yellow[500]} stopOpacity={FULL.sweep.edgeOpacity} />
                <Stop offset="1" stopColor={yellow[500]} stopOpacity={0} />
              </LinearGradient>
              <RadialGradient id="introBloom" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={yellow[200]} stopOpacity={FULL.sweep.bloomOpacity} />
                <Stop offset="0.55" stopColor={yellow[200]} stopOpacity={FULL.sweep.bloomOpacity * 0.45} />
                <Stop offset="1" stopColor={yellow[200]} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <AnimatedRect animatedProps={bloomProps} y={512 - FULL.sweep.bloomHeight / 2} width={FULL.sweep.bloomWidth} height={FULL.sweep.bloomHeight} fill="url(#introBloom)" />
            <G clipPath="url(#introGlyphs)">
              <AnimatedRect animatedProps={sweepProps} y={420} width={FULL.sweep.width} height={190} fill="url(#introBand)" />
            </G>
          </Svg>}
        </View>
      </Animated.View>
    </Animated.View>
    {mode === 'full' && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      {/* Below the wordmark without moving it. */}
      <Animated.View style={[{ marginTop: 92 }, taglineStyle]}><Text style={[type('body2', 'medium'), { color: colors.muted }]}>{INTRO_TAGLINE}</Text></Animated.View>
    </View>}
    {slow && !leaving && <FadeIn style={styles.waiting}><ActivityIndicator color={colors.accent} /></FadeIn>}
  </Animated.View>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute' },
  waiting: { position: 'absolute', left: 0, right: 0, bottom: '18%', alignItems: 'center' },
});
