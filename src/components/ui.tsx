/* oxlint-disable react/only-export-components -- Native UI primitives share their immutable theme tokens. */
import React from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text as RNText, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle, type TextInputProps, type TextProps, type TextStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { colors, radius } from '../theme/tokens';
import { fonts, fontFor, type as typeStyle } from '../theme/typography';
import { FadeIn, PressableScale, ProgressFill, Rotate } from './motion';
import type { HapticKind } from './haptics';
import { isNearEnd } from '../lib/coach-view';
import { shouldShowError } from '../lib/network-view';
import { isWordChar, joinEdges, keepAll } from '../lib/keep-all';
import { useOffline } from '../state/network';
// ui.tsx stays the single import point for screens: theme tokens are re-exported from here.
export { colors, radius, spacing, elevation, status, surface, text, border, yellow, gray, semantic, touchTarget } from '../theme/tokens';
export { fonts, fontAssets, fontFor, typeScale, type, numeric, metric } from '../theme/typography';
/**
 * App-wide Text: Pretendard by default. A non-Pretendard fontFamily (the brand font) is kept as is.
 * Type tokens set a Pretendard family with fontWeight 'normal'; a later explicit fontWeight
 * (e.g. `[s.body, { fontWeight: '600' }]`) re-picks the matching Pretendard family.
 */
export type AppTextProps = TextProps & {
  ref?: React.Ref<React.ComponentRef<typeof RNText>>;
  /** false: keep the platform's per-syllable Korean line breaking (default: break only between 어절) */
  keepAll?: boolean;
};
/**
 * Korean breaks between 어절 only (lib/keep-all.ts): string children get WORD JOINERs between Hangul letters at
 * render time, so the strings in state, tests and accessibility labels stay as typed. Skipped for selectable
 * text (a copy would carry the joiners). iOS gets the native equivalent (`hangul-word`) as well.
 * Line breaking itself is the platform default (highQuality); `balanced` was dropped (stage 9) because it split
 * a slightly-too-long sentence into two half-width lines.
 */
