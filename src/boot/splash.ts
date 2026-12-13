/**
 * Keep the native splash up until the brand intro has drawn its first (splash-identical) frame.
 * Imported first in index.ts so it runs before the rest of the bundle (App, navigation, screens) evaluates:
 * expo-splash-screen otherwise hides the splash as soon as the root view mounts.
 */
import * as SplashScreen from 'expo-splash-screen';
import { Platform } from 'react-native';

// Android's SplashScreenManager uses duration for its exit animator and ignores fade.
// Remove the native wordmark as the matching first intro frame takes over.
if (Platform.OS === 'android') SplashScreen.setOptions({ duration: 0 });
void SplashScreen.preventAutoHideAsync().catch(() => undefined);
