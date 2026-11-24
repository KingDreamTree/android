import React, { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, ErrorNotice, Field, Header, Label, Progress, Row, Screen, Title, colors } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { choosePhotos, removePhoto } from '../lib/photos';
import { poll } from '../lib/async';
import { useTask } from '../lib/useTask';
import type { InbodyDetail, InbodySegmentKey } from '../../shared/contracts';
import type { RootNavigation } from '../navigation';

const fields = [
  ['height', '키 (cm)'], ['weight', '체중 (kg)'], ['age', '나이'], ['skeletal_muscle_mass', '골격근량 (kg)'],
  ['body_fat_mass', '체지방량 (kg)'], ['body_fat_percentage', '체지방률 (%)'], ['bmi', 'BMI'],
  ['bmr_kcal', '기초대사량 (kcal)'], ['fat_free_mass', '제지방량 (kg)'],
] as const;
const segments: [InbodySegmentKey, string][] = [['LEFT_ARM', '왼팔'], ['RIGHT_ARM', '오른팔'], ['TRUNK', '몸통'], ['LEFT_LEG', '왼다리'], ['RIGHT_LEG', '오른다리']];
function numberValue(value: string) {
  if (!value.trim()) return null;
  const n = Number(value.replace(',', '.')); if (!Number.isFinite(n) || n < 0) throw new Error('수치는 0 이상의 숫자로 입력해주세요.'); return n;
}

