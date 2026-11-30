import { useEffect } from 'react';

import { useNavigation } from '@react-navigation/native';
import { dialog } from '../components/dialog';

/**
 * Asks before leaving a screen with unsaved input (header back, Android hardware back, swipe).
 * Uses React Navigation's beforeRemove so every way of leaving goes through the same confirmation.
 */
/** `stayLabel`: the cancel button in the caller's words ("계속 입력", "계속 운동"). */
export function useLeaveGuard(enabled: boolean, title: string, message: string, stayLabel = '계속하기') {
  const navigation = useNavigation();
  useEffect(() => navigation.addListener('beforeRemove', event => {
    if (!enabled) return;
    event.preventDefault();
    dialog.alert(title, message, [
      { text: stayLabel, style: 'cancel' },
      { text: '나가기', style: 'destructive', onPress: () => navigation.dispatch(event.data.action) },
    ]);
  }), [navigation, enabled, title, message, stayLabel]);
}
