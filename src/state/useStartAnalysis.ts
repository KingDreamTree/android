
import { useNavigation } from '@react-navigation/native';
import { useApp } from './AppState';
import type { RootNavigation } from '../navigation';
import { measureOptions } from '../lib/remeasure';
import { dialog } from '../components/dialog';

type Run = (task: (signal: AbortSignal) => Promise<void>) => Promise<unknown>;
export const REFERENCE_PICK_AGAIN = '이전 목표 사진을 불러오지 못했어요. 목표(레퍼런스) 사진을 다시 골라주세요.';

/** Home's "체형 분석 시작" flow: resume the current step, or start a new session (fresh=true). */
export function useStartAnalysis(run: Run) {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  return (fresh = false) => void run(async () => {
    const draft = await app.begin(fresh);
    nav.navigate(!fresh && draft.started ? 'Analyze' : !fresh && draft.uploaded ? 'Inbody' : 'Intake');
  });
}

/**
 * "새로 측정하기": the current session is archived (history keeps it) and a new one starts.
 * Default keeps the same goal (reference); "목표도 바꾸기" picks a new one.
 */
export function useNewMeasurement(run: Run, copy: { title: string; message: string } = { title: '새로 측정할까요?', message: '지금 기록은 보관되고 새 측정을 시작해요. 같은 목표 사진으로 현재 사진만 고르면 돼요.' }) {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  const go = (keepReference: boolean) => void run(async () => {
    const { reference } = await app.startNewMeasurement(keepReference);
    nav.navigate('Intake', keepReference && reference === 'pick' ? { notice: REFERENCE_PICK_AGAIN } : undefined);
  });
  return () => dialog.alert(copy.title, copy.message, [
    { text: '취소', style: 'cancel' },
    { text: '목표도 바꾸기', onPress: () => go(false) },
    { text: '같은 목표로 측정', onPress: () => go(true) },
  ]);
}

/** After all 4 cycles: measure the changed body (same flow as a new measurement). */
export function useReanalyze(run: Run) {
  return useNewMeasurement(run, { title: '변화된 몸을 다시 분석할까요?', message: '지금까지의 분석과 루틴은 보관되고 새 측정을 시작해요. 같은 목표 사진으로 현재 사진만 고르면 돼요.' });
}

/**
 * "사진 바꾸기" (same session, before a routine): the server replaces the photo and drops the old analysis,
 * the inbody stays. The old result is cleared on screen right away.
 */
export function usePhotoReplace(run: Run) {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  const go = (target: 'reference' | 'user') => void run(async () => {
    await app.prepareReplace();
    nav.navigate('Intake', { replace: target });
  });
  return () => dialog.alert('어떤 사진을 바꿀까요?', '기존 분석 결과가 지워지고 다시 분석해요. 인바디 정보는 그대로 유지돼요.', [
    { text: '취소', style: 'cancel' },
    { text: '목표 사진', onPress: () => go('reference') },
    { text: '현재 사진', onPress: () => go('user') },
  ]);
}

/** Which re-upload entry points apply to the current state (see measureOptions). */
export function useMeasureOptions() {
  const app = useApp(); const steps = app.session?.steps;
  return measureOptions({
    hasSession: Boolean(app.session), hasRoutine: Boolean(app.routine), analysisDone: Boolean(app.analysis),
    analysisFailed: steps?.analysis.overall_status === 'FAILED',
    photosUploaded: Boolean(steps?.reference_photo.uploaded && steps?.user_photo.uploaded),
  });
}
