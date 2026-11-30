/**
 * Floor crack for the brand-intro landing: a photoreal impact-crack image that bursts out of the impact point.
 * Reveal = a plain RN image (not SVG) scaling 0.35 → 1 around the impact point (transformOrigin) while its
 * opacity snaps in over the first few frames. An SVG mask was used before (9d) but Android drew only its final
 * state, so the crack popped in late at full size; view transforms are applied every frame on the UI thread.
 * The image is mounted (at opacity 0) with the intro, so it is decoded before the landing.
 * Geometry and timing: lib/intro-timeline.ts (CRACK_IMAGE, FULL.crack). Neutral greys only.
 *
 * Variants (transparent WebP, assets/textures/): a = restrained, 4 main cracks · b = medium, more branches ·
 * c = strong, crushed centre (default, chosen from the device recording). Change the letter in CRACK_SOURCE to
 * switch; only the required file is bundled. Masters (2048×768 PNG) stay out of the bundle.
 */
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { gray } from '../theme/tokens';
import { CRACK_IMAGE, FULL } from '../lib/intro-timeline';

export const CRACK_SOURCE = require('../../assets/textures/crack-impact-c.webp');

const W = CRACK_IMAGE.width;
const H = Math.round(W * CRACK_IMAGE.aspect * 10) / 10;
const IX = W * CRACK_IMAGE.impact.x;
const IY = H * CRACK_IMAGE.impact.y;
/** Size of the image box and where its impact point is inside it (for placing it on the contact point). */
export const CRACK_BOX = { width: W, height: H, impactX: IX, impactY: IY };
const ORIGIN = `${CRACK_IMAGE.impact.x * 100}% ${CRACK_IMAGE.impact.y * 100}%`;
const R = FULL.crack.reveal;

function Chip({ index, dust }: { index: number; dust: SharedValue<number> }) {
  const c = CRACK_IMAGE.dust[index];
  const style = useAnimatedStyle(() => {
    const t = dust.value;
    return {
      opacity: t <= 0 ? 0 : t < 0.6 ? 0.7 : 0.7 * (1 - (t - 0.6) / 0.4),
      transform: [{ translateX: c.x + c.dx * t }, { translateY: -c.h * 4 * t * (1 - t) + 2 * t }],
    };
  });
  return <Animated.View style={[styles.chip, { width: c.size, height: c.size, borderRadius: c.size / 2 }, style]} />;
}

/** `reveal` 0 → 1 bursts the crack out; `dust` 0 → 1 is the chips' hop. The parent handles the layer opacity. */
export function IntroCrack({ reveal, dust }: { reveal: SharedValue<number>; dust: SharedValue<number> }) {
  const burst = useAnimatedStyle(() => ({
    opacity: Math.min(1, reveal.value / R.opaqueAt),
    transform: [{ scale: R.fromScale + (1 - R.fromScale) * reveal.value }],
  }));
  return <View pointerEvents="none" style={{ width: W, height: H }}>
    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ORIGIN }, burst]}>
      {/* The floor right around the crack darkens slightly (spreads with it). Constant radii (never 0). */}
      <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="crackShade" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#000000" stopOpacity={CRACK_IMAGE.shade.opacity} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={IX} cy={IY + 6} rx={CRACK_IMAGE.shade.rx} ry={CRACK_IMAGE.shade.ry} fill="url(#crackShade)" />
      </Svg>
      <Image source={CRACK_SOURCE} fadeDuration={0} resizeMode="stretch" accessible={false} style={{ width: W, height: H }} />
    </Animated.View>
    <View style={{ position: 'absolute', left: IX, top: IY }}>
      {CRACK_IMAGE.dust.map((_, i) => <Chip key={i} index={i} dust={dust} />)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  chip: { position: 'absolute', left: 0, top: 0, backgroundColor: gray[500] },
});
