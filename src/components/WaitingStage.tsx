/**
 * Shared waiting layout for long server jobs (analysis, routine generation): bouncing runner on a floor shadow,
 * a vertical step timeline driven only by real job phases (no fake percentage) and a rotating tip.
 */
import React from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text, colors, illustrations, radius, type } from './ui';
import { IllustrationStage } from './brand';
import { ProcessSteps } from './patterns';
import { enterAnimation, exitAnimation, useReducedMotion } from './motion';
import { TIP_INTERVAL_MS, tipAt } from '../lib/wait-tips';
import { Ionicons } from '@expo/vector-icons';

export function WaitingStage({ steps, current, accessibilityLabel }: { steps: readonly string[]; current: number; accessibilityLabel?: string }) {
  const reduced = useReducedMotion();
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => { const timer = setInterval(() => setTick(t => t + 1), TIP_INTERVAL_MS); return () => clearInterval(timer); }, []);
  // Compact (F-06): the tip card must stay readable above the footer on a 360×780dp screen.
  return <View style={{ gap: 14 }}>
    <View style={{ alignItems: 'center' }}><IllustrationStage source={illustrations.onboardingHero} width={168} height={124} float={!reduced} /></View>
    <View style={{ padding: 14, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
      <ProcessSteps steps={steps} current={current} accessibilityLabel={accessibilityLabel} />
    </View>
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.card, backgroundColor: colors.infoSurface, minHeight: 64 }}>
      <Ionicons name="bulb-outline" size={18} color={colors.infoBase} style={{ marginTop: 2 }} />
      <Animated.View key={tick} entering={enterAnimation(reduced, 0, 6)} exiting={exitAnimation(reduced)} style={{ flex: 1, gap: 2 }}>
        <Text style={[type('caption', 'bold'), { color: colors.info }]}>기다리는 동안 팁</Text>
        <Text style={[type('body2'), { color: colors.ink }]}>{tipAt(tick)}</Text>
      </Animated.View>
    </View>
  </View>;
}
