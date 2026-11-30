// Local demo entry only. The shipping app never imports this file.
import React from 'react';
import { registerRootComponent } from 'expo';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ProgressScreen from '../src/screens/ProgressScreen';
import ProgressDetailScreen from '../src/screens/ProgressDetailScreen';
import type { RootStackParams } from '../src/navigation';

const Stack = createNativeStackNavigator<RootStackParams>();
function Preview() { return <SafeAreaProvider><View style={{ flex: 1, backgroundColor: '#222222' }}>
  <NavigationContainer theme={DarkTheme}><Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="Main" component={ProgressScreen} /><Stack.Screen name="ProgressDetail" component={ProgressDetailScreen} />
  </Stack.Navigator></NavigationContainer>
</View></SafeAreaProvider>; }
registerRootComponent(Preview);
