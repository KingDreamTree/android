/**
 * Brand visuals shared by the intro, onboarding, login and home hero:
 * wordmark layers (native-splash geometry), radial glow, floor shadow, illustration stage, concrete texture,
 * and the Kakao start button (Kakao's own colors are kept as the brand guide requires).
 */
import React from 'react';
import { ActivityIndicator, Image, StyleSheet, View, useWindowDimensions, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, yellow } from '../theme/tokens';
import { type } from '../theme/typography';
import { BRAND_CANVAS, WORDMARK_FIT, WORDMARK_RE } from './brand-paths';
import { safeRadius } from '../lib/svg-safe';
import { Bounce, PressableScale } from './motion';
import { Text } from './ui';

/** Must equal app.config.ts expo-splash-screen `imageWidth`. */
export const SPLASH_IMAGE_WIDTH = 220;

/** One half of the wordmark on the full splash canvas (so both halves overlay exactly like the splash image). */
export function WordmarkLayer({ part, size = SPLASH_IMAGE_WIDTH, fill = part === 're' ? colors.ink : colors.accent }: { part: 're' | 'fit'; size?: number; /** default: brand colours (white RE:, Yellow FIT) */ fill?: string }) {
  const paths = part === 're' ? WORDMARK_RE : WORDMARK_FIT;
  return <Svg width={size} height={size} viewBox={`0 0 ${BRAND_CANVAS} ${BRAND_CANVAS}`} accessible={false}>
    {paths.map(d => <Path key={d.slice(0, 24)} d={d} fill={fill} />)}
  </Svg>;
}

let glowId = 0;
/** Soft radial light. Default: Yellow 500 at 22% fading to nothing (web feedback-*-glow.svg). */
export function RadialGlow({ width, height = width, color = yellow[500], opacity = 0.22, style }: { width: number; height?: number; color?: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  const id = React.useMemo(() => `glow${++glowId}`, []);
  // A 0 size would give the radial gradient a 0 radius, which crashes Android (lib/svg-safe.ts).
  width = safeRadius(width); height = safeRadius(height);
  return <View pointerEvents="none" style={[{ width, height }, style]}>
    <Svg width={width} height={height} accessible={false}>
      <Defs><RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%"><Stop offset="0" stopColor={color} stopOpacity={opacity} /><Stop offset="1" stopColor={color} stopOpacity={0} /></RadialGradient></Defs>
      <Ellipse cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} fill={`url(#${id})`} />
    </Svg>
  </View>;
}

/** Contact shadow under a standing 3D character (web loading1-shadow.svg, darkened for the dark UI). */
export function FloorShadow({ width, style }: { width: number; style?: StyleProp<ViewStyle> }) {
  return <RadialGlow width={width} height={Math.round(width * 0.22)} color="#000000" opacity={0.55} style={style} />;
}

/**
 * A 3D illustration standing on a contact shadow with a yellow glow behind it. `float` adds a gentle bob
 * (stops off-screen / under reduced motion). The image itself is decorative.
 */
export function IllustrationStage({ source, width, height, glow = true, shadow = true, float = false, glowScale = 1.25 }: { source: ImageSourcePropType; width: number; height: number; glow?: boolean; shadow?: boolean; float?: boolean; glowScale?: number }) {
  // Stages are horizontally centred on screen: keep the glow narrower than the window so its gradient reaches 0
  // before the screen edge (a wide stage, e.g. Login, would otherwise cut it at the edge).
  const { width: windowWidth } = useWindowDimensions();
  const glowSize = Math.min(Math.round(Math.max(width, height) * glowScale), windowWidth - 24);
  return <View pointerEvents="none" style={{ width, height: height + 12, alignItems: 'center', justifyContent: 'flex-end' }}>
    {glow && <RadialGlow width={glowSize} style={{ position: 'absolute', top: (height - glowSize) / 2, left: (width - glowSize) / 2 }} />}
    {shadow && <FloorShadow width={Math.round(width * 0.72)} style={{ position: 'absolute', bottom: 0 }} />}
    <Bounce active={float} style={{ width, height, marginBottom: 8 }}>
      <Image source={source} accessible={false} resizeMode="contain" style={{ width: '100%', height: '100%' }} />
    </Bounce>
  </View>;
}

/**
 * 3D character in a circular frame (Figma 시안 5 coach: round background). Bust renders whose source is cut at
 * the bottom or sides are scaled past the circle so those hard edges fall outside the mask and read as a portrait.
 */
export function Portrait({ source, size, overscan = 1, offsetX = 0, background = colors.raised, glow = true }: { source: ImageSourcePropType; size: number; /** image width relative to the circle */ overscan?: number; /** shift (fraction of size) to push a cut side out of view */ offsetX?: number; background?: string; glow?: boolean }) {
  const img = Math.round(size * overscan);
  return <View pointerEvents="none" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    {glow && <RadialGlow width={Math.round(size * 1.5)} opacity={0.24} style={{ position: 'absolute' }} />}
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: background }}>
      <Image source={source} accessible={false} resizeMode="contain" style={{ position: 'absolute', width: img, height: img, bottom: -Math.round(size * 0.06), left: (size - img) / 2 + offsetX * size }} />
    </View>
  </View>;
}

const concrete = require('../../assets/textures/concrete-dark.webp');
/** Full-bleed dark concrete texture (web onboarding background) fading into Gray 900 at top and bottom. */
export function TextureBackground({ intensity = 0.55 }: { intensity?: number }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Image source={concrete} accessible={false} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: intensity }]} />
    <LinearGradient colors={[colors.bg, 'rgba(34,34,34,0)', 'rgba(34,34,34,0)', colors.bg]} locations={[0, 0.22, 0.6, 0.92]} style={StyleSheet.absoluteFill} />
  </View>;
}

const KAKAO = { bg: '#FEE500', symbol: '#000000', label: 'rgba(0, 0, 0, 0.85)' } as const;
const KAKAO_SYMBOL = 'M12 3C5.92 3 1 6.81 1 11.5c0 3.02 2.04 5.67 5.1 7.17l-1.02 3.7c-.09.32.27.57.54.38l4.37-2.9c.65.1 1.32.15 2.01.15 6.08 0 11-3.81 11-8.5S18.08 3 12 3Z';
/** Small Kakao badge (yellow circle + black speech bubble) for "카카오 계정 연결됨". */
export function KakaoMark({ size = 20 }: { size?: number }) {
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: KAKAO.bg, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24"><Path fill={KAKAO.symbol} d={KAKAO_SYMBOL} /></Svg>
  </View>;
}
/** Kakao login button per Kakao design guide (#FEE500, black speech-bubble symbol, 85% black label). */
export function KakaoButton({ onPress, busy = false, label = '카카오로 시작하기', hint }: { onPress: () => void; busy?: boolean; label?: string; hint?: string }) {
  return <PressableScale haptic="tap" accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={onPress}
    style={{ backgroundColor: KAKAO.bg, borderRadius: radius.control, minHeight: 52, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.85 : 1 }}>
    {busy ? <ActivityIndicator color={KAKAO.symbol} /> : <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}><Path fill={KAKAO.symbol} d="M12 3C5.92 3 1 6.81 1 11.5c0 3.02 2.04 5.67 5.1 7.17l-1.02 3.7c-.09.32.27.57.54.38l4.37-2.9c.65.1 1.32.15 2.01.15 6.08 0 11-3.81 11-8.5S18.08 3 12 3Z" /></Svg>}
    <Text style={[type('body1', 'medium'), { color: KAKAO.label }]}>{busy ? '시작하는 중…' : label}</Text>
  </PressableScale>;
}
