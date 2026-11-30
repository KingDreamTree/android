import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { NavigatorScreenParams } from '@react-navigation/native';
export type MainTabParams = { Home: undefined; Analysis: undefined; Routine: undefined; Profile: undefined };
export type RootStackParams = {
  Main: NavigatorScreenParams<MainTabParams> | undefined;
  Intake: undefined;
  Capture: { kind: 'reference' | 'user' };
  Inbody: undefined;
  Analyze: { force?: boolean } | undefined;
  RoutineSetup: undefined;
  Workout: undefined;
  Coach: undefined;
  History: undefined;
  Progress: undefined;
  ProgressDetail: { recordId: string };
  RoutineVersion: { version: import('../shared/contracts').RoutineVersion };
};
export type RootNavigation = NativeStackNavigationProp<RootStackParams>;
