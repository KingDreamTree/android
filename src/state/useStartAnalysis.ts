import { useNavigation } from '@react-navigation/native';
import { useApp } from './AppState';
import type { RootNavigation } from '../navigation';

/** Home's "체형 분석 시작" flow: resume the current step, or start a new session (fresh=true). */
export function useStartAnalysis(run: (task: (signal: AbortSignal) => Promise<void>) => Promise<unknown>) {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  return (fresh = false) => void run(async () => {
    const draft = await app.begin(fresh);
    nav.navigate(!fresh && draft.started ? 'Analyze' : !fresh && draft.uploaded ? 'Inbody' : 'Intake');
  });
}
