import React from 'react';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { spring } from './src/theme/motion';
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
import { DialogHost } from './src/components/dialog';
import { useOffline } from './src/state/network';
import { cameBackOnline } from './src/lib/network-view';
import BrandIntro from './src/components/BrandIntro';
import { SYNC_WAIT_MS, contentReady as launchReady } from './src/lib/launch-gate';
import { OnboardingProvider, useOnboarding } from './src/state/OnboardingState';
import OnboardingScreen from './src/screens/OnboardingScreen';
import type { MainTabParams, RootStackParams } from './src/navigation';
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import IntakeScreen from './src/screens/IntakeScreen';
import InbodyScreen from './src/screens/InbodyScreen';
import AnalyzeScreen from './src/screens/AnalyzeScreen';
import AnalysisScreen from './src/screens/AnalysisScreen';
import RoutineScreen from './src/screens/RoutineScreen';
import RoutineSetupScreen from './src/screens/RoutineSetupScreen';
import RoutineDayScreen from './src/screens/RoutineDayScreen';
import WorkoutScreen from './src/screens/WorkoutScreen';
import CoachScreen from './src/screens/CoachScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import RoutineVersionScreen from './src/screens/RoutineVersionScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import ProgressDetailScreen from './src/screens/ProgressDetailScreen';

// The splash is held from index.ts (src/boot/splash.ts) and hidden on the intro's first layout.
/** Never leave the native splash over a stuck font load. */
const SPLASH_FAILSAFE_MS = 3000;

const Stack = createNativeStackNavigator<RootStackParams>();
const Tab = createBottomTabNavigator<MainTabParams>();
type IconName = React.ComponentProps<typeof Ionicons>['name'];
/** [inactive outline, active filled] */
const icons: Record<string, [IconName, IconName]> = { Home: ['home-outline', 'home'], Analysis: ['scan-outline', 'scan'], Routine: ['barbell-outline', 'barbell'], Profile: ['person-outline', 'person'] };
/** Active tab: filled icon with a yellow indicator that springs in above it; inactive: outline in Gray 400. */
function TabIcon({ name, focused, color, size }: { name: string; focused: boolean; color: string; size: number }) {
  const on = useSharedValue(focused ? 1 : 0);
  React.useEffect(() => { on.value = withSpring(focused ? 1 : 0, spring.snappy); }, [focused, on]);
  const bar = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scaleX: 0.3 + 0.7 * on.value }] }));
  return <View style={{ alignItems: 'center' }}>
    <Animated.View style={[{ position: 'absolute', top: -9, width: 20, height: 3, borderRadius: 2, backgroundColor: colors.accent }, bar]} />
    <Ionicons name={icons[name][focused ? 1 : 0]} color={color} size={size} />
  </View>;
}
function Tabs() {
  const insets = useSafeAreaInsets();
  return <Tab.Navigator screenOptions={({ route }) => ({ headerShown: false, animation: 'fade', tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted, tabBarLabelStyle: { ...type('caption', 'medium'), lineHeight: undefined }, tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line, paddingTop: 8, height: 60 + Math.max(insets.bottom, 10), paddingBottom: Math.max(insets.bottom, 10) }, tabBarIcon: ({ color, size, focused }) => <TabIcon name={route.name} focused={focused} color={color} size={size} /> })}>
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
/**
 * Launch: native splash → BrandIntro (same first frame) → onboarding (first run) / login / main tabs.
 * The splash is held only for local work (fonts, the onboarding flag); the stored-login check runs during the intro.
 */
