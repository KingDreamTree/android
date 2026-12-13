/**
 * Rest timer for the workout step view (prescribed rest_sec). Wall-clock state machine (lib/rest-timer.ts) ticked
 * 4×/s while running — no per-frame React updates; the ring eases between ticks on the UI thread.
 * Stops when the screen loses focus or the app goes to the background. Finishing fires a success haptic and an
 * in-screen notice. No native dependencies.
 */
import React from 'react';
import { AppState, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Button, Text, colors, gray, radius, type } from './ui';
import { haptic } from './haptics';
import { FadeIn, PressableScale, useReducedMotion } from './motion';
import { clock, createTimer, fractionLeft, pause, reset, secondsLeft, skip, start, tick, type RestTimer } from '../lib/rest-timer';

export function useRestTimer(totalSec: number | null | undefined) {
  const [timer, setTimer] = React.useState<RestTimer | null>(totalSec ? createTimer(totalSec) : null);
  const [finished, setFinished] = React.useState(false);
  // A new exercise (different rest) starts a fresh, idle timer.
  React.useEffect(() => { setTimer(totalSec ? createTimer(totalSec) : null); setFinished(false); }, [totalSec]);
  React.useEffect(() => {
    if (timer?.status !== 'running') return;
    const id = setInterval(() => setTimer(t => (t ? tick(t, Date.now()) : t)), 250);
    return () => clearInterval(id);
  }, [timer?.status]);
  const status = timer?.status;
  React.useEffect(() => { if (status === 'done') { haptic.success(); setFinished(true); } }, [status]);
  // Leaving the screen or backgrounding the app stops the rest (the timer is a coaching aid, not an alarm).
  useFocusEffect(React.useCallback(() => () => setTimer(t => (t ? reset(t) : t)), []));
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s !== 'active') setTimer(t => (t ? pause(t, Date.now()) : t)); });
    return () => sub.remove();
  }, []);
  return {
    timer, finished,
    dismissFinished: () => setFinished(false),
    toggle: () => setTimer(t => (t ? (t.status === 'running' ? pause(t, Date.now()) : start(t, Date.now())) : t)),
    skip: () => setTimer(t => (t ? skip(t) : t)),
    reset: () => { setFinished(false); setTimer(t => (t ? reset(t) : t)); },
  };
}

/** Small pill in the step card header: rest length, or the live countdown while it runs. */
export function RestPill({ timer, onPress }: { timer: RestTimer; onPress: () => void }) {
  const running = timer.status === 'running' || timer.status === 'paused';
  return <PressableScale haptic="selection" accessibilityRole="button" accessibilityLabel={running ? `휴식 ${secondsLeft(timer)}초 남음, 타이머 열기` : `휴식 타이머 ${timer.total}초 열기`} onPress={onPress} hitSlop={8}
    style={[styles.pill, running && { backgroundColor: colors.selected }]}>
    <Ionicons name={timer.status === 'paused' ? 'pause' : 'timer-outline'} size={14} color={running ? colors.accent : colors.muted} />
    <Text style={[type('caption', 'bold'), { color: running ? colors.accent : colors.muted, fontVariant: ['tabular-nums'] }]}>{running ? clock(secondsLeft(timer)) : `휴식 ${clock(timer.total)}`}</Text>
  </PressableScale>;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
function Ring({ fraction, size = 168, stroke = 10 }: { fraction: number; size?: number; stroke?: number }) {
  const reduced = useReducedMotion();
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r;
  const left = useSharedValue(fraction);
  React.useEffect(() => { left.value = reduced ? fraction : withTiming(fraction, { duration: 250, easing: Easing.linear }); }, [fraction, reduced, left]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - left.value) }));
  return <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
    <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.raised} strokeWidth={stroke} fill="none" />
    <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={colors.accent} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={arc} rotation={-90} origin={`${size / 2}, ${size / 2}`} />
  </Svg>;
}

/** Bottom sheet with the circular countdown and start/pause, skip, reset. */
export function RestTimerSheet({ visible, onClose, exerciseName, control }: { visible: boolean; onClose: () => void; exerciseName: string; control: ReturnType<typeof useRestTimer> }) {
  const { bottom } = useSafeAreaInsets();
  const t = control.timer;
  if (!t) return null;
  const done = t.status === 'done';
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
    <Pressable accessibilityLabel="휴식 타이머 닫기" onPress={onClose} style={styles.backdrop} />
    <View style={[styles.sheet, { paddingBottom: Math.max(20, bottom + 12) }]}>
      <View style={styles.grabber} />
      <Text accessibilityRole="header" style={[type('subheading', 'bold'), { color: colors.ink }]}>세트 사이 휴식</Text>
      <Text style={[type('caption'), { color: colors.muted }]}>{exerciseName} · 권장 {clock(t.total)}</Text>
      <View accessible accessibilityRole="timer" accessibilityLabel={done ? '휴식 끝' : `${secondsLeft(t)}초 남음`} accessibilityLiveRegion="polite" style={styles.ringBox}>
        <Ring fraction={fractionLeft(t)} />
        <Text allowFontScaling={false} style={[type('hero', 'bold'), { color: done ? colors.success : colors.ink, fontVariant: ['tabular-nums'] }]}>{done ? '끝' : clock(secondsLeft(t))}</Text>
      </View>
      {done && <FadeIn><Text style={[type('body2', 'medium'), { color: colors.success, textAlign: 'center' }]}>휴식이 끝났어요. 다음 세트를 시작해요!</Text></FadeIn>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button variant="secondary" title={done ? '다시 쉬기' : '건너뛰기'} icon={done ? 'refresh' : 'play-skip-forward'} onPress={done ? control.reset : control.skip} /></View>
        <View style={{ flex: 1.3 }}>{done
          ? <Button title="닫기" icon="checkmark" onPress={() => { control.reset(); onClose(); }} />
          : <Button title={t.status === 'running' ? '일시정지' : t.status === 'paused' ? '이어서' : '휴식 시작'} icon={t.status === 'running' ? 'pause' : 'play'} haptic="selection" onPress={control.toggle} />}</View>
      </View>
    </View>
  </Modal>;
}

/** In-screen notice when the rest ends while the sheet is closed. */
export function RestDoneNotice({ onPress, onDismiss }: { onPress: () => void; onDismiss: () => void }) {
  React.useEffect(() => { const id = setTimeout(onDismiss, 6000); return () => clearTimeout(id); }, [onDismiss]);
  return <FadeIn distance={-8} style={styles.notice}>
    <Pressable accessibilityRole="alert" accessibilityLabel="휴식이 끝났어요. 다음 세트를 시작해요" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
      <Ionicons name="checkmark-circle" size={18} color={colors.successBase} />
      <Text style={[type('body2', 'medium'), { color: colors.ink, flex: 1 }]}>휴식 끝! 다음 세트를 시작해요</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="알림 닫기" onPress={onDismiss} hitSlop={12} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={16} color={colors.muted} /></Pressable>
  </FadeIn>;
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 28, borderRadius: radius.chip, backgroundColor: colors.raised },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { padding: 20, paddingTop: 10, gap: 14, borderTopLeftRadius: radius.dayCard, borderTopRightRadius: radius.dayCard, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairlight, boxShadow: '0px -4px 20px rgba(0, 0, 0, 0.36)' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: gray[600] },
  ringBox: { alignSelf: 'center', width: 168, height: 168, alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.card, backgroundColor: colors.successSurface, borderWidth: 1, borderColor: colors.hairlight },
});
