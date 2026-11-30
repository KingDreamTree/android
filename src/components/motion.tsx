/* oxlint-disable react/only-export-components -- motion hooks and primitives live together. */
/**
 * Shared motion primitives (Reanimated 4). Rules — design-system/README.md §모션:
 * - transform/opacity only; values animate on the UI thread, React state never changes per frame
 * - infinite loops run only while the screen is focused, the app is active and reduced motion is off
 * - reduced motion: no translation, scale or loops; content still appears with a short fade
 */
import React from 'react';
import { AccessibilityInfo, AppState, Pressable, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import Animated, {
  cancelAnimation, FadeIn as ReFadeIn, FadeInDown, FadeOut, ReduceMotion, useAnimatedProps, useAnimatedStyle,
  useReducedMotion as useSystemReducedMotion, useSharedValue, withDelay, withRepeat, withSpring, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { duration, easing, motionScale, spring, stagger } from '../theme/motion';
import { colors } from '../theme/tokens';
import { fontFor, numeric } from '../theme/typography';
import { haptic, type HapticKind } from './haptics';

// ─── Reduced motion & activity ───────────────────────────────────────────────

let lastReduced: boolean | null = null;
/**
 * System "reduce motion" (Android: Settings › Accessibility › Remove animations). Starts from Reanimated's
 * synchronous startup value so the first frame is already right, then follows live changes.
 */
export function useReducedMotion(): boolean {
  const startup = useSystemReducedMotion();
  const [reduced, setReduced] = React.useState(lastReduced ?? startup);
  React.useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { lastReduced = value; if (alive) setReduced(value); }, () => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { lastReduced = value; setReduced(value); });
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduced;
}

/** True while a looping/ambient animation may run: caller enabled it, motion allowed, app active, screen focused. */
export function useMotionActive(enabled = true): boolean {
  const reduced = useReducedMotion();
  const navigation = React.useContext(NavigationContext);
  const [appActive, setAppActive] = React.useState(AppState.currentState !== 'background');
  const [focused, setFocused] = React.useState(() => navigation?.isFocused() ?? true);
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', state => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);
  React.useEffect(() => {
    if (!navigation) return;
    setFocused(navigation.isFocused());
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => { offFocus(); offBlur(); };
  }, [navigation]);
  return enabled && !reduced && appActive && focused;
}

// ─── Enter / exit ────────────────────────────────────────────────────────────

/** Layout-animation builder for content entering: rise + fade, or a short fade under reduced motion. */
export function enterAnimation(reduced: boolean, delay = 0, distance: number = motionScale.enterOffset) {
  if (reduced) return ReFadeIn.duration(duration.reduced).reduceMotion(ReduceMotion.Never);
  return FadeInDown.duration(duration.base).delay(delay).easing(easing.decelerate)
    .withInitialValues({ opacity: 0, transform: [{ translateY: distance }] }).reduceMotion(ReduceMotion.Never);
}
export function exitAnimation(reduced: boolean) {
  return FadeOut.duration(reduced ? duration.reduced : duration.fast).easing(easing.accelerate).reduceMotion(ReduceMotion.Never);
}

/** Fades content in on mount (rising `distance` dp). `index` staggers siblings by `stagger.step` ms. */
export function FadeIn({ children, index = 0, delay = 0, distance, style, exit = false }: React.PropsWithChildren<{ index?: number; delay?: number; distance?: number; style?: StyleProp<ViewStyle>; /** fade out when removed */ exit?: boolean }>) {
  const reduced = useReducedMotion();
  const wait = delay + Math.min(index, stagger.max) * stagger.step;
  return <Animated.View entering={enterAnimation(reduced, wait, distance)} exiting={exit ? exitAnimation(reduced) : undefined} style={style}>{children}</Animated.View>;
}

/** Wraps each child in a staggered FadeIn. Children beyond `stagger.max` enter together with the last step. */
export function Stagger({ children, delay = 0, style, itemStyle, gap }: React.PropsWithChildren<{ delay?: number; style?: StyleProp<ViewStyle>; itemStyle?: StyleProp<ViewStyle>; gap?: number }>) {
  const items = React.Children.toArray(children).filter(Boolean);
  return <View style={[gap != null && { gap }, style]}>{items.map((child, index) => <FadeIn key={(React.isValidElement(child) && child.key) || index} index={index} delay={delay} style={itemStyle}>{child}</FadeIn>)}</View>;
}

// ─── Press ───────────────────────────────────────────────────────────────────

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** pressed scale (default 0.97; use motionScale.pressedLarge for big cards) */
  scaleTo?: number;
  /** haptic fired on press; false for none */
  haptic?: HapticKind | false;
};
/** Pressable that shrinks slightly under the finger (spring, UI thread) and optionally fires a haptic on press. */
export function PressableScale({ scaleTo = motionScale.pressed, haptic: kind = false, style, onPressIn, onPressOut, onPress, disabled, children, ...rest }: PressableScaleProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <AnimatedPressable
    {...rest}
    disabled={disabled}
    onPressIn={e => { if (!reduced) scale.value = withSpring(scaleTo, spring.press); onPressIn?.(e); }}
    onPressOut={e => { scale.value = withSpring(1, spring.press); onPressOut?.(e); }}
    onPress={e => { if (kind) haptic[kind](); onPress?.(e); }}
    style={[style, animated]}
  >{children}</AnimatedPressable>;
}