function Navigation() {
  const app = useApp(); const onboarding = useOnboarding();
  // A font that fails to load falls back to the system font; never block the app on it.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [introPlayed, setIntroPlayed] = React.useState(false);
  const [introGone, setIntroGone] = React.useState(false);
  // After the intro, wait a little for the first data sync so Home opens settled (lib/launch-gate.ts).
  const [syncWaitOver, setSyncWaitOver] = React.useState(false);
  React.useEffect(() => {
    if (!introPlayed) return;
    const timer = setTimeout(() => setSyncWaitOver(true), SYNC_WAIT_MS);
    return () => clearTimeout(timer);
  }, [introPlayed]);
  // Latched: once the content is up it stays (a later sign-in starts a new sync, but must not unmount the app).
  const [opened, setOpened] = React.useState(false);
  const gateOpen = launchReady({ ready: app.ready, introPlayed, signedIn: app.signedIn, onboardingSeen: onboarding.seen, synced: app.synced, syncWaitOver });
  React.useEffect(() => { if (gateOpen) setOpened(true); }, [gateOpen]);
  // "온보딩 다시 보기" (rehearsal) replays the full brand intro, as on a first launch.
  React.useEffect(() => { if (onboarding.replay > 0) { setIntroPlayed(false); setIntroGone(false); setSyncWaitOver(false); setOpened(false); } }, [onboarding.replay]);
  const hidden = React.useRef(false);
  const hideSplash = React.useCallback(() => {
    if (hidden.current) return;
    hidden.current = true;
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  // Failsafe (Codex R10): after 3s stop waiting for local reads too — render with the system font / default
  // (returning-user) onboarding flag rather than an empty background under a hidden splash.
  const [bootExpired, setBootExpired] = React.useState(false);
  React.useEffect(() => { const timer = setTimeout(() => { setBootExpired(true); hideSplash(); }, SPLASH_FAILSAFE_MS); return () => clearTimeout(timer); }, [hideSplash]);
  // Local reads first (fast): the native splash stays up meanwhile.
  if (((!fontsLoaded && !fontError) || !onboarding.loaded) && !bootExpired) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  const contentReady = opened || gateOpen;
  return <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <StatusBar style="light" />
    {contentReady && (!onboarding.seen
      ? <Animated.View key="onboarding" entering={FadeIn.duration(240)} style={{ flex: 1 }}><OnboardingScreen /></Animated.View>
      : <Animated.View key="app" entering={FadeIn.duration(240)} style={{ flex: 1 }}><MainNavigation /></Animated.View>)}
    <DialogHost />
    {!introGone && <BrandIntro key={onboarding.replay} mode={onboarding.seenAtLaunch ? 'short' : 'full'} leaving={contentReady} onLayout={hideSplash} onFinished={() => setIntroPlayed(true)} onHidden={() => setIntroGone(true)} />}
  </View>;
}
function MainNavigation() {
  const app = useApp();
  // Back online after an outage: refresh once (the same refresh pull-to-refresh runs).
  const offline = useOffline();
  const wasOffline = React.useRef<boolean | null>(null);
  React.useEffect(() => {
    if (cameBackOnline(wasOffline.current, offline) && app.signedIn) void app.refresh();
    wasOffline.current = offline;
  }, [offline, app.signedIn, app.refresh]);
  return <NavigationContainer theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, primary: colors.accent, background: colors.bg } }}>
    {!app.signedIn ? <LoginScreen /> : <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="Main" component={Tabs} /><Stack.Screen name="Intake" component={IntakeScreen} /><Stack.Screen name="Inbody" component={InbodyScreen} /><Stack.Screen name="Analyze" component={AnalyzeScreen} options={fade} /><Stack.Screen name="RoutineSetup" component={RoutineSetupScreen} /><Stack.Screen name="RoutineDay" component={RoutineDayScreen} /><Stack.Screen name="Workout" component={WorkoutScreen} options={fromBottom} /><Stack.Screen name="Coach" component={CoachScreen} options={fromBottom} /><Stack.Screen name="History" component={HistoryScreen} options={record} /><Stack.Screen name="RoutineVersion" component={RoutineVersionScreen} options={record} />
      <Stack.Screen name="Progress" component={ProgressScreen} options={record} /><Stack.Screen name="ProgressDetail" component={ProgressDetailScreen} options={record} />
    </Stack.Navigator>}
  </NavigationContainer>;
}
export default function App() { return <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}><SafeAreaProvider><OnboardingProvider><AppProvider><ProgressProvider><Navigation /></ProgressProvider></AppProvider></OnboardingProvider></SafeAreaProvider></GestureHandlerRootView>; }
