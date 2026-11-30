/**
 * Floor crack for the brand-intro landing: a photoreal impact-crack image revealed by a soft elliptical mask
 * that grows from the impact point, so the cracks seem to run outward. Geometry, mask and timing:
 * lib/intro-timeline.ts (CRACK_IMAGE, FULL.crack). Neutral greys only (no decorative Yellow).
 *
 * Variants (transparent WebP, assets/textures/): a = restrained, 4 main cracks · b = medium, more branches ·
 * c = strong, crushed centre (default, chosen from the device recording). Change the letter in CRACK_SOURCE to switch; only the required file is
 * bundled. Masters (2048×768 PNG) stay out of the bundle.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, G, Image as SvgImage, Mask, RadialGradient, Stop } from 'react-native-svg';
import { gray } from '../theme/tokens';
import { CRACK_IMAGE } from '../lib/intro-timeline';
import { MIN_SVG_RADIUS, safeRadius } from '../lib/svg-safe';

export const CRACK_SOURCE = require('../../assets/textures/crack-impact-c.webp');

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const W = CRACK_IMAGE.width;
const H = Math.round(W * CRACK_IMAGE.aspect * 10) / 10;
const IX = W * CRACK_IMAGE.impact.x;
const IY = H * CRACK_IMAGE.impact.y;
/** Size of the image box and where its impact point is inside it (for placing it on the contact point). */
export const CRACK_BOX = { width: W, height: H, impactX: IX, impactY: IY };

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

/** `reveal` 0 → 1 grows the mask; `dust` 0 → 1 is the chips' hop. The parent handles the layer opacity. */
export function IntroCrack({ reveal, dust }: { reveal: SharedValue<number>; dust: SharedValue<number> }) {
  // Never 0: a gradient-filled ellipse with rx/ry 0 crashes Android ("ending radius must be > 0").
  const maskProps = useAnimatedProps(() => ({ rx: safeRadius(CRACK_IMAGE.mask.rx * reveal.value), ry: safeRadius(CRACK_IMAGE.mask.ry * reveal.value) }));
  const solid = 1 - CRACK_IMAGE.mask.feather;
  return <View pointerEvents="none" style={{ width: W, height: H }}>
    <Svg width={W} height={H}>
      <Defs>
        {/* Soft-edged reveal: opaque up to (1 - feather) of the radius, then fading to nothing. */}
        <RadialGradient id="crackReveal" cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
          <Stop offset={solid} stopColor="#FFFFFF" stopOpacity={1} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="crackShade" cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor="#000000" stopOpacity={CRACK_IMAGE.shade.opacity} />
          <Stop offset="1" stopColor="#000000" stopOpacity={0} />
        </RadialGradient>
        <Mask id="crackMask" x={0} y={0} width={W} height={H} maskUnits="userSpaceOnUse">
          <AnimatedEllipse animatedProps={maskProps} cx={IX} cy={IY} rx={MIN_SVG_RADIUS} ry={MIN_SVG_RADIUS} fill="url(#crackReveal)" />
        </Mask>
      </Defs>
      <G mask="url(#crackMask)">
        <Ellipse cx={IX} cy={IY + 6} rx={CRACK_IMAGE.shade.rx} ry={CRACK_IMAGE.shade.ry} fill="url(#crackShade)" />
        <SvgImage href={CRACK_SOURCE} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid meet" />
      </G>
    </Svg>
    <View style={{ position: 'absolute', left: IX, top: IY }}>
      {CRACK_IMAGE.dust.map((_, i) => <Chip key={i} index={i} dust={dust} />)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  chip: { position: 'absolute', left: 0, top: 0, backgroundColor: gray[500] },
});
