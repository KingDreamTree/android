import React, { useEffect, useEffectEvent, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Body, Button, Card, ErrorNotice, Header, Label, Progress, Screen, Title, colors } from '../components/ui';
import { useApp } from '../state/AppState';
import { api, ApiError } from '../lib/api';
import { poll, delay } from '../lib/async';
import { useTask } from '../lib/useTask';
import type { RootStackParams } from '../navigation';

export default function AnalyzeScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'Analyze'>) {
  const app = useApp(); const task = useTask(); const [stage, setStage] = useState(0);
  const execute = (force = false) => void task.run(async signal => {
    const draft = app.draft; if (!draft) throw new Error('홈에서 분석을 시작해주세요.');
    const config = await api.config(signal);
    const old = await api.analysis(draft.sessionId, signal).catch(error => { if (error instanceof ApiError && error.status === 404) return null; throw error; });
    if (old?.overall?.status === 'DONE' && !force) { await app.refresh(); if (!signal.aborted) navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'Analysis' } }] }); return; }
    setStage(0);
    // Save intent before a write: a lost response must resume this screen rather
    // than return to the optional Inbody form while a server job is running.
    await app.updateDraft({ started: true });
    if (config.photo_pipeline === 'pod') {
      const { items } = await api.jobs(draft.sessionId, signal);
      const latest = new Map(items.map(job => [job.kind, job]));
      const running = [...latest.values()].some(j => ['VLM_PART', 'VLM_OVERALL'].includes(j.kind) && ['PENDING', 'PROCESSING'].includes(j.status));
      if (!running) {
        if (!draft.reference || !draft.user) throw new Error('기기에 원본 사진이 없어요. 사진을 다시 등록해주세요.');
        await api.pod(draft.sessionId, draft.reference, draft.user, draft.mode, signal);
      }
    } else {
      if (draft.mode === 'full') {
        await poll(() => api.jobs(draft.sessionId, signal), ({ items }) => {
          const latest = new Map(items.map(job => [job.kind, job]));
          const jobs = ['SEG_REFERENCE', 'SEG_USER'].map(kind => latest.get(kind));
          if (jobs.some(job => job?.status === 'FAILED')) throw new Error('사진에서 비교할 부위를 찾지 못했어요. 사진을 다시 선택해주세요.');
          return jobs.every(job => job?.status === 'DONE');
        }, { signal });
      }
      await api.start(draft.sessionId, draft.mode, signal, force);
    }
    setStage(1);
    await poll(() => api.progress(draft.sessionId, signal), progress => {
      if (progress.part.status === 'FAILED' || progress.overall.status === 'FAILED' || progress.part.failed > 0) throw new Error('분석을 마치지 못했어요. 다시 시도할 수 있어요.');
      if (progress.part.status === 'DONE') setStage(2);
      return progress.overall.status === 'DONE';
    }, { signal, timeout: 480_000 });
    setStage(3); await app.refresh(); await delay(400, signal);
    navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'Analysis' } }] });
  });
  const onEnter = useEffectEvent((force = false) => execute(force));
  useEffect(() => {
    onEnter(route.params?.force);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') onEnter(); });
    return () => listener.remove();
  }, [route.params?.force]);
  return <Screen footer={<Button secondary title="홈에서 기다리기" onPress={() => navigation.popToTop()} />}>
    <Header title="분석 중" back={() => navigation.goBack()} /><Badge>나만의 방향을 찾는 중</Badge>
    <Title sub="사진과 체형 정보를 꼼꼼히 살펴보고 있어요. 홈으로 이동해도 서버의 분석은 계속 진행돼요.">변화의 출발점을{ '\n' }살펴보고 있어요.</Title>
    <View style={{ alignItems: 'center', paddingVertical: 35 }}><View style={{ padding: 35, borderRadius: 80, backgroundColor: '#333333', borderWidth: 1, borderColor: '#555555' }}><Ionicons name="body-outline" size={80} color={colors.accent} /></View></View>
    <Label>분석 진행</Label><Progress value={[12, 42, 76, 100][stage]} />
    <Card>{['사진과 자세 확인', '부위별 특징 비교', '나의 운동 방향 정리'].map((text, index) => <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Ionicons name={stage > index ? 'checkmark-circle' : stage === index ? 'ellipse' : 'ellipse-outline'} color={stage >= index ? colors.accent : '#707070'} size={22} /><Text style={{ fontSize: 15, color: stage >= index ? colors.ink : colors.muted }}>{text}</Text></View>)}</Card>
    <ErrorNotice message={task.error} />
    {task.error && <><Button title="분석 다시 시도" onPress={() => execute(true)} /><Button secondary title="사진 다시 선택" onPress={() => navigation.replace('Intake')} /></>}
    <Body muted style={{ textAlign: 'center', fontSize: 12 }}>진행 표시는 처리 단계를 나타내요.{ '\n' }네트워크와 사진에 따라 몇 분 정도 걸릴 수 있어요.</Body>
  </Screen>;
}