export function Text({ keepAll: keep = true, ...props }: AppTextProps) {
  const flat = StyleSheet.flatten(props.style) as TextStyle | undefined;
  const family = flat?.fontFamily;
  const weight = flat?.fontWeight;
  const remap = !family || (family.startsWith('Pretendard') && weight != null && weight !== 'normal');
  const children = keep && !props.selectable ? joinKorean(props.children) : props.children;
  const own = { lineBreakStrategyIOS: 'hangul-word' as const, ...props, style: [props.style, remap ? fontFor(weight) : null] };
  // An array goes back as separate arguments (as the JSX children came in), so static spans need no keys.
  return Array.isArray(children) ? React.createElement(RNText, own, ...children) : React.createElement(RNText, own, children);
}
/** Applies keep-all to string children, and glues a string to a neighbouring span/number inside the same Text. */
function joinKorean(children: React.ReactNode): React.ReactNode {
  if (typeof children === 'string') return keepAll(children);
  if (!Array.isArray(children)) return children;
  const present = (c: unknown) => c != null && typeof c !== 'boolean';
  const wordEdge = (c: unknown, end: boolean) => typeof c !== 'string' || (c.length > 0 && isWordChar(c.charCodeAt(end ? c.length - 1 : 0)));
  return children.map((c: React.ReactNode, i: number) => {
    if (typeof c !== 'string') return c;
    const prev: unknown = children[i - 1]; const next: unknown = children[i + 1];
    return joinEdges(keepAll(c), i > 0 && present(prev) && wordEdge(prev, true), i < children.length - 1 && present(next) && wordEdge(next, false));
  });
}
export function Wordmark({ large = false }: { large?: boolean }) { return <Text accessibilityLabel="RE:FIT" style={{ color: colors.ink, fontFamily: fonts.brand, letterSpacing: large ? -1.4 : -0.8, fontSize: large ? 44 : 25 }}>RE:<Text style={{ color: colors.accent, fontFamily: fonts.brand }}>FIT</Text></Text>; }
/** In-flow offline notice (top of every Screen). Screen-level "server unreachable" cards hide meanwhile. */
export function OfflineNotice() {
  const offline = useOffline();
  if (!offline) return null;
  return <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ marginHorizontal: 16, marginTop: 4, marginBottom: 4, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.card, backgroundColor: colors.warningSurface, borderWidth: 1, borderColor: colors.warning }}>
    <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
    <Text style={{ flex: 1, color: colors.ink, fontSize: 13, lineHeight: 19 }}>오프라인 상태예요. 연결되면 자동으로 다시 불러와요.</Text>
  </View>;
}
/** Auto-follow distance for chat-like screens (dp from the bottom). */
export const FOLLOW_SLACK = 80;
export function Screen({ children, header, footer, dark = false, refreshing, onRefresh, followContent = false, scrollRef, onScroll: onViewportScroll }: React.PropsWithChildren<{ /** lets a screen scroll to a section (e.g. the coach summary) */ scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>; /** fixed above the scroll area (stays visible while content scrolls) */ header?: React.ReactNode; footer?: React.ReactNode; dark?: boolean; refreshing?: boolean; onRefresh?: () => void; /** keep the end in view as content grows (chat) */ followContent?: boolean; onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void }>) {
  const insets = useSafeAreaInsets(); const ownScroll = React.useRef<React.ComponentRef<typeof ScrollView> | null>(null); const scroll = scrollRef ?? ownScroll;
  // followContent: only follow new content while the reader is already near the end (within FOLLOW_SLACK dp);
  // someone scrolled up to reread is never yanked down. A ref, not state: no re-render per scroll event.
  const nearEnd = React.useRef(true);
  const onScroll = followContent ? (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    nearEnd.current = isNearEnd(contentSize.height, contentOffset.y, layoutMeasurement.height, FOLLOW_SLACK);
    onViewportScroll?.(e);
  } : onViewportScroll;
  return <SafeAreaView style={{ flex: 1, backgroundColor: dark ? colors.dark : colors.bg }} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Offline notice sits in the layout flow above the header: it pushes content down, never covers the back button. */}
      <OfflineNotice />
      {header && <View style={s.fixedHeader}>{header}</View>}
      <ScrollView ref={scroll as never} onScroll={onScroll} scrollEventThrottle={onScroll ? 64 : undefined} onContentSizeChange={followContent ? () => { if (nearEnd.current) scroll.current?.scrollToEnd({ animated: true }); } : undefined} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[s.screen, header ? { paddingTop: 8 } : null, { paddingBottom: footer ? 16 : 24 + insets.bottom }]} refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surface} /> : undefined}>
        {children}
      </ScrollView>
      {footer && <SafeAreaView edges={['bottom']} style={s.footer}><View style={s.footerInner}>{footer}</View></SafeAreaView>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
export function Header({ title, back, right, light = false }: { title: string; back?: () => void; right?: React.ReactNode; light?: boolean }) {
  return <View style={s.header}>
    {back && <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="이전 화면" hitSlop={8} style={s.iconButton}><Ionicons name="arrow-back" size={24} color={light ? colors.white : colors.ink} /></Pressable>}
    <Text style={[s.headerTitle, { color: light ? colors.white : colors.ink }]}>{title}</Text>{right}
  </View>;
}
export function Title({ children, sub, light = false }: React.PropsWithChildren<{ sub?: string; light?: boolean }>) {
  return <View style={{ gap: 10 }}><Text accessibilityRole="header" style={[s.title, light && { color: colors.white }]}>{children}</Text>{sub && <Text style={[s.body, { color: colors.muted }]}>{sub}</Text>}</View>;
}
export function Body({ children, muted = false, style }: React.PropsWithChildren<{ muted?: boolean; style?: StyleProp<import('react-native').TextStyle> }>) { return <Text style={[s.body, { color: muted ? colors.muted : colors.ink }, style]}>{children}</Text>; }
export function Label({ children }: React.PropsWithChildren) { return <Text style={s.label}>{children}</Text>; }
export function Card({ children, style, accessibilityLabel }: React.PropsWithChildren<{ style?: StyleProp<ViewStyle>; accessibilityLabel?: string }>) { return <View accessible={accessibilityLabel ? true : undefined} accessibilityLabel={accessibilityLabel} style={[s.card, style]}>{children}</View>; }
export function Row({ children, style }: React.PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) { return <View style={[s.row, style]}>{children}</View>; }
export function Badge({ children, dark = false, style }: React.PropsWithChildren<{ dark?: boolean; style?: StyleProp<ViewStyle> }>) { return <View style={[s.badge, dark && { backgroundColor: colors.raised }, style]}><Text style={[typeStyle('caption', 'bold'), { color: colors.accent }]}>{children}</Text></View>; }
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
const buttonTone: Record<ButtonVariant, { container: ViewStyle; text: string }> = {
  /** Figma next_button / start_button: Yellow 500 fill */ primary: { container: { backgroundColor: colors.accent }, text: colors.onAccent },
  /** neutral secondary on dark: Gray 800 fill */ secondary: { container: { backgroundColor: colors.raised }, text: colors.ink },
  /** Figma "그대로 둘게요": transparent + 1px Yellow 500 border + yellow label */ outline: { container: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.accent }, text: colors.accent },
  /** text-only action (skip, previous step) */ ghost: { container: { backgroundColor: 'transparent' }, text: colors.ink },
  destructive: { container: { backgroundColor: colors.dangerSurface, borderWidth: 1, borderColor: colors.dangerBase }, text: colors.danger },
};
/**
 * Pill-free 52dp button (Figma radius 12). Press: spring scale 0.97 + haptic (primary/destructive only).
 * `secondary` / `destructive` booleans are kept for existing call sites; prefer `variant`.
 */
