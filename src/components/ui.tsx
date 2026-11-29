/* oxlint-disable react/only-export-components -- Native UI primitives share their immutable theme tokens. */
import React from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text as RNText, TextInput, View, type StyleProp, type ViewStyle, type TextInputProps, type TextProps, type TextStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export const colors = { bg: '#222222', surface: '#2D2D2D', raised: '#3B3B3B', ink: '#F6F6F6', muted: '#B0B0B0', line: '#444444', accent: '#FFE250', dark: '#222222', white: '#FFFFFF', onAccent: '#222222', danger: '#FF9C95', warning: '#FFC970', success: '#6FD39A', info: '#7CC4F2', successSurface: '#243A2D', warningSurface: '#3A2E1C', dangerSurface: '#382A29' };
/** Corner radius scale (chips/inputs → cards → pills). */
export const radius = { xs: 8, sm: 12, md: 14, lg: 16, xl: 20, pill: 24 } as const;
/** Bundled fonts (assets/fonts, loaded in App.tsx). Android does not synthesize weights for custom fonts, so each weight is its own family. */
export const fonts = { regular: 'Pretendard-Regular', semibold: 'Pretendard-SemiBold', bold: 'Pretendard-Bold', brand: 'GongGothic-Bold' } as const;
export const fontAssets = {
  [fonts.regular]: require('../../assets/fonts/Pretendard-Regular.otf'),
  [fonts.semibold]: require('../../assets/fonts/Pretendard-SemiBold.otf'),
  [fonts.bold]: require('../../assets/fonts/Pretendard-Bold.otf'),
  [fonts.brand]: require('../../assets/fonts/GongGothic-Bold.ttf'),
};
/** fontWeight → Pretendard family (fontWeight itself is reset so Android does not fake-bold an already bold face). */
export function fontFor(weight: TextStyle['fontWeight']): Pick<TextStyle, 'fontFamily' | 'fontWeight'> {
  const w = String(weight ?? '400');
  const family = ['700', '800', '900', 'bold'].includes(w) ? fonts.bold : ['500', '600'].includes(w) ? fonts.semibold : fonts.regular;
  return { fontFamily: family, fontWeight: 'normal' };
}
/** App-wide Text: Pretendard by default; an explicit fontFamily (e.g. the brand font) is kept. */
export function Text(props: TextProps) {
  const flat = StyleSheet.flatten(props.style) as TextStyle | undefined;
  return <RNText {...props} style={[props.style, flat?.fontFamily ? null : fontFor(flat?.fontWeight)]} />;
}
export function Wordmark({ large = false }: { large?: boolean }) { return <Text accessibilityLabel="RE:FIT" style={{ color: colors.ink, fontFamily: fonts.brand, letterSpacing: large ? -1.4 : -0.8, fontSize: large ? 44 : 25 }}>RE:<Text style={{ color: colors.accent, fontFamily: fonts.brand }}>FIT</Text></Text>; }
export function Screen({ children, footer, dark = false, refreshing, onRefresh, followContent = false }: React.PropsWithChildren<{ footer?: React.ReactNode; dark?: boolean; refreshing?: boolean; onRefresh?: () => void; /** keep the end in view as content grows (chat) */ followContent?: boolean }>) {
  const insets = useSafeAreaInsets(); const scroll = React.useRef<{ scrollToEnd(options?: { animated?: boolean }): void } | null>(null);
  return <SafeAreaView style={{ flex: 1, backgroundColor: dark ? colors.dark : colors.bg }} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scroll as never} onContentSizeChange={followContent ? () => scroll.current?.scrollToEnd({ animated: true }) : undefined} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[s.screen, { paddingBottom: 24 + (footer ? 0 : insets.bottom) }]} refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}>
        {children}
      </ScrollView>
      {footer && <SafeAreaView edges={['bottom']} style={s.footer}><View style={s.footerInner}>{footer}</View></SafeAreaView>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
export function Header({ title, back, right, light = false }: { title: string; back?: () => void; right?: React.ReactNode; light?: boolean }) {
  return <View style={s.header}>
    {back && <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="이전 화면" hitSlop={8} style={s.iconButton}><Ionicons name="arrow-back" size={24} color={light ? 'white' : colors.ink} /></Pressable>}
    <Text style={[s.headerTitle, { color: light ? 'white' : colors.ink }]}>{title}</Text>{right}
  </View>;
}
export function Title({ children, sub, light = false }: React.PropsWithChildren<{ sub?: string; light?: boolean }>) {
  return <View style={{ gap: 10 }}><Text accessibilityRole="header" style={[s.title, light && { color: 'white' }]}>{children}</Text>{sub && <Text style={[s.body, { color: colors.muted }]}>{sub}</Text>}</View>;
}
export function Body({ children, muted = false, style }: React.PropsWithChildren<{ muted?: boolean; style?: StyleProp<import('react-native').TextStyle> }>) { return <Text style={[s.body, { color: muted ? colors.muted : colors.ink }, style]}>{children}</Text>; }
export function Label({ children }: React.PropsWithChildren) { return <Text style={s.label}>{children}</Text>; }
export function Card({ children, style, accessibilityLabel }: React.PropsWithChildren<{ style?: StyleProp<ViewStyle>; accessibilityLabel?: string }>) { return <View accessible={accessibilityLabel ? true : undefined} accessibilityLabel={accessibilityLabel} style={[s.card, style]}>{children}</View>; }
export function Row({ children, style }: React.PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) { return <View style={[s.row, style]}>{children}</View>; }
export function Badge({ children, dark = false }: React.PropsWithChildren<{ dark?: boolean }>) { return <View style={[s.badge, dark && { backgroundColor: colors.raised }]}><Text style={{ fontSize: 12, fontWeight: '700', color: colors.accent }}>{children}</Text></View>; }
export function Button({ title, onPress, busy = false, disabled = false, secondary = false, icon, destructive = false }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean; secondary?: boolean; icon?: React.ComponentProps<typeof Ionicons>['name']; destructive?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondary, destructive && { backgroundColor: '#412E2D' }, (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.7 }]}>
    {busy ? <ActivityIndicator color={secondary ? colors.ink : colors.onAccent} /> : icon && <Ionicons name={icon} size={20} color={secondary ? colors.ink : colors.onAccent} />}
    <Text style={[s.buttonText, secondary && { color: colors.ink }, destructive && { color: colors.danger }]}>{title}</Text>
  </Pressable>;
}
export function ErrorNotice({ message, retry }: { message?: string | null; retry?: () => void }) {
  if (!message) return null;
  return <View accessibilityRole="alert" style={s.error}><Text style={{ color: colors.danger, lineHeight: 22 }}>{message}</Text>{retry && <Pressable accessibilityRole="button" onPress={retry} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ color: colors.danger, fontWeight: '700' }}>다시 확인하기 →</Text></Pressable>}</View>;
}
/** Collapsed section with a 48dp header; used to keep long reports scannable. */
export function Collapsible({ title, children, initiallyOpen = false }: React.PropsWithChildren<{ title: string; initiallyOpen?: boolean }>) {
  const [open, setOpen] = React.useState(initiallyOpen);
  return <View style={{ gap: 12 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}, ${open ? '접기' : '펼치기'}`} onPress={() => setOpen(!open)} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
      <Text style={{ flex: 1, color: colors.ink, fontSize: 15, fontWeight: '600' }}>{title}</Text><Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
    </Pressable>
    {open && children}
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
export function Progress({ value }: { value: number }) {
  const percent = Math.min(100, Math.max(0, value || 0));
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }} style={s.track}><View style={[s.fill, { width: `${percent}%` }]} /></View>;
}
/** hintTone: 'error' blocks saving (danger), 'warning' only asks to double-check (amber). */
export function Field({ label, hint, hintTone = 'error', ...props }: TextInputProps & { label: string; hint?: string; hintTone?: 'error' | 'warning' }) {
  return <View style={{ gap: 8 }}><Text style={s.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} accessibilityHint={hint} placeholderTextColor="#A0A0A0" {...props} style={[s.input, props.style]} />{hint && <Text style={{ fontSize: 12, color: hintTone === 'error' ? colors.danger : colors.warning, lineHeight: 18 }}>{hintTone === 'warning' ? '확인 필요 · ' : ''}{hint}</Text>}</View>;
}
export const s = StyleSheet.create({
  screen: { padding: 20, paddingTop: 12, paddingBottom: 24, gap: 22, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', letterSpacing: -0.5 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  title: { fontSize: 26, lineHeight: 36, fontWeight: '700', letterSpacing: -0.8, color: colors.ink },
  subtitle: { fontSize: 18, fontWeight: '600', lineHeight: 27, color: colors.ink },
  body: { fontSize: 15, lineHeight: 24, color: colors.ink },
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.2, color: colors.accent },
  card: { padding: 18, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: 16 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.raised, borderRadius: radius.xs, paddingVertical: 5, paddingHorizontal: 8 },
  button: { minHeight: 52, paddingVertical: 14, paddingHorizontal: 18, borderRadius: radius.sm, backgroundColor: colors.accent, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  buttonText: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: colors.onAccent, flexShrink: 1, textAlign: 'center' },
  secondary: { backgroundColor: colors.raised },
  error: { padding: 16, borderRadius: radius.lg, backgroundColor: colors.dangerSurface, borderWidth: 1, borderColor: '#67413E' },
  emptyIcon: { backgroundColor: colors.raised, borderRadius: radius.md, width: 54, height: 54, alignItems: 'center', justifyContent: 'center' },
  track: { height: 4, backgroundColor: colors.raised, borderRadius: radius.xs, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.xs, backgroundColor: colors.accent },
  footer: { backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
  footerInner: { padding: 16, gap: 10, maxWidth: 640, width: '100%', alignSelf: 'center' },
  fieldLabel: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  input: { fontFamily: 'Pretendard-Regular', minHeight: 52, borderWidth: 1, borderColor: '#555555', borderRadius: radius.sm, backgroundColor: colors.surface, paddingHorizontal: 15, paddingVertical: 12, fontSize: 16, color: colors.ink },
});
