import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, ErrorNotice, FeedbackBadge, Field, Header, Label, Progress, Row, Screen, Title, colors, Text } from '../components/ui';
import { useApp } from '../state/AppState';
import { api, ApiError } from '../lib/api';
import { choosePhotos, removePhoto } from '../lib/photos';
import { poll } from '../lib/async';
import { useTask } from '../lib/useTask';
import { useLeaveGuard } from '../state/useLeaveGuard';
import { SKIP_INBODY_FAILED, inbodySettled, needsExpand, normalizeMeasuredAt, removeOtherInbodies, skipInbody } from '../lib/inbody-flow';
import type { InbodyDetail, InbodySegmentKey } from '../../shared/contracts';
import type { RootNavigation } from '../navigation';
import { dialog } from '../components/dialog';

const fields = [
  ['height', '키 (cm)'], ['weight', '체중 (kg)'], ['age', '나이'], ['skeletal_muscle_mass', '골격근량 (kg)'],
  ['body_fat_mass', '체지방량 (kg)'], ['body_fat_percentage', '체지방률 (%)'], ['bmi', 'BMI'],
  ['bmr_kcal', '기초대사량 (kcal)'], ['fat_free_mass', '제지방량 (kg)'],
] as const;
const segments: [InbodySegmentKey, string][] = [['LEFT_ARM', '왼팔'], ['RIGHT_ARM', '오른팔'], ['TRUNK', '몸통'], ['LEFT_LEG', '왼다리'], ['RIGHT_LEG', '오른다리']];
// Server keys for segment values may be "LEFT_ARM.lean_mass" or "segments.LEFT_ARM.lean_mass".
function segmentHint<T extends string | { message: string }>(source: Record<string, T>, key: string) {
  const value = source[key] ?? source[`segments.${key}`];
  return value == null ? undefined : typeof value === 'string' ? value : value.message;
}
const attached = (key: string) => fields.some(([f]) => f === key) || segments.some(([seg]) => [`${seg}.lean_mass`, `${seg}.fat_mass`].some(k => key === k || key === `segments.${k}`));
function numberValue(value: string) {
  if (!value.trim()) return null;
  const n = Number(value.replace(',', '.')); if (!Number.isFinite(n) || n < 0) throw new Error('수치는 0 이상의 숫자로 입력해주세요.'); return n;
}