export function Button({ title, onPress, busy = false, disabled = false, secondary = false, icon, destructive = false, variant, haptic }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean; secondary?: boolean; icon?: React.ComponentProps<typeof Ionicons>['name']; destructive?: boolean; variant?: ButtonVariant; /** override the default haptic; false for none */ haptic?: HapticKind | false }) {
  const kind: ButtonVariant = variant ?? (destructive ? 'destructive' : secondary ? 'secondary' : 'primary');
  const tone = buttonTone[kind];
  const inactive = disabled || busy;
  const feedback = haptic ?? (kind === 'primary' || kind === 'destructive' ? 'tap' : false);
  return <PressableScale accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: inactive, busy }} disabled={inactive} onPress={onPress} haptic={feedback} style={[s.button, tone.container, inactive && { opacity: 0.5 }]}>
    {busy ? <ActivityIndicator color={tone.text} /> : icon && <Ionicons name={icon} size={20} color={tone.text} />}
    <Text style={[s.buttonText, { color: tone.text }]}>{title}</Text>
  </PressableScale>;
}
export function ErrorNotice({ message, retry }: { message?: string | null; retry?: () => void }) {
  // Offline: the banner already says it — never stack a red "server unreachable" card under it.
  const offline = useOffline();
  if (!message || !shouldShowError(message, offline)) return null;
  return <View accessibilityRole="alert" style={s.error}><Text style={{ color: colors.danger, lineHeight: 22 }}>{message}</Text>{retry && <Pressable accessibilityRole="button" onPress={retry} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ color: colors.danger, fontWeight: '700' }}>다시 확인하기 →</Text></Pressable>}</View>;
}
/** Collapsed section with a 52dp header; used to keep long reports scannable. Chevron rotates, content fades in. */
export function Collapsible({ title, children, initiallyOpen = false }: React.PropsWithChildren<{ title: string; initiallyOpen?: boolean }>) {
  const [open, setOpen] = React.useState(initiallyOpen);
  return <View style={{ gap: 12 }}>
    <PressableScale scaleTo={0.985} haptic="selection" accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}, ${open ? '접기' : '펼치기'}`} onPress={() => setOpen(!open)} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
      <Text style={[typeStyle('body1', 'medium'), { flex: 1, color: colors.ink }]}>{title}</Text><Rotate open={open}><Ionicons name="chevron-down" size={18} color={colors.muted} /></Rotate>
    </PressableScale>
    {open && <FadeIn exit style={{ gap: 12 }}>{children}</FadeIn>}
  </View>;
}
/** Shared 3D illustrations (assets/illustrations, made by scripts/optimize-illustrations.py). */
export const illustrations = {
  coachApplied: require('../../assets/illustrations/coach-applied.webp'),
  coachThinking: require('../../assets/illustrations/coach-thinking.webp'),
  coachReflection: require('../../assets/illustrations/coach-reflection.webp'),
  runner: require('../../assets/illustrations/runner.webp'),
  photoGuide: require('../../assets/illustrations/photo-guide.webp'),
  workoutComplete: require('../../assets/illustrations/workout-complete.webp'),
  onboardingHero: require('../../assets/illustrations/onboarding-hero.webp'),
};
export function Empty({ icon = 'scan-outline', image, title, text, action }: { icon?: React.ComponentProps<typeof Ionicons>['name']; /** illustration instead of the icon */ image?: number; title: string; text: string; action?: React.ReactNode }) {
  return <Card style={{ alignItems: 'center', paddingVertical: 28, gap: 14 }}>{image ? <Image source={image} accessible={false} resizeMode="contain" style={{ width: 168, height: 168 }} /> : <View style={s.emptyIcon}><Ionicons name={icon} size={32} color={colors.accent} /></View>}<Text style={s.subtitle}>{title}</Text><Body muted style={{ textAlign: 'center' }}>{text}</Body>{action && <View style={{ alignSelf: 'stretch' }}>{action}</View>}</Card>;
}
/** Thin progress bar (0–100) that eases to each new value. */
export function Progress({ value }: { value: number }) {
  const percent = Math.min(100, Math.max(0, value || 0));
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}><ProgressFill value={percent} height={4} radius={radius.xs} /></View>;
}
/**
 * Figma form: Default / fail / warning. A hint turns the border to the status color and shows the status icon
 * at the right edge. hintTone 'error' blocks saving (fail), 'warning' only asks to double-check.
 */
export function Field({ label, hint, hintTone = 'error', ...props }: TextInputProps & { label: string; hint?: string; hintTone?: 'error' | 'warning' }) {
  const tone = hint ? (hintTone === 'error' ? { border: colors.dangerBase, text: colors.danger, icon: 'close-circle' as const } : { border: colors.warningBase, text: colors.warning, icon: 'alert-circle' as const }) : null;
  return <View style={{ gap: 8 }}><Text style={s.fieldLabel}>{label}</Text>
    <View style={{ justifyContent: 'center' }}>
      <TextInput accessibilityLabel={label} accessibilityHint={hint} placeholderTextColor={colors.placeholder} {...props} style={[s.input, tone && { borderColor: tone.border, paddingRight: 44 }, props.style]} />
      {tone && <Ionicons name={tone.icon} size={20} color={tone.border} accessible={false} style={{ position: 'absolute', right: 14 }} />}
    </View>
    {hint && tone && <Text style={[typeStyle('caption'), { color: tone.text }]}>{hintTone === 'warning' ? '확인 필요 · ' : ''}{hint}</Text>}</View>;
}
/** Figma feedback_badge: success tint, 1px green border, check icon. Used for "applied" chips in coach / results. */
export function FeedbackBadge({ children, tone = 'success' }: React.PropsWithChildren<{ tone?: 'success' | 'warning' | 'danger' | 'info' }>) {
  const palette = { success: [colors.successSurface, colors.successBase, colors.success, 'checkmark-circle'], warning: [colors.warningSurface, colors.warningBase, colors.warning, 'alert-circle'], danger: [colors.dangerSurface, colors.dangerBase, colors.danger, 'close-circle'], info: [colors.infoSurface, colors.infoBase, colors.info, 'information-circle'] } as const;
  const [bg, border, fg, icon] = palette[tone];
  return <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.chip, backgroundColor: bg, borderWidth: 1, borderColor: border }}>
    <Ionicons name={icon} size={14} color={border} accessible={false} /><Text style={[typeStyle('caption', 'medium'), { color: fg }]}>{children}</Text>
  </View>;
}
export const s = StyleSheet.create({
  screen: { padding: 20, paddingTop: 12, paddingBottom: 24, gap: 22, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  headerTitle: { flex: 1, ...typeStyle('subheading', 'bold') },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  title: { ...typeStyle('heading1', 'bold'), color: colors.ink },
  subtitle: { ...typeStyle('subheading', 'bold'), color: colors.ink },
  body: { ...typeStyle('body1'), color: colors.ink },
  label: { ...typeStyle('caption', 'bold'), color: colors.accent },
  card: { padding: 18, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 16 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.raised, borderRadius: radius.xs, paddingVertical: 5, paddingHorizontal: 8 },
  button: { minHeight: 52, paddingVertical: 14, paddingHorizontal: 18, borderRadius: radius.control, backgroundColor: colors.accent, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  buttonText: { ...typeStyle('body1', 'bold'), color: colors.onAccent, flexShrink: 1, textAlign: 'center' },
  error: { padding: 16, borderRadius: radius.card, backgroundColor: colors.dangerSurface, borderWidth: 1, borderColor: colors.dangerBase },
  emptyIcon: { backgroundColor: colors.raised, borderRadius: radius.md, width: 54, height: 54, alignItems: 'center', justifyContent: 'center' },
  footer: { backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
  footerInner: { paddingHorizontal: 16, paddingVertical: 12, gap: 10, maxWidth: 640, width: '100%', alignSelf: 'center' },
  fixedHeader: { paddingHorizontal: 20, paddingTop: 4, width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: colors.bg },
  fieldLabel: { ...typeStyle('body2', 'medium'), color: colors.ink },
  input: { fontFamily: fonts.regular, minHeight: 52, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.control, backgroundColor: colors.surface, paddingHorizontal: 15, paddingVertical: 12, fontSize: 16, color: colors.ink },
});
