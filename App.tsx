import React from 'react';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import Animated, { FadeIn } from 'react-native-reanimated';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/state/AppState';
import { ProgressProvider } from './src/state/ProgressState';
import { useFonts } from 'expo-font';
import { colors, fontAssets, type } from './src/components/ui';
import { OfflineBanner } from './src/components/OfflineBanner';
import BootScreen from './src/components/BootScreen';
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

// Keep the native splash up until the first real frame (fonts + root layout). Called once, at module load.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);
/** Never leave the native splash over a stuck font load. */
const SPLASH_FAILSAFE_MS = 3000;

const Stack = createNativeStackNavigator<RootStackParams>();
const Tab = createBottomTabNavigator<MainTabParams>();
const icons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = { Home: 'home-outline', Analysis: 'scan-outline', Routine: 'barbell-outline', Profile: 'person-outline' };
function Tabs() {
  const insets = useSafeAreaInsets();
  return <Tab.Navigator screenOptions={({ route }) => ({ headerShown: false, animation: 'fade', tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { ...type('caption', 'medium'), lineHeight: undefined }, tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line, paddingTop: 8, height: 60 + Math.max(insets.bottom, 10), paddingBottom: Math.max(insets.bottom, 10) }, tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name]} color={color} size={size} /> })}>
    <Tab.Screen name="Home" component={HomeScreen} options={{ title: '홈' }} /><Tab.Screen name="Analysis" component={AnalysisScreen} options={{ title: '분석' }} /><Tab.Screen name="Routine" component={RoutineScreen} options={{ title: '루틴' }} /><Tab.Screen name="Profile" component={ProfileScreen} options={{ title: '마이' }} />
  </Tab.Navigator>;
}
/**
 * Screen transitions (design-system/README.md §화면 전환). Android ignores animationDuration, so only the type is set.
 * - push forward in a flow: slide_from_right (Intake, Inbody, RoutineSetup)
 * - a state change of the same task (analysis running): fade
 * - focused full-screen tasks the user returns from: slide_from_bottom (Workout, Coach)
 * - records / history: platform default (Material fade-through on Android 14+)
 */
const stackOptions: NativeStackNavigationOptions = { headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' };
const fade: NativeStackNavigationOptions = { animation: 'fade' };
const fromBottom: NativeStackNavigationOptions = { animation: 'slide_from_bottom' };
const record: NativeStackNavigationOptions = { animation: 'default' };
function Navigation() {
  const app = useApp();
  // A font that fails to load falls back to the system font; never block the app on it.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const hidden = React.useRef(false);
  const hideSplash = React.useCallback(() => {
    if (hidden.current) return;
    hidden.current = true;
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  React.useEffect(() => { const timer = setTimeout(hideSplash, SPLASH_FAILSAFE_MS); return () => clearTimeout(timer); }, [hideSplash]);
  // Fonts first (local, fast): the native splash stays up meanwhile.
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  // The stored login is checked over the network: hand off to an identical-looking boot view instead of holding the splash.
  if (!app.ready) return <><StatusBar style="light" /><BootScreen onLayout={hideSplash} /></>;
  return <Animated.View entering={FadeIn.duration(240)} onLayout={hideSplash} style={{ flex: 1, backgroundColor: colors.bg }}><StatusBar style="light" /><NavigationContainer theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, primary: colors.accent, background: colors.bg } }}>
    {!app.signedIn ? <LoginScreen /> : <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" component={Tabs} /><Stack.Screen name="Intake" component={IntakeScreen} /><Stack.Screen name="Inbody" component={InbodyScreen} /><Stack.Screen name="Analyze" component={AnalyzeScreen} options={fade} /><Stack.Screen name="RoutineSetup" component={RoutineSetupScreen} /><Stack.Screen name="Workout" component={WorkoutScreen} options={fromBottom} /><Stack.Screen name="Coach" component={CoachScreen} options={fromBottom} /><Stack.Screen name="History" component={HistoryScreen} options={record} /><Stack.Screen name="RoutineVersion" component={RoutineVersionScreen} options={record} />
      <Stack.Screen name="Progress" component={ProgressScreen} options={record} /><Stack.Screen name="ProgressDetail" component={ProgressDetailScreen} options={record} />
    </Stack.Navigator>}
  </NavigationContainer><OfflineBanner /></Animated.View>;
}
export default function App() { return <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}><SafeAreaProvider><AppProvider><ProgressProvider><Navigation /></ProgressProvider></AppProvider></SafeAreaProvider></GestureHandlerRootView>; }
