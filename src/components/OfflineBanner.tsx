import React from 'react';
import { useOffline } from '../state/network';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text, colors, radius } from './ui';

/** Top banner while the device has no connection. Screen-level "server unreachable" cards hide meanwhile. */
export function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const offline = useOffline();
  if (!offline) return null;
  return <View pointerEvents="none" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ position: 'absolute', top: insets.top + 4, left: 12, right: 12, zIndex: 10, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.card, backgroundColor: colors.warningSurface, borderWidth: 1, borderColor: colors.hairlight, boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.4)' }}>
    <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
    <Text style={{ flex: 1, color: colors.ink, fontSize: 13 }}>인터넷에 연결되어 있지 않아요. 연결되면 이어서 진행할 수 있어요.</Text>
  </View>;
}
