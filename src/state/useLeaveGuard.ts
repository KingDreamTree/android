import { useEffect } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';

/**
 * Asks before leaving a screen with unsaved input (header back, Android hardware back, swipe).
 * Uses React Navigation's beforeRemove so every way of leaving goes through the same confirmation.
 */
export function useLeaveGuard(enabled: boolean, title: string, message: string) {
  const navigation = useNavigation();
  useEffect(() => navigation.addListener('beforeRemove', event => {
    if (!enabled) return;
    event.preventDefault();
    Alert.alert(title, message, [
      { text: '계속 작성', style: 'cancel' },
      { text: '나가기', style: 'destructive', onPress: () => navigation.dispatch(event.data.action) },
    ]);
  }), [navigation, enabled, title, message]);
}
