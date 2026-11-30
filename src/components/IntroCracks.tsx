/**
 * Floor cracks for the brand-intro landing. Geometry: lib/intro-cracks.ts (seeded, baked). Style and timing:
 * lib/intro-timeline.ts (CRACK_STYLE, FULL.crack).
 *
 * How it reads as real concrete rather than drawn lines:
 * - irregular zigzag centre-lines (short segments kinking ±15–35°), unequal left/right, acute branches;
 * - filled tapered polygons (≈2dp at the contact point → 0.3dp at the ends) instead of uniform strokes;
 * - depth: a dark gap plus a faint lit lip on the upper edge only (light from above), a small dent shadow at
 *   the contact point and a very slight darkening of the floor around it;
 * - growth: one crack front runs outward fast and decelerates; branches start once it has passed their split
 *   point; the front narrows to a point while it grows (worklet rebuilds the polygons per frame).
 * Colours are neutral (no decorative Yellow). The parent hides it until contact and fades it afterwards.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';
import { gray } from '../theme/tokens';
import { CRACK_STYLE } from '../lib/intro-timeline';
import { CRACK_PATHS } from '../lib/intro-cracks';
import { crackShape, cumulative, type ShapeInput } from '../lib/crack-shape';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const B = CRACK_STYLE.box;

type Prepared = { input: ShapeInput; parentAt: number; length: number };
const PREPARED: Prepared[] = CRACK_PATHS.map(p => {
  const xs = p.points.map(q => q[0]); const ys = p.points.map(q => q[1]);
  const cum = cumulative(xs, ys);
  return { input: { xs, ys, cum, widthStart: p.widthStart, widthEnd: p.widthEnd }, parentAt: p.parentAt ?? 0, length: cum[cum.length - 1] };
});
/** Front distance at which every crack is fully drawn. */
export const CRACK_REACH = Math.max(...PREPARED.map(p => p.parentAt + p.length));

function Crack({ crack, front }: { crack: Prepared; front: SharedValue<number> }) {
  const { input, parentAt } = crack; const tip = CRACK_STYLE.tip;
  const fill = useAnimatedProps(() => ({ d: crackShape(input, front.value - parentAt, tip).fill }));
  const lip = useAnimatedProps(() => ({ d: crackShape(input, front.value - parentAt, tip).lip }));
  return <>
    <AnimatedPath animatedProps={lip} fill="none" stroke={CRACK_STYLE.lip.color} strokeOpacity={CRACK_STYLE.lip.opacity} strokeWidth={CRACK_STYLE.lip.width} strokeLinejoin="round" strokeLinecap="round" />
    <AnimatedPath animatedProps={fill} fill={CRACK_STYLE.fill.color} fillOpacity={CRACK_STYLE.fill.opacity} />
  </>;
}

function Chip({ index, dust }: { index: number; dust: SharedValue<number> }) {
  const c = CRACK_STYLE.dust[index];
  const style = useAnimatedStyle(() => {
    const t = dust.value;
    return {
      opacity: t <= 0 ? 0 : t < 0.6 ? 0.7 : 0.7 * (1 - (t - 0.6) / 0.4),
      transform: [{ translateX: c.x + c.dx * t }, { translateY: -c.h * 4 * t * (1 - t) + 2 * t }],
    };
  });
  return <Animated.View style={[styles.chip, { width: c.size, height: c.size, borderRadius: c.size / 2 }, style]} />;
}

/** Sits centred on the contact point. `front`: crack front distance (dp); `dent` 0–1; `dust` 0–1 progress. */
export function IntroCracks({ front, dent, dust }: { front: SharedValue<number>; dent: SharedValue<number>; dust: SharedValue<number> }) {
  const dentStyle = useAnimatedStyle(() => ({ opacity: dent.value }));
  return <View pointerEvents="none" style={{ width: B.width, height: B.height }}>
    <Animated.View style={[StyleSheet.absoluteFill, dentStyle]}>
      <Svg width={B.width} height={B.height}>
        <Defs>
          <RadialGradient id="crackShade" cx="50%" cy="50%" rx="50%" ry="50%"><Stop offset="0" stopColor="#000000" stopOpacity={CRACK_STYLE.shade.opacity} /><Stop offset="1" stopColor="#000000" stopOpacity={0} /></RadialGradient>
          <RadialGradient id="crackDent" cx="50%" cy="50%" rx="50%" ry="50%"><Stop offset="0" stopColor="#000000" stopOpacity={CRACK_STYLE.dent.opacity} /><Stop offset="1" stopColor="#000000" stopOpacity={0} /></RadialGradient>
        </Defs>
        <Ellipse cx={B.originX} cy={B.height / 2} rx={CRACK_STYLE.shade.width / 2} ry={CRACK_STYLE.shade.height / 2} fill="url(#crackShade)" />
        <Ellipse cx={B.originX} cy={B.originY + 1} rx={CRACK_STYLE.dent.width / 2} ry={CRACK_STYLE.dent.height / 2} fill="url(#crackDent)" />
      </Svg>
    </Animated.View>
    <Svg width={B.width} height={B.height} style={StyleSheet.absoluteFill}>
      <G x={B.originX} y={B.originY}>{PREPARED.map((crack, i) => <Crack key={i} crack={crack} front={front} />)}</G>
    </Svg>
    <View style={{ position: 'absolute', left: B.originX, top: B.originY }}>
      {CRACK_STYLE.dust.map((_, i) => <Chip key={i} index={i} dust={dust} />)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  chip: { position: 'absolute', left: 0, top: 0, backgroundColor: gray[500] },
});
