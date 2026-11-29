import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text, colors, radius } from './ui';

type NetInfoModule = typeof import('@react-native-community/netinfo');
// Loaded lazily: a build without the native module (before the rebuild) must not crash; it just shows no banner.
function loadNetInfo(): NetInfoModule | null {
  try { return require('@react-native-community/netinfo') as NetInfoModule; } catch { return null; }
}

/** Top banner while the device has no connection. Requests still show their own errors. */
export function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const netinfo = loadNetInfo();
    if (!netinfo) return;
    // isInternetReachable can be null while unknown: only "false" counts as offline.
    return netinfo.default.addEventListener(state => setOffline(state.isConnected === false || state.isInternetReachable === false));
  }, []);
  if (!offline) return null;
  return <View pointerEvents="none" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ position: 'absolute', top: insets.top + 4, left: 12, right: 12, zIndex: 10, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.warningSurface, borderWidth: 1, borderColor: colors.warning }}>
    <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
    <Text style={{ flex: 1, color: colors.ink, fontSize: 13 }}>인터넷에 연결되어 있지 않아요. 연결되면 이어서 진행할 수 있어요.</Text>
  </View>;
}
