import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Body, Button, ErrorNotice, Header, Screen, colors, Text, type } from '../components/ui';
import { WaitingStage } from '../components/WaitingStage';
import { useApp } from '../state/AppState';
import { useProgressRecords } from '../state/ProgressState';
import { api, ApiError } from '../lib/api';
import { delay } from '../lib/async';
import { RetryLaterError, runAnalysis } from '../lib/analysis-run';
import { useTask } from '../lib/useTask';
import { usePhotoReplace, useStartAnalysis } from '../state/useStartAnalysis';
import type { RootStackParams } from '../navigation';

/** Real analysis phases reported by runAnalysis (onPhase 0..3; 3 = done). */
const ANALYZE_STEPS = ['사진과 자세 확인', '부위별 특징 비교', '나의 운동 방향 정리'] as const;
const MODE_UNKNOWN = '이전 분석 방식을 확인하지 못했어요. 분석을 다시 시작해주세요.';

export default function AnalyzeScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'Analyze'>) {
  const app = useApp(); const task = useTask(); const startFresh = useStartAnalysis(task.run); const replacePhotos = usePhotoReplace(task.run); const retryAt = useRef(0); const [stage, setStage] = useState(0); const [notice, setNotice] = useState<string | null>(null);
  // 'resume' (entering, coming back, manual retry) reuses a finished or running analysis; 'force' re-runs on purpose.
  const progressRecords = useProgressRecords();
  const execute = (mode: 'resume' | 'force' = 'resume') => void task.run(async signal => {
    const draft = app.draft; if (!draft) throw new Error('홈에서 분석을 시작해주세요.');
    // A 429 earlier asked for a pause: honor it before starting again (R5).
    const pause = retryAt.current - Date.now();
    if (pause > 0) { setNotice(`${Math.ceil(pause / 1000)}초 후 다시 시도할게요.`); await delay(pause, signal); }
    // The analysis mode could not be restored (R6): do not guess, ask for a fresh start.
    if (draft.modeUnknown) throw new Error(MODE_UNKNOWN);
    const config = await api.config(signal);
    setStage(0); setNotice(null);
    // Save intent before a write: a lost response must resume this screen rather
    // than return to the optional Inbody form while a server job is running.
    await app.updateDraft({ started: true });
    const id = draft.sessionId; const pod = config.photo_pipeline === 'pod';
    const result = await runAnalysis({
      quick: draft.mode === 'quick',
      // Returns this attempt's job ids (R10) so an older attempt's DONE is never adopted.
      async kickOff(force) {
        if (pod) {
          if (!force) {
            const { items } = await api.jobs(id, signal);
            const latest = new Map(items.map(job => [job.kind, job]));
            const running = (kind: string) => { const job = latest.get(kind as never); return job && ['PENDING', 'PROCESSING'].includes(job.status) ? job.job_id : null; };
            if (running('VLM_PART') || running('VLM_OVERALL')) return { partJobId: running('VLM_PART'), overallJobId: running('VLM_OVERALL') };
          }
          if (!draft.reference || !draft.user) throw new ApiError(422, 'PHOTOS_UNAVAILABLE', '기기에 원본 사진이 없어요. 사진을 다시 등록해주세요.');
          const upload = await api.pod(id, draft.reference, draft.user, draft.mode, signal);
          return { partJobId: upload?.jobs?.VLM_PART ?? null, overallJobId: upload?.jobs?.VLM_OVERALL ?? null };
        }
        const started = await api.start(id, draft.mode, signal, force);
        return { partJobId: started.part_job_id, overallJobId: started.overall_job_id };
      },
      job: jobId => api.job(jobId, signal),
      pod,
      progress: () => api.progress(id, signal),
      result: () => api.analysis(id, signal).catch(error => { if (error instanceof ApiError && error.status === 404) return null; throw error; }),
      // 409 while segmentation runs is a wait; a FAILED segmentation would wait forever, so stop there.
      checkBlocked: draft.mode === 'full' && !pod ? async () => {
        const { items } = await api.jobs(id, signal).catch(() => ({ items: [] }));
        const latest = new Map(items.map(job => [job.kind, job]));
        if ((['SEG_REFERENCE', 'SEG_USER'] as const).some(kind => latest.get(kind)?.status === 'FAILED')) throw new Error('사진에서 비교할 부위를 찾지 못했어요. 사진을 다시 선택해주세요.');
      } : undefined,
      partFailure: pod ? async () => {
        const jobId = (await api.jobs(id, signal).catch(() => ({ items: [] }))).items.filter(j => j.kind === 'VLM_PART').at(-1)?.job_id;
        const message = (jobId ? await api.job(jobId, signal).then(j => j.error, () => null) : null) || '부위 분석에 실패했어요. 다시 촬영해주세요.';
        return message.includes('팟이 재시작') || message.includes('분석은 사라졌습니다') ? 'restart' : new Error(message);
      } : undefined,
      wait: ms => delay(ms, signal),
      now: Date.now,
      aborted: () => signal.aborted,
      onPhase: setStage,
      onNotice: setNotice,
    }, mode).catch(error => { if (error instanceof RetryLaterError) retryAt.current = Date.now() + error.retryAfterMs; throw error; });
    // The result is in hand: show it now; routine/today catch up in the background (R3).
    app.adoptAnalysis(result);
    await progressRecords.save(result, draft);
    setStage(3); void app.refresh(); await delay(400, signal);
    navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'Analysis' } }] });
  });
  // Leaving the analysis (header or hardware back) goes Home, not back to the optional Inbody form.
  useEffect(() => navigation.addListener('beforeRemove', event => {
    if (event.data.action.type !== 'GO_BACK' && event.data.action.type !== 'POP') return;
    event.preventDefault();
    navigation.navigate('Main', { screen: 'Home' });
  }), [navigation]);
  const onEnter = useEffectEvent((mode: 'resume' | 'force' = 'resume') => execute(mode));
  useEffect(() => {
    onEnter(route.params?.force ? 'force' : 'resume');
    const listener = AppState.addEventListener('change', state => { if (state === 'active') onEnter(); });
    return () => listener.remove();
  }, [route.params?.force]);
  return <Screen footer={<Button variant="secondary" title="홈에서 기다리기" onPress={() => navigation.popToTop()} />} header={<Header title="분석 중" back={() => navigation.goBack()} />}>
    <View style={{ gap: 8 }}>
      <Text style={[type('caption', 'bold'), { color: colors.accent }]}>나만의 방향을 찾는 중</Text>
      <Text accessibilityRole="header" style={[type('heading1', 'bold'), { color: colors.ink }]}>변화의 출발점을{'\n'}살펴보고 있어요</Text>
      <Text style={[type('body2'), { color: colors.muted }]}>홈으로 이동해도 서버의 분석은 계속 진행돼요.</Text>
    </View>
    <WaitingStage steps={ANALYZE_STEPS} current={stage} />
    {notice && !task.error && <Body muted>{notice}</Body>}
    <ErrorNotice message={task.error} />
    {task.error === MODE_UNKNOWN ? <Button title="새로 분석 시작" onPress={() => startFresh(true)} />
      : task.error && <><Button title="분석 다시 시도" onPress={() => execute('resume')} /><Button secondary title="사진 바꾸기" onPress={replacePhotos} /></>}
    <Text style={[type('caption'), { color: colors.subtle, textAlign: 'center' }]}>단계는 서버의 실제 처리 순서예요.{'\n'}네트워크와 사진에 따라 몇 분 정도 걸릴 수 있어요.</Text>
  </Screen>;
}