// ─── Numbers ─────────────────────────────────────────────────────────────────

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
function Digit({ digit, style, lineHeight, delay }: { digit: number; style: StyleProp<TextStyle>; lineHeight: number; delay: number }) {
  const position = useSharedValue(0);
  React.useEffect(() => {
    position.value = withDelay(delay, withTiming(digit, { duration: duration.count, easing: easing.decelerate }));
  }, [digit, delay, position]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: -position.value * lineHeight }] }));
  return <View style={{ height: lineHeight, overflow: 'hidden' }}>
    <Animated.View style={roll}>{DIGITS.map(n => <Text key={n} allowFontScaling={false} style={[style, { lineHeight, height: lineHeight, includeFontPadding: false }]}>{n}</Text>)}</Animated.View>
  </View>;
}

/** System font scale applied to big numbers: follows the setting, capped at 1.6× so a score still fits its ring. */
export function fontScaleFactor(fontScale: number | undefined): number {
  return Math.min(1.6, Math.max(1, Number.isFinite(fontScale) ? fontScale! : 1));
}
const group = (text: string) => text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** "87" → "87", 1234.5 (1 decimal) → "1,234.5". */
export function formatNumber(value: number, decimals = 0) {
  const [int, frac] = Math.abs(value).toFixed(decimals).split('.');
  return `${value < 0 ? '-' : ''}${group(int)}${frac ? `.${frac}` : ''}`;
}

/**
 * Number that rolls into place like an odometer (each digit column translates — no per-frame re-render).
 * Reduced motion renders the final value directly. Screen readers get one label with the final value.
 * `style` must resolve to a fixed fontSize; lineHeight defaults to 1.2× fontSize.
 */
