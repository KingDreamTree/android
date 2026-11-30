/* oxlint-disable react/only-export-components -- the imperative API and its host live together. */
/**
 * Design-system confirm dialog replacing Android's grey Alert box.
 * `dialog.alert(title, message, buttons)` has Alert.alert's signature and button semantics, so every call site keeps
 * its callbacks unchanged. Works from non-React code too (lib/photos.ts). One dialog at a time; a dialog opened from
 * a button callback (e.g. the 3-step account deletion) queues and appears after the current one leaves.
 *
 * Look: dark card (Gray 850, radius 20, white 7% hairline, dialog shadow), Pretendard title/body, buttons per
 * planDialogButtons (one yellow primary, danger for destructive, ghost cancel). Motion: backdrop fade + card rise/scale
 * (fade only under reduced motion). Hardware back / backdrop tap = the cancel button (if any). Screen readers land on
 * the title.
 */
import React from 'react';
import { AccessibilityInfo, Modal, Pressable, StyleSheet, Text as RNText, View, findNodeHandle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Button, Text, colors, elevation, radius, type } from './ui';

import { haptic } from './haptics';
import { useReducedMotion } from './motion';
import { duration, easing, spring } from '../theme/motion';
import { planDialogButtons, type DialogButton } from '../lib/dialog-plan';

type Request = { id: number; title: string; message?: string; buttons?: DialogButton[] };
let nextId = 1;
let push: ((request: Request) => void) | null = null;
const early: Request[] = [];

export const dialog = {
  /** Same arguments as Alert.alert(title, message, buttons). */
  alert(title: string, message?: string, buttons?: DialogButton[]) {
    const request = { id: nextId++, title, message, buttons };
    if (push) push(request); else early.push(request);
  },
};

/** Mount once near the app root. */
export function DialogHost() {
  const [queue, setQueue] = React.useState<Request[]>([]);
  React.useEffect(() => {
    push = request => setQueue(q => [...q, request]);
    if (early.length) setQueue(q => [...q, ...early.splice(0)]);
    return () => { push = null; };
  }, []);
  const current = queue[0] ?? null;
  const done = React.useCallback(() => setQueue(q => q.slice(1)), []);
  // Android routes the hardware back key to Modal.onRequestClose while a modal is up: map it to the cancel button.
  const back = React.useRef<() => void>(() => undefined);
  return <Modal visible={Boolean(current)} transparent animationType="none" statusBarTranslucent onRequestClose={() => back.current()}>
    {current && <DialogCard key={current.id} request={current} onClosed={done} backRef={back} />}
  </Modal>;
}

function DialogCard({ request, onClosed, backRef }: { request: Request; onClosed: () => void; backRef: React.MutableRefObject<() => void> }) {
  const reduced = useReducedMotion();
  const plan = planDialogButtons(request.buttons);
  const shown = useSharedValue(0);
  const closing = React.useRef(false);
  const title = React.useRef<React.ComponentRef<typeof RNText>>(null);
  React.useEffect(() => {
    shown.value = reduced ? withTiming(1, { duration: duration.reduced }) : withSpring(1, spring.gentle);
    haptic.selection();
    const timer = setTimeout(() => { const node = title.current ? findNodeHandle(title.current) : null; if (node) AccessibilityInfo.setAccessibilityFocus(node); }, 250);
    return () => clearTimeout(timer);
  }, [reduced, shown]);
  const close = (button: DialogButton | null) => {
    if (closing.current) return;
    closing.current = true;
    shown.value = withTiming(0, { duration: reduced ? duration.reduced : duration.fast, easing: easing.accelerate });
    // Callback first (it may queue the next dialog), then leave once the exit has played.
    button?.onPress?.();
    setTimeout(onClosed, reduced ? duration.reduced : duration.fast);
  };
  const dismiss = () => { if (plan.cancel) close(plan.cancel); };
  backRef.current = dismiss;
  const backdrop = useAnimatedStyle(() => ({ opacity: shown.value }));
  const card = useAnimatedStyle(() => ({ opacity: shown.value, transform: reduced ? [] : [{ translateY: (1 - shown.value) * 24 }, { scale: 0.96 + 0.04 * shown.value }] }));
  return <View style={StyleSheet.absoluteFill} onAccessibilityEscape={dismiss}>
    <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdrop]}>
      <Pressable accessibilityLabel={plan.cancel ? `${plan.cancel.text}, 닫기` : undefined} accessible={Boolean(plan.cancel)} style={StyleSheet.absoluteFill} onPress={dismiss} />
    </Animated.View>
    <View pointerEvents="box-none" style={styles.center}>
      <Animated.View accessibilityViewIsModal style={[styles.card, elevation[3], card]}>
        <RNText ref={title} accessibilityRole="header" style={[type('subheading', 'bold'), { color: colors.ink }]}>{request.title}</RNText>
        {request.message ? <Text style={[type('body2'), { color: colors.muted }]}>{request.message}</Text> : null}
        <View style={[styles.buttons, plan.layout === 'row' ? { flexDirection: 'row' } : { flexDirection: 'column' }]}>
          {plan.buttons.map(b => <View key={b.text} style={plan.layout === 'row' ? { flex: 1 } : undefined}>
            <Button title={b.text} variant={b.variant} haptic={b.variant === 'destructive' ? 'warning' : b.variant === 'primary' ? 'tap' : false} onPress={() => close(b)} />
          </View>)}
        </View>
      </Animated.View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  card: { gap: 12, padding: 24, paddingBottom: 20, borderRadius: radius.dayCard, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairlight, width: '100%', maxWidth: 420, alignSelf: 'center' },
  buttons: { gap: 10, paddingTop: 8 },
});