export default function InbodyScreen() {
  // Separate tasks (F-08): reading a result sheet must not spin the "analyze" buttons, and vice versa.
  const app = useApp(); const task = useTask(); const uploadTask = useTask(); const nav = useNavigation<RootNavigation>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [detail, setDetail] = useState<InbodyDetail | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState('');
  const [segmentValues, setSegmentValues] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState(false); const [status, setStatus] = useState('');
  const inbodyId = app.draft?.inbodyId; const { run } = uploadTask;
  const load = (result: InbodyDetail) => {
    // A warning on a field hidden by the collapsed form must be visible.
    if (needsExpand(Object.keys(result.validation), fields.slice(0, 6).map(([key]) => key))) setExpanded(true);
    const nextValues = Object.fromEntries(Object.entries(result.fields).map(([k, v]) => [k, v == null ? '' : String(v)]));
    const nextSegments = Object.fromEntries(result.segments.flatMap(seg => [['lean_mass', seg.lean_mass], ['fat_mass', seg.fat_mass]].map(([key, val]) => [`${seg.segment}.${key}`, val == null ? '' : String(val)])));
    setDetail(result); setValues(nextValues); setSegmentValues(nextSegments); setLoaded(JSON.stringify([nextValues, nextSegments]));
  };
  useEffect(() => {
    if (inbodyId) void run(async signal => {
      const result = await poll(() => api.inbody(inbodyId, signal), d => inbodySettled(d.status), { signal });
      if (!signal.aborted) load(result);
    });
  }, [inbodyId, run]);
  // Unsaved edits or an OCR upload in progress: confirm before leaving (hardware back too).
  const edited = detail != null && JSON.stringify([values, segmentValues]) !== loaded;
  useLeaveGuard(edited || Boolean(status), '입력을 그만할까요?', edited ? '수정한 인바디 수치가 저장되지 않아요.' : '결과지를 읽는 중이에요. 나가면 다시 올려야 할 수 있어요.');
  const upload = () => void uploadTask.run(async signal => {
    if (!app.draft) throw new Error('먼저 사진 두 장을 등록해주세요.');
    const files = await choosePhotos(true, app.config?.inbody_max_files ?? 5); if (!files.length) return;
    try {
      setStatus('결과지에서 수치를 읽고 있어요.');
      const result = await api.uploadInbody(app.draft.sessionId, files, signal);
      await app.updateDraft({ inbodyId: result.inbody_id, inbodyUploaded: true }); setDetail(null); setValues({}); setSegmentValues({}); setFieldErrors({});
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
      const sessionId = app.draft.sessionId;
      try { await skipInbody(Boolean(app.draft.inbodyUploaded || app.draft.inbodyId), () => api.inbodies(sessionId), id => api.deleteInbody(id)); }
      catch { throw new Error(SKIP_INBODY_FAILED); }
      await app.updateDraft({ inbodyId: undefined, inbodyUploaded: false });
    } else if (detail) {
      const patch: Record<string, unknown> = {};
      for (const [key] of fields) if (key in values) patch[key] = numberValue(values[key]);
      if ('gender' in values) patch.gender = values.gender || null;
      if ('measured_at' in values) {
        const date = normalizeMeasuredAt(values.measured_at);
        if ('error' in date) { setFieldErrors({ measured_at: date.error }); throw new Error(date.error); }
        patch.measured_at = date.value;
      }
      const segmentPatch = segments.map(([segment]) => ({ segment, lean_mass: numberValue(segmentValues[`${segment}.lean_mass`] || ''), fat_mass: numberValue(segmentValues[`${segment}.fat_mass`] || '') }));
      setFieldErrors({});
      let updated: InbodyDetail;
      try { updated = await api.patchInbody(detail.inbody_id, { fields: patch, segments: segmentPatch, verified: true }); }
      catch (error) {
        if (error instanceof ApiError && error.detail && typeof error.detail === 'object' && 'violations' in error.detail) {
          const violations = (error.detail as { violations: { field: string; message: string }[] }).violations;
          if (Array.isArray(violations)) { setFieldErrors(Object.fromEntries(violations.map(v => [v.field, v.message]))); setExpanded(true); }
        }
        throw error;
      }
      load(updated);
      // Preserve the previous result until the replacement has actually been saved.
      const sessionId = app.draft.sessionId;
      await removeOtherInbodies(detail.inbody_id, () => api.inbodies(sessionId), id => api.deleteInbody(id));
      const warnings = Object.values(updated.validation).map(v => v.message);
      if (warnings.length) {
        dialog.alert('입력 수치를 한 번 더 확인해주세요', warnings.join('\n'), [{ text: '수정하기', style: 'cancel' }, { text: '확인했어요, 분석하기', onPress: () => nav.navigate('Analyze') }]);
        return;
      }
    }
    nav.navigate('Analyze');
  });
  const reading = uploadTask.busy;
  return <Screen header={<View style={{ gap: 8, paddingBottom: 8 }}><Header title="인바디 정보" back={() => nav.goBack()} right={<Badge>3 / 3 · 선택</Badge>} /><Progress value={100} /></View>}
    footer={<><Button title={detail ? '수치 확인하고 분석하기' : '인바디 없이 분석하기'} busy={task.busy} disabled={reading} onPress={() => proceed(!detail)} />{detail && <Button secondary title="이번에는 인바디 없이 진행" disabled={task.busy || reading} onPress={() => proceed(true)} />}</>}>
    <Label>인바디 입력 · 선택</Label><Title sub="인바디 결과지가 있다면 더 구체적인 운동 방향을 찾을 수 있어요. 없어도 괜찮아요.">숫자로 더 알아보는{ '\n' }나의 몸</Title>
    {/* After a sheet was read the upload card shrinks to one row (F-15) so the values are what you see first. */}
    {detail && !reading
      ? <Row style={{ justifyContent: 'space-between' }}><FeedbackBadge>수치를 읽어왔어요</FeedbackBadge><Button variant="ghost" title="결과지 다시 선택" icon="document-text-outline" onPress={upload} /></Row>
      : <Card><Body>결과지 전체가 선명하게 나오도록 선택해주세요. 여러 페이지는 한 번에 올릴 수 있어요.</Body><Button secondary title={detail ? '결과지 다시 선택' : '인바디 결과지 선택'} icon="document-text-outline" busy={reading} disabled={task.busy} onPress={upload} />{status && <Body muted>{status}</Body>}</Card>}
    <ErrorNotice message={uploadTask.error} retry={app.draft?.inbodyId ? () => void uploadTask.run(async signal => {
      const parsed = await poll(() => api.inbody(app.draft!.inbodyId!, signal), d => inbodySettled(d.status), { signal });
      load(parsed);
    }) : undefined} />
    <ErrorNotice message={task.error} />
    {detail && <>
      <Title sub="잘못 읽힌 수치는 직접 수정해주세요. 빈칸은 모르는 값으로 남겨둘 수 있어요.">읽어온 수치를 확인해요</Title>
      <Card><Text style={{ fontWeight: '700', color: colors.ink }}>성별</Text><Row>{[['MALE', '남성'], ['FEMALE', '여성']].map(([key, label]) => <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: values.gender === key }} onPress={() => setValues(v => ({ ...v, gender: v.gender === key ? '' : key }))} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: values.gender === key ? colors.accent : colors.raised }}><Text style={{ color: values.gender === key ? colors.onAccent : colors.ink }}>{label}</Text></Pressable>)}</Row>
        {fields.slice(0, expanded ? fields.length : 6).map(([key, label]) => <Field key={key} label={label} keyboardType="decimal-pad" value={values[key] || ''} onChangeText={value => setValues(v => ({ ...v, [key]: value }))} hint={fieldErrors[key] || detail.validation[key]?.message} hintTone={fieldErrors[key] ? 'error' : 'warning'} />)}
         <Field label="측정일 (YYYY-MM-DD)" hint={fieldErrors.measured_at} placeholder="2026-11-23" keyboardType="numbers-and-punctuation" onBlur={() => { const date = normalizeMeasuredAt(values.measured_at); if ('value' in date && date.value) setValues(v => ({ ...v, measured_at: date.value! })); }} value={values.measured_at ?? detail.measured_at ?? ''} onChangeText={value => setValues(v => ({ ...v, measured_at: value }))} />
        {!expanded && <Button secondary title="BMI · 부위별 수치 더 보기" onPress={() => setExpanded(true)} />}
      </Card>
      {/* Body parts in one card, muscle | fat side by side (F-15): half the scroll of the old 10-field column. */}
      {expanded && <Card style={{ gap: 14 }}><Text style={{ fontWeight: '700', fontSize: 16, color: colors.ink }}>부위별 근육량 · 지방량 (kg)</Text>
        {segments.map(([key, label]) => <View key={key} style={{ gap: 6 }}><Text style={{ fontWeight: '600', color: colors.muted, fontSize: 13 }}>{label}</Text><Row style={{ alignItems: 'flex-start' }}>{(['lean_mass', 'fat_mass'] as const).map(metric => { const k = `${key}.${metric}`; const name = metric === 'lean_mass' ? '근육량' : '지방량'; const error = segmentHint(fieldErrors, k); const warning = segmentHint(detail.validation, k);
          return <View key={metric} style={{ flex: 1 }}><Field label={name} accessibilityLabel={`${label} ${name} (kg)`} keyboardType="decimal-pad" value={segmentValues[k] || ''} onChangeText={v => setSegmentValues(s => ({ ...s, [k]: v }))} hint={error || warning} hintTone={error ? 'error' : 'warning'} /></View>; })}</Row></View>)}
        <Button variant="ghost" title="간단히 보기" icon="chevron-up" onPress={() => setExpanded(false)} />
      </Card>}
      {Object.entries(fieldErrors).filter(([key]) => !attached(key) && key !== 'measured_at').map(([key, message]) => <Body key={key} style={{ color: colors.danger }}>{message}</Body>)}
      {Object.entries(detail.validation).filter(([key]) => !attached(key)).map(([key, check]) => <Body key={key} style={{ color: colors.warning, fontSize: 13 }}>확인 필요 · {check.message}</Body>)}
      {detail.smi != null && <Card><Text style={{ color: colors.ink, fontWeight: '600' }}>골격근량 지수(SMI) {detail.smi.toFixed(2)}</Text><Body muted style={{ fontSize: 13 }}>키에 비해 근육이 얼마나 있는지 보여주는 지표예요. 입력한 키와 골격근량으로 계산해요.</Body></Card>}
    </>}
  </Screen>;
}
