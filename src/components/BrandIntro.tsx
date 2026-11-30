/**
 * Brand intro that takes over from the native splash. Its first frame is pixel-identical to the splash
 * (Gray 900, wordmark outlines on the same 220dp canvas in the screen centre), so hiding the splash on its
 * first layout shows no cut.
 *
 * full (first run, ~760ms): "RE:" and "FIT" ease apart and snap back together, a yellow radial glow blooms
 *   behind them, the tagline rises in.
 * short (returning, ~160ms): only the glow breathes in; nobody is made to wait.
 * reduced motion: no movement or scaling — glow and tagline fade only.
 *
 * The parent keeps it on top of the real content and sets `leaving` once that content is ready; it then fades
 * out and calls `onHidden`. While waiting for a slow network, a small indicator appears after 1.2s.
 */
import React from 'react';
import { ActivityIndicator, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { colors } from '../theme/tokens';
import { type } from '../theme/typography';
import { duration, easing } from '../theme/motion';
import { RadialGlow, SPLASH_IMAGE_WIDTH, WordmarkLayer } from './brand';
import { FadeIn, useReducedMotion } from './motion';
import { Text } from './ui';

export const INTRO_TAGLINE = '목표 체형까지, 나에게 맞는 루틴으로';
const SPREAD = 26; // dp each half moves out before snapping back
const GLOW = 340;

/** Total length of each variant (ms) — the parent waits at least this long before `leaving`. */
export const introLength = (mode: 'full' | 'short', reduced: boolean) => mode === 'short' ? (reduced ? 120 : 160) : (reduced ? 420 : 760);

export default function BrandIntro({ mode, leaving, onLayout, onFinished, onHidden }: { mode: 'full' | 'short'; leaving: boolean; onLayout?: (e: LayoutChangeEvent) => void; onFinished: () => void; onHidden: () => void }) {
  const reduced = useReducedMotion();
  const re = useSharedValue(0); const fit = useSharedValue(0);
  const glow = useSharedValue(0); const tagline = useSharedValue(0);
  const veil = useSharedValue(1); const lift = useSharedValue(0);
  // The spinner animates forever while mounted, so it only mounts once the wait is actually long.
  const [slow, setSlow] = React.useState(false);
  React.useEffect(() => { const timer = setTimeout(() => setSlow(true), 1200); return () => clearTimeout(timer); }, []);

  React.useEffect(() => {
    const total = introLength(mode, reduced);
    if (mode === 'short') {
      glow.value = withTiming(0.7, { duration: total, easing: easing.decelerate });
    } else if (reduced) {
      glow.value = withTiming(1, { duration: 300, easing: easing.standard });
      tagline.value = withDelay(120, withTiming(1, { duration: 300, easing: easing.standard }));
    } else {
      // apart (160ms) → together (360ms, brand curve); glow blooms from 300ms; tagline from 420ms.
      re.value = withSequence(withTiming(-SPREAD, { duration: 160, easing: easing.standard }), withTiming(0, { duration: 360, easing: easing.brand }));
      fit.value = withSequence(withTiming(SPREAD, { duration: 160, easing: easing.standard }), withTiming(0, { duration: 360, easing: easing.brand }));
      glow.value = withDelay(300, withTiming(1, { duration: duration.emphasized, easing: easing.decelerate }));
      tagline.value = withDelay(420, withTiming(1, { duration: 340, easing: easing.decelerate }));
    }
    const timer = setTimeout(onFinished, total);
    return () => clearTimeout(timer);
    // Runs once per mount: the intro never restarts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (!leaving) return;
    const out = mode === 'short' ? 160 : 260;
    veil.value = withTiming(0, { duration: out, easing: easing.accelerate });
    if (!reduced) lift.value = withTiming(1, { duration: out, easing: easing.accelerate });
    const timer = setTimeout(onHidden, out + 20);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }));
  const markStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + lift.value * 0.04 }] }));
  const reStyle = useAnimatedStyle(() => ({ transform: [{ translateX: re.value }] }));
  const fitStyle = useAnimatedStyle(() => ({ transform: [{ translateX: fit.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: reduced ? 1 : 0.6 + 0.4 * glow.value }] }));
  const taglineStyle = useAnimatedStyle(() => ({ opacity: tagline.value, transform: [{ translateY: reduced ? 0 : (1 - tagline.value) * 10 }] }));

  return <Animated.View onLayout={onLayout} pointerEvents={leaving ? 'none' : 'auto'} accessible accessibilityLabel={`RE:FIT. ${INTRO_TAGLINE}`} style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, zIndex: 20 }, veilStyle]}>
    <View style={[StyleSheet.absoluteFill, styles.center]}>
      <Animated.View style={[styles.layer, glowStyle]}><RadialGlow width={GLOW} opacity={0.26} /></Animated.View>
      <Animated.View style={markStyle}>
        <View style={{ width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH }}>
          <Animated.View style={[StyleSheet.absoluteFill, reStyle]}><WordmarkLayer part="re" /></Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, fitStyle]}><WordmarkLayer part="fit" /></Animated.View>
        </View>
      </Animated.View>
    </View>
    {mode === 'full' && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      {/* Below the wordmark (whose ink sits around the canvas centre ±16dp) without moving it. */}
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
