/**
 * Composite patterns shared by several screens (built in stage 1, applied to screens in stages 2–4).
 * - ProcessSteps: AnalyzeScreen "분석 진행", RoutineSetupScreen "맞춤 루틴 생성"
 * - ChoiceChip: InbodyScreen gender, RoutineSetupScreen days per week, Figma "tab" pill (왼쪽팔)
 * - NavigationRow: HomeScreen "나의 활동", ProfileScreen menu rows
 */
import React from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, Text, type } from './ui';
import { FadeIn, Pulse, PressableScale } from './motion';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * Vertical step list for a long-running job. Done steps show a check, the current step pulses, waiting steps are dim.
 * The whole list is one accessibility element announcing the current step.
 */
export function ProcessSteps({ steps, current, accessibilityLabel, style }: { steps: readonly string[]; /** index of the running step; steps.length = all done */ current: number; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const label = accessibilityLabel ?? (current >= steps.length ? '모든 단계 완료' : `${current + 1}/${steps.length}단계 ${steps[current]} 진행 중`);
  return <View accessible accessibilityLabel={label} accessibilityLiveRegion="polite" style={[{ gap: 14 }, style]}>
    {steps.map((text, index) => {
      const done = current > index; const active = current === index;
      return <FadeIn key={text} index={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        {active
          ? <Pulse mode="opacity"><Ionicons name="ellipse" size={22} color={colors.accent} /></Pulse>
          : <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={done ? colors.accent : colors.subtle} />}
        <Text style={[type('body1', active ? 'medium' : 'regular'), { flex: 1, color: done || active ? colors.ink : colors.muted }]}>{text}{active ? '…' : ''}</Text>
      </FadeIn>;
    })}
  </View>;
}

/**
 * Single-choice pill (radio semantics). Selected: Yellow 500 fill + Gray 900 label; idle: raised surface + hairline.
 * `shape="pill"` is the Figma tab chip (radius 24); `shape="box"` is the 48dp segmented option (radius 12).
 */
export function ChoiceChip({ label, selected, onPress, disabled = false, shape = 'box', accessibilityLabel, style }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean; shape?: 'box' | 'pill'; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  return <PressableScale haptic="selection" accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }} accessibilityLabel={accessibilityLabel ?? label} disabled={disabled} onPress={onPress}
    style={[{ minHeight: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: shape === 'pill' ? radius.chip : radius.control, borderWidth: 1, backgroundColor: selected ? colors.selected : colors.raised, borderColor: selected ? colors.lineStrong : colors.line }, disabled && { opacity: 0.5 }, style]}>
    {/* Selected: warm tint + yellow label (+ check for non-colour cue), not a filled yellow block. */}
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{selected && <Ionicons name="checkmark" size={16} color={colors.accent} />}<Text style={[type('body1', selected ? 'bold' : 'medium'), { color: selected ? colors.accent : colors.ink }]}>{label}</Text></View>
  </PressableScale>;
}

/** List row that navigates: leading icon, title + optional detail, trailing chevron. 56dp min height, hairline below. */
export function NavigationRow({ icon, title, detail, onPress, last = false, accessibilityLabel, tone = 'default', disabled = false, busy = false }: { icon: IconName; title: string; detail?: string; onPress: () => void; /** omit the bottom hairline */ last?: boolean; accessibilityLabel?: string; /** danger: destructive action (status danger text tint) */ tone?: 'default' | 'danger'; disabled?: boolean; busy?: boolean }) {
  const ink = tone === 'danger' ? colors.danger : colors.ink;
  return <PressableScale scaleTo={0.985} accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }} accessibilityLabel={accessibilityLabel ?? (detail ? `${title}, ${detail}` : title)} disabled={disabled || busy} onPress={onPress}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: detail ? 14 : 0, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.line, opacity: disabled && !busy ? 0.5 : 1 }}>
    <Ionicons name={icon} size={22} color={ink} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[type('body1', 'medium'), { color: ink }]}>{title}</Text>
      {detail ? <Text style={[type('caption'), { color: colors.muted }]}>{detail}</Text> : null}
    </View>
    {busy ? <ActivityIndicator color={ink} /> : <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
  </PressableScale>;
}
