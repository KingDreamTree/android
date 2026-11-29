import { Alert } from 'react-native';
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

/** After all 4 cycles: measure the changed body with a fresh analysis (current one is archived, records stay). */
export function useReanalyze(run: (task: (signal: AbortSignal) => Promise<void>) => Promise<unknown>) {
  const start = useStartAnalysis(run);
  return () => Alert.alert('변화된 몸을 다시 분석할까요?', '지금까지의 분석과 루틴은 보관되고, 새 사진으로 다시 비교해요. 운동 기록은 그대로 남아요.', [
    { text: '취소', style: 'cancel' }, { text: '다시 분석하기', onPress: () => start(true) },
  ]);
}