export default function InbodyScreen() {
  const app = useApp(); const task = useTask(); const nav = useNavigation<RootNavigation>();
  const [detail, setDetail] = useState<InbodyDetail | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [segmentValues, setSegmentValues] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState(false); const [status, setStatus] = useState('');
  const inbodyId = app.draft?.inbodyId; const { run } = task;
  const load = (result: InbodyDetail) => {
    setDetail(result); setValues(Object.fromEntries(Object.entries(result.fields).map(([k, v]) => [k, v == null ? '' : String(v)])));
    setSegmentValues(Object.fromEntries(result.segments.flatMap(seg => [['lean_mass', seg.lean_mass], ['fat_mass', seg.fat_mass]].map(([key, val]) => [`${seg.segment}.${key}`, val == null ? '' : String(val)]))));
  };
  useEffect(() => {
    if (inbodyId) void run(async signal => {
      const result = await poll(() => api.inbody(inbodyId, signal), d => d.status !== 'PENDING', { signal });
      if (!signal.aborted) load(result);
    });
  }, [inbodyId, run]);
  const upload = () => void task.run(async signal => {
    if (!app.draft) throw new Error('먼저 사진 두 장을 등록해주세요.');
    const files = await choosePhotos(true, app.config?.inbody_max_files ?? 5); if (!files.length) return;
    try {
      setStatus('결과지에서 수치를 읽고 있어요.');
      setDetail(null); setValues({}); setSegmentValues({});
      // Replacing an optional result must not silently leave an older DONE row in use.
      const previous = await api.inbodies(app.draft.sessionId);
      for (const row of previous) await api.deleteInbody(row.inbody_id);
      await app.updateDraft({ inbodyId: undefined });
      const result = await api.uploadInbody(app.draft.sessionId, files, signal);
      await app.updateDraft({ inbodyId: result.inbody_id });
      const parsed = await poll(() => api.inbody(result.inbody_id, signal), d => {
        if (d.status === 'FAILED') { load(d); throw new Error('일부 수치를 읽지 못했어요. 직접 수정하거나 건너뛸 수 있어요.'); }
        return d.status === 'DONE';
      }, { signal, timeout: 240_000 });
      load(parsed);
    } finally { await Promise.all(files.map(f => removePhoto(f.uri))); if (!signal.aborted) setStatus(''); }
  });
  const proceed = (skip: boolean) => void task.run(async () => {
    if (!app.draft) return;
    if (skip) {
      for (const row of await api.inbodies(app.draft.sessionId)) await api.deleteInbody(row.inbody_id);
      await app.updateDraft({ inbodyId: undefined });
    } else if (detail) {
      const patch: Record<string, unknown> = {};
      for (const [key] of fields) if (key in values) patch[key] = numberValue(values[key]);
      if ('gender' in values) patch.gender = values.gender || null;
      if ('measured_at' in values) patch.measured_at = values.measured_at || null;
      const segmentPatch = segments.map(([segment]) => ({ segment, lean_mass: numberValue(segmentValues[`${segment}.lean_mass`] || ''), fat_mass: numberValue(segmentValues[`${segment}.fat_mass`] || '') }));
      await api.patchInbody(detail.inbody_id, { fields: patch, segments: segmentPatch, verified: true });
    }
    nav.navigate('Analyze');
  });
  return <Screen footer={<><Button title={detail ? '수치 확인하고 분석하기' : '인바디 없이 분석하기'} busy={task.busy} onPress={() => proceed(!detail)} />{detail && <Button secondary title="이번에는 인바디 없이 진행" disabled={task.busy} onPress={() => proceed(true)} />}</>}>
    <Header title="인바디 정보" back={() => nav.goBack()} right={<Badge>3 / 3 · 선택</Badge>} /><Progress value={100} />
    <Label>인바디 입력 · 선택</Label><Title sub="인바디 결과지가 있다면 더 구체적인 운동 방향을 찾을 수 있어요. 없어도 괜찮아요.">숫자로 더 알아보는{ '\n' }나의 몸</Title>
    <Card><Body>결과지 전체가 선명하게 나오도록 선택해주세요. 여러 페이지는 한 번에 올릴 수 있어요.</Body><Button secondary title={detail ? '결과지 다시 선택' : '인바디 결과지 선택'} icon="document-text-outline" busy={task.busy} onPress={upload} />{status && <Body muted>{status}</Body>}</Card>
    <ErrorNotice message={task.error} retry={app.draft?.inbodyId ? () => void task.run(async signal => {
      const parsed = await poll(() => api.inbody(app.draft!.inbodyId!, signal), d => d.status !== 'PENDING', { signal });
      load(parsed);
    }) : undefined} />
    {detail && <>
      <Title sub="잘못 읽힌 수치는 직접 수정해주세요. 빈칸은 모르는 값으로 남겨둘 수 있어요.">읽어온 수치를 확인해요</Title>
      <Card><Text style={{ fontWeight: '700', color: colors.ink }}>성별</Text><Row>{[['MALE', '남성'], ['FEMALE', '여성']].map(([key, label]) => <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: values.gender === key }} onPress={() => setValues(v => ({ ...v, gender: v.gender === key ? '' : key }))} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: values.gender === key ? colors.accent : '#333333' }}><Text style={{ color: values.gender === key ? colors.onAccent : colors.ink }}>{label}</Text></Pressable>)}</Row>
        {fields.slice(0, expanded ? fields.length : 6).map(([key, label]) => <Field key={key} label={label} keyboardType="decimal-pad" value={values[key] || ''} onChangeText={value => setValues(v => ({ ...v, [key]: value }))} hint={detail.validation[key]?.message} />)}
        <Field label="측정일 (YYYY-MM-DD)" placeholder="2026-11-23" value={values.measured_at ?? detail.measured_at ?? ''} onChangeText={value => setValues(v => ({ ...v, measured_at: value }))} />
        <Button secondary title={expanded ? '간단히 보기' : 'BMI · 부위별 수치 더 보기'} onPress={() => setExpanded(!expanded)} />
      </Card>
      {expanded && segments.map(([key, label]) => <Card key={key}><Text style={{ fontWeight: '700', fontSize: 16, color: colors.ink }}>{label}</Text><Field label="근육량 (kg)" keyboardType="decimal-pad" value={segmentValues[`${key}.lean_mass`] || ''} onChangeText={v => setSegmentValues(s => ({ ...s, [`${key}.lean_mass`]: v }))} /><Field label="지방량 (kg)" keyboardType="decimal-pad" value={segmentValues[`${key}.fat_mass`] || ''} onChangeText={v => setSegmentValues(s => ({ ...s, [`${key}.fat_mass`]: v }))} /></Card>)}
      {Object.entries(detail.validation).filter(([key]) => !fields.some(([f]) => f === key)).map(([key, check]) => <Body key={key} style={{ color: colors.danger, fontSize: 13 }}>{check.message}</Body>)}
      {detail.smi != null && <Body muted>현재 입력 기준 SMI {detail.smi.toFixed(2)} · 서버 계산값</Body>}
    </>}
  </Screen>;
}
