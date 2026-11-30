import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { NavigatorScreenParams } from '@react-navigation/native';
export type MainTabParams = { Home: undefined; Analysis: undefined; Routine: undefined; Profile: undefined };
export type RootStackParams = {
  Main: NavigatorScreenParams<MainTabParams> | undefined;
  /** replace: same-session photo replacement target; notice: shown on top (e.g. the reference must be picked again) */
  Intake: { replace?: 'reference' | 'user'; notice?: string } | undefined;
  Inbody: undefined;
  Analyze: { force?: boolean } | undefined;
  RoutineSetup: undefined;
  /** 루틴 DAY 상세 (시안 2): day_order of the current routine */
  RoutineDay: { dayOrder: number };
  Workout: undefined;
  Coach: undefined;
  History: undefined;
  Progress: undefined;
  ProgressDetail: { recordId: string };
  RoutineVersion: { version: import('../shared/contracts').RoutineVersion };
};
export type RootNavigation = NativeStackNavigationProp<RootStackParams>;
