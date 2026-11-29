// Local demo entry only. The shipping app never imports this file.
import React from 'react';
import { registerRootComponent } from 'expo';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ProgressScreen from '../src/screens/ProgressScreen';
import ProgressDetailScreen from '../src/screens/ProgressDetailScreen';
import { api } from '../src/lib/api';
import type { ProgressHistory, ProgressDetail } from '../shared/contracts';
import type { RootStackParams } from '../src/navigation';

async function readDemo<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error('시연용 기록을 불러오지 못했어요.');
  return response.json();
}
api.progressHistory = signal => readDemo<ProgressHistory>('/demo-api/progress', signal);
api.progressRecord = (id, signal) => readDemo<ProgressDetail>(`/demo-api/progress/${encodeURIComponent(id)}`, signal);
const Stack = createNativeStackNavigator<RootStackParams>();
function Preview() { return <SafeAreaProvider><View style={{ flex: 1, backgroundColor: '#222222' }}>
  <Text style={{ color: '#FFE250', padding: 8, textAlign: 'center', fontSize: 11 }}>시연용 예시 데이터 · 로컬 더미 DB에서 불러옴</Text>
  <NavigationContainer theme={DarkTheme}><Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="Main" component={ProgressScreen} /><Stack.Screen name="ProgressDetail" component={ProgressDetailScreen} />
  </Stack.Navigator></NavigationContainer>
</View></SafeAreaProvider>; }
registerRootComponent(Preview);
