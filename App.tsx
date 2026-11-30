import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/state/AppState';
import { ProgressProvider } from './src/state/ProgressState';
import { useFonts } from 'expo-font';
import { colors, fontAssets, type } from './src/components/ui';
import { OfflineBanner } from './src/components/OfflineBanner';
import type { MainTabParams, RootStackParams } from './src/navigation';
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import IntakeScreen from './src/screens/IntakeScreen';
import InbodyScreen from './src/screens/InbodyScreen';
import AnalyzeScreen from './src/screens/AnalyzeScreen';
import AnalysisScreen from './src/screens/AnalysisScreen';
import RoutineScreen from './src/screens/RoutineScreen';
import RoutineSetupScreen from './src/screens/RoutineSetupScreen';
import WorkoutScreen from './src/screens/WorkoutScreen';
import CoachScreen from './src/screens/CoachScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import RoutineVersionScreen from './src/screens/RoutineVersionScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import ProgressDetailScreen from './src/screens/ProgressDetailScreen';

const Stack = createNativeStackNavigator<RootStackParams>();
const Tab = createBottomTabNavigator<MainTabParams>();
const icons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = { Home: 'home-outline', Analysis: 'scan-outline', Routine: 'barbell-outline', Profile: 'person-outline' };
function Tabs() {
  const insets = useSafeAreaInsets();
  return <Tab.Navigator screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { ...type('caption', 'medium'), lineHeight: undefined }, tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line, paddingTop: 8, height: 60 + Math.max(insets.bottom, 10), paddingBottom: Math.max(insets.bottom, 10) }, tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name]} color={color} size={size} /> })}>
    <Tab.Screen name="Home" component={HomeScreen} options={{ title: '홈' }} /><Tab.Screen name="Analysis" component={AnalysisScreen} options={{ title: '분석' }} /><Tab.Screen name="Routine" component={RoutineScreen} options={{ title: '루틴' }} /><Tab.Screen name="Profile" component={ProfileScreen} options={{ title: '마이' }} />
  </Tab.Navigator>;
}
function Navigation() {
  const app = useApp();
  // A font that fails to load falls back to the system font; never block the app on it.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  if (!app.ready || (!fontsLoaded && !fontError)) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}><ActivityIndicator color={colors.accent} /></View>;
  return <><StatusBar style="light" /><NavigationContainer theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, primary: colors.accent, background: colors.bg } }}>
    {!app.signedIn ? <LoginScreen /> : <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
      <Stack.Screen name="Main" component={Tabs} /><Stack.Screen name="Intake" component={IntakeScreen} /><Stack.Screen name="Inbody" component={InbodyScreen} /><Stack.Screen name="Analyze" component={AnalyzeScreen} /><Stack.Screen name="RoutineSetup" component={RoutineSetupScreen} /><Stack.Screen name="Workout" component={WorkoutScreen} /><Stack.Screen name="Coach" component={CoachScreen} /><Stack.Screen name="History" component={HistoryScreen} /><Stack.Screen name="RoutineVersion" component={RoutineVersionScreen} />
      <Stack.Screen name="Progress" component={ProgressScreen} /><Stack.Screen name="ProgressDetail" component={ProgressDetailScreen} />
    </Stack.Navigator>}
  </NavigationContainer><OfflineBanner /></>;
}
export default function App() { return <SafeAreaProvider><AppProvider><ProgressProvider><Navigation /></ProgressProvider></AppProvider></SafeAreaProvider>; }
