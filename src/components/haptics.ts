/**
 * Haptic vocabulary (design-system/README.md §햅틱). One verb per meaning; never fire on scroll or on every frame.
 * Android uses View.performHapticFeedback constants: they follow the user's "touch feedback" setting and feel
 * crisper on Samsung haptic motors than raw vibration. Failures are swallowed — haptics never block a flow.
 */
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const android = Platform.OS === 'android';
const quiet = (p: Promise<void>) => { void p.catch(() => undefined); };

export const haptic = {
  /** primary button / card press that starts an action */
  tap: () => quiet(android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** choosing among options: chips, tabs, segmented controls, toggles */
  selection: () => quiet(android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick) : Haptics.selectionAsync()),
  /** a task finished: set done, analysis done, routine applied */
  success: () => quiet(android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** an action was rejected: validation failed, upload failed */
  error: () => quiet(android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  /** attention without failure (rare) */
  warning: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  /** a heavy object settling (brand intro landing) — once, never in a flow */
  land: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  /** long press that opens something */
  longPress: () => quiet(android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
} as const;
export type HapticKind = keyof typeof haptic;