export function AnimatedNumber({ value, decimals = 0, prefix = '', suffix = '', style, suffixStyle, delay = 0, accessibilityLabel }: { value: number; decimals?: number; prefix?: string; suffix?: string; style?: StyleProp<TextStyle>; suffixStyle?: StyleProp<TextStyle>; delay?: number; accessibilityLabel?: string }) {
  const reduced = useReducedMotion();
  const label = formatNumber(value, decimals);
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  // The user's font size setting applies to the number too (Codex R6). Every Text here opts out of automatic
  // scaling and gets the same explicit scale instead, so the rolling digits, the clipping row height, the suffix
  // and the reduced-motion plain text all end up the same size.
  const scale = fontScaleFactor(useWindowDimensions().fontScale);
  const fontSize = Math.round((flat.fontSize ?? 16) * scale);
  const lineHeight = Math.round((flat.lineHeight ?? (flat.fontSize ?? 16) * 1.2) * scale);
  const suffixFlat = (StyleSheet.flatten(suffixStyle) ?? {}) as TextStyle;
  const suffixScaled = [suffixStyle, suffixFlat.fontSize ? { fontSize: Math.round(suffixFlat.fontSize * scale) } : null];
  // Pretendard family from fontWeight when the style does not name one (motion.tsx cannot import ui.tsx's Text).
  const textStyle = [numeric, style, flat.fontFamily ? null : fontFor(flat.fontWeight), { fontSize, lineHeight }];
  const a11y = accessibilityLabel ?? `${prefix}${label}${suffix}`;
  // Remount digit columns (and roll again from 0) only when the number of characters changes.
  const chars = label.split('');
  if (reduced) return <Text allowFontScaling={false} accessibilityLabel={a11y} style={textStyle}>{prefix}{label}{suffix ? <Text allowFontScaling={false} style={suffixScaled}>{suffix}</Text> : null}</Text>;
  return <View accessible accessibilityRole="text" accessibilityLabel={a11y} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
    {prefix ? <Text allowFontScaling={false} style={textStyle}>{prefix}</Text> : null}
    {chars.map((char, i) => /\d/.test(char)
      ? <Digit key={`${chars.length}-${i}`} digit={Number(char)} style={textStyle} lineHeight={lineHeight} delay={delay + i * 40} />
      : <Text allowFontScaling={false} key={`${chars.length}-${i}`} style={textStyle}>{char}</Text>)}
    {suffix ? <Text allowFontScaling={false} style={[textStyle, suffixScaled]}>{suffix}</Text> : null}
  </View>;
}

// ─── Score ring ──────────────────────────────────────────────────────────────

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/**
 * Circular score (0–100) whose arc draws from 12 o'clock. Circumference is computed from the radius (2πr),
 * so any size/stroke works. `score` null/NaN draws the track only. Children render in the center.
 */
export function ScoreRing({ score, size = 112, stroke = 8, color = colors.accent, trackColor = colors.raised, delay = 0, accessibilityLabel, children }: React.PropsWithChildren<{ score: number | null | undefined; size?: number; stroke?: number; color?: string; trackColor?: string; delay?: number; accessibilityLabel?: string }>) {
  const reduced = useReducedMotion();
  const valid = typeof score === 'number' && Number.isFinite(score);
  const target = valid ? Math.min(100, Math.max(0, score)) / 100 : 0;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useSharedValue(reduced ? target : 0);
  React.useEffect(() => {
    progress.value = reduced ? target : withDelay(delay, withTiming(target, { duration: duration.ring, easing: easing.decelerate }));
  }, [target, reduced, delay, progress]);
  const arc = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
    // A round cap would show a dot at 0.
    strokeOpacity: progress.value < 0.004 ? 0 : 1,
  }));
  const center = size / 2;
  return <View accessible={accessibilityLabel ? true : undefined} accessibilityLabel={accessibilityLabel} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Circle cx={center} cy={center} r={radius} stroke={trackColor} strokeWidth={stroke} fill="none" />
      {valid && <AnimatedCircle cx={center} cy={center} r={radius} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} animatedProps={arc} rotation={-90} origin={`${center}, ${center}`} />}
    </Svg>
    {children}
  </View>;
}

// ─── Progress bar ────────────────────────────────────────────────────────────

/**
 * Horizontal fill that eases between values (translateX inside a clipped track — no layout per frame).
 * `value` is 0–100. Used by ui.tsx `Progress`.
 */
export function ProgressFill({ value, height = 4, color = colors.accent, trackColor = colors.raised, radius = height / 2, style }: { value: number; height?: number; color?: string; trackColor?: string; radius?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const percent = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  const width = useSharedValue(0);
  const progress = useSharedValue(reduced ? percent : 0);
  React.useEffect(() => {
    progress.value = reduced ? percent : withTiming(percent, { duration: duration.progress, easing: easing.standard });
  }, [percent, reduced, progress]);
  const fill = useAnimatedStyle(() => ({
    opacity: width.value > 0 ? 1 : 0,
    transform: [{ translateX: -width.value * (1 - progress.value / 100) }],
  }));
  const onLayout = (e: LayoutChangeEvent) => { width.value = e.nativeEvent.layout.width; };
  return <View onLayout={onLayout} style={[{ height, borderRadius: radius, backgroundColor: trackColor, overflow: 'hidden' }, style]}>
    <Animated.View style={[{ height: '100%', width: '100%', borderRadius: radius, backgroundColor: color }, fill]} />
  </View>;
}

// ─── Loops ───────────────────────────────────────────────────────────────────

/**
 * Loops are finite by default: `cycles` full breaths after the element appears (or comes back into focus),
 * then they rest. An endless loop keeps the UI thread busy, drains battery and never lets the UI go idle
 * (uiautomator dumps hang). Pass `cycles={Infinity}` only for something that must signal "live" for its whole life.
 */
export const LOOP_CYCLES = 3;
const repeats = (cycles: number) => (Number.isFinite(cycles) ? Math.max(1, Math.round(cycles)) * 2 : -1);

/**
 * Gentle breathing loop for "live" indicators (in-progress dot, today's card badge, recording state).
 * `mode="scale"` grows to `peak`; `mode="opacity"` fades between 1 and 0.45. Stops when inactive (see useMotionActive).
 */
export function Pulse({ children, active = true, mode = 'scale', peak = motionScale.pulsePeak, cycles = LOOP_CYCLES, style }: React.PropsWithChildren<{ active?: boolean; mode?: 'scale' | 'opacity'; peak?: number; cycles?: number; style?: StyleProp<ViewStyle> }>) {
  const running = useMotionActive(active);
  const t = useSharedValue(0);
  React.useEffect(() => {
    if (running) t.value = withRepeat(withTiming(1, { duration: duration.pulse, easing: easing.inOut }), repeats(cycles), true);
    else { cancelAnimation(t); t.value = withTiming(0, { duration: duration.fast }); }
    return () => cancelAnimation(t);
  }, [running, cycles, t]);
  const animated = useAnimatedStyle(() => mode === 'scale'
    ? { transform: [{ scale: 1 + (peak - 1) * t.value }] }
    : { opacity: 1 - 0.55 * t.value });
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Soft vertical float for an illustration or "scroll down" cue. Finite (see LOOP_CYCLES); stops when inactive. */
export function Bounce({ children, active = true, height = motionScale.bounceHeight, period = duration.pulse * 2, cycles = LOOP_CYCLES, style }: React.PropsWithChildren<{ active?: boolean; height?: number; period?: number; cycles?: number; style?: StyleProp<ViewStyle> }>) {
  const running = useMotionActive(active);
  const t = useSharedValue(0);
  React.useEffect(() => {
    if (running) t.value = withRepeat(withTiming(1, { duration: period / 2, easing: easing.inOut }), repeats(cycles), true);
    else { cancelAnimation(t); t.value = withTiming(0, { duration: duration.fast }); }
    return () => cancelAnimation(t);
  }, [running, period, cycles, t]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: -height * t.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

// ─── Small helpers ───────────────────────────────────────────────────────────

/** Rotates its child (e.g. a chevron) between 0° and `degrees` as `open` changes. */
export function Rotate({ open, degrees = 180, children }: React.PropsWithChildren<{ open: boolean; degrees?: number }>) {
  const reduced = useReducedMotion();
  const angle = useSharedValue(open ? degrees : 0);
  React.useEffect(() => {
    angle.value = reduced ? (open ? degrees : 0) : withTiming(open ? degrees : 0, { duration: duration.fast, easing: easing.standard });
  }, [open, degrees, reduced, angle]);
  const animated = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
  return <Animated.View style={animated}>{children}</Animated.View>;
}
