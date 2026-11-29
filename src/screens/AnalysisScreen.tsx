import Svg, { Circle, Rect } from 'react-native-svg';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { manipulateAsync, SaveFormat, FlipType } from 'expo-image-manipulator';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Header, Label, Row, Screen, Title, colors, s } from '../components/ui';
import { useApp } from '../state/AppState';
import { API_URL, api, ApiError, errorMessage, type LocalPhoto } from '../lib/api';
import { overlayRetryToken } from '../lib/auth-flows';
import type { BodyPart, SegmentationInfo, SessionSegmentation } from '../../shared/contracts';
import type { RootNavigation } from '../navigation';
import { useTask } from '../lib/useTask';
import { useStartAnalysis } from '../state/useStartAnalysis';

function ComparePhoto({ title, info, local, fallback, selected, sessionId, kind }: { sessionId: string; kind: 'reference' | 'user'; title: string; info?: SegmentationInfo | null; local?: LocalPhoto; fallback?: string; selected: string | null }) {
  const [source, setSource] = useState<string | undefined>(info?.photo_url || fallback || local?.uri);
  const retried = useRef(false); const [photoFailed, setPhotoFailed] = useState(false);
  const [token, setToken] = useState<string | null>(null); const [overlayFailed, setOverlayFailed] = useState(false);
  const overlayFailures = useRef(0); const [overlayTry, setOverlayTry] = useState(0);
  useEffect(() => { let alive = true; setOverlayFailed(false); setPhotoFailed(false); retried.current = false;
    void (async () => {
      if (info?.photo_url || fallback) { setSource(info?.photo_url || fallback); return; }
      const crop = info?.crop_box;
      if (!local || !crop) { setSource(local?.uri); return; }
      const scaleX = local.width / crop.source_width; const scaleY = local.height / crop.source_height;
      const actions: Parameters<typeof manipulateAsync>[1] = [];
      if (crop.flipped) actions.push({ flip: FlipType.Horizontal });
      actions.push({ crop: { originX: Math.round(crop.x * scaleX), originY: Math.round(crop.y * scaleY), width: Math.round(crop.w * scaleX), height: Math.round(crop.h * scaleY) } });
      const result = await manipulateAsync(local.uri, actions, { format: SaveFormat.JPEG });
      if (alive) setSource(result.uri);
    })().catch(() => { if (alive) { setSource(local?.uri); setOverlayFailed(true); } });
    return () => { alive = false; };
  }, [info, local, fallback]);
  // Fresh Bearer token for every selected part (the previous one may have expired meanwhile).
  useEffect(() => { let alive = true; overlayFailures.current = 0; setOverlayFailed(false); setToken(null);
    void api.auth.accessToken().then(value => { if (alive) setToken(value); }, () => { if (alive) setOverlayFailed(true); });
    return () => { alive = false; };
  }, [selected, info?.photo_id]);
  // First load error: renew the token and retry once. Only the second failure falls back to the bbox outline.
  const overlayError = () => {
    const used = token; const failures = overlayFailures.current++;
    if (!used) { setOverlayFailed(true); return; }
    void overlayRetryToken(used, failures, api.auth.renew).then(next => {
      if (next) { setToken(next); setOverlayTry(n => n + 1); } else setOverlayFailed(true);
    });
  };
  const entry = info?.palette.find(p => p.class_name === selected && p.is_valid);
  const valid = Boolean(entry);
  const refreshImage = async () => {
    if (retried.current) { setPhotoFailed(true); return; } retried.current = true;
    try {
      const path = source ? new URL(source).pathname.match(/\/storage\/v1\/object\/sign\/([^/]+)\/(.+)/) : null;
      if (path) {
        const refreshed = await api.signedUrls([{ bucket: decodeURIComponent(path[1]), path: decodeURIComponent(path[2]) }]);
        setSource(refreshed.items[0]?.url);
      } else { setSource((await api.photo(sessionId, kind)).signed_url || local?.uri); }
    } catch { setPhotoFailed(true); }
  };
  return <View style={{ flex: 1, gap: 8 }}><Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>{title}</Text><View style={{ width: '100%', aspectRatio: info ? info.map_width / info.map_height : 3 / 4, borderRadius: 14, overflow: 'hidden', backgroundColor: '#333333' }}>
    {source ? <Image onError={() => void refreshImage()} source={{ uri: source }} accessibilityLabel={title} resizeMode="contain" style={{ width: '100%', height: '100%' }} /> : <View style={{ padding: 12, flex: 1, justifyContent: 'center' }}><Body muted style={{ fontSize: 12 }}>이 기기에 원본이 없어요.</Body></View>}
    {info && token && source && valid && !overlayFailed && <Image key={`${selected}-${overlayTry}`} pointerEvents="none" onError={overlayError} source={{ uri: `${API_URL}/photos/${info.photo_id}/segmentation/overlay?class_name=${encodeURIComponent(selected!)}`, headers: { Authorization: `Bearer ${token}` } }} resizeMode="contain" style={{ position: 'absolute', width: '100%', height: '100%' }} />}
    {overlayFailed && info && entry && source && <Svg pointerEvents="none" viewBox={`0 0 ${info.map_width} ${info.map_height}`} style={{ position: 'absolute', width: '100%', height: '100%' }}><Rect x={entry.bbox.x} y={entry.bbox.y} width={entry.bbox.w} height={entry.bbox.h} fill="transparent" stroke={entry.color_hex || colors.accent} strokeWidth={3} strokeDasharray="8 4" /></Svg>}
  </View>{photoFailed && <Text style={{ color: colors.muted, fontSize: 11 }}>사진을 불러오지 못했어요. 아래로 당겨 다시 확인해주세요.</Text>}{overlayFailed && <Text style={{ color: colors.muted, fontSize: 11 }}>선택한 부위의 범위를 점선으로 표시해요.</Text>}</View>;
}

export default function AnalysisScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask(); const start = useStartAnalysis(task.run);
  const [selected, setSelected] = useState<string | null>(null);
  const [segmentation, setSegmentation] = useState<SessionSegmentation | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [bodyParts, setBodyParts] = useState<BodyPart[]>([]);
  const [photos, setPhotos] = useState<{ reference?: string; user?: string }>({});
  const result = app.analysis; const part = result?.parts.find(p => p.class_name === selected);
  const sessionId = app.session?.session_id;
  useEffect(() => {
    if (!sessionId || !result) return;
    let active = true; const id = sessionId;
    setSelected(result.parts[0]?.class_name || null); setSegmentation(null); setPhotos({});
    setMediaError(null);
    void (async () => {
      const [reference, user] = await Promise.all([api.photo(id, 'reference'), api.photo(id, 'user')]);
      if (!active) return;
      setPhotos({ reference: reference.signed_url || undefined, user: user.signed_url || undefined });
      const data = await api.segmentation(id).catch(async error => {
        if (!(error instanceof ApiError) || error.status !== 404) throw error;
        const get = (photoId?: string) => photoId ? api.photoSegmentation(photoId).catch(err => { if (err instanceof ApiError && err.status === 404) return null; throw err; }) : Promise.resolve(null);
        const [ref, own] = await Promise.all([get(reference.photo_id), get(user.photo_id)]);
        return { reference: ref, user: own, comparable: { class_names: [], count: 0, sufficient: false, min_required: 0, reference_only: [], user_only: [], excluded: [], cross_paired: false } };
      });
      if (active) setSegmentation(data);
    })().catch(error => { if (active) setMediaError(errorMessage(error)); });
    void api.bodyParts().then(data => { if (active) setBodyParts(data.items); }).catch(() => undefined);
    return () => { active = false; };
  }, [sessionId, result]);
  return <Screen refreshing={app.busy} onRefresh={() => void app.refresh()}>
    <Header title="나의 분석" /><ErrorNotice message={app.error} retry={() => void app.refresh()} /><ErrorNotice message={task.error} />
    {!result ? <Empty title="변화의 방향을 찾아볼까요?" text="목표 사진과 현재 사진을 비교하면 나에게 필요한 운동 방향을 확인할 수 있어요." action={<Button title={app.draft?.started ? '분석 진행 확인' : '분석 시작하기'} busy={task.busy} onPress={() => { if (app.draft?.started) nav.navigate('Analyze'); else start(); }} />} /> : <>
      <Label>{result.overall?.score_source === 'LOCAL_SAMPLE' ? '샘플 리포트 · 실제 체형 평가가 아닙니다' : '분석 결과'}</Label><Title sub={result.overall?.summary || '사진에서 확인할 수 있는 특징을 정리했어요.'}>체형 비교 분석</Title>
      <Card style={{ alignItems: 'center', paddingVertical: 26 }}>
        <Badge>체형 유사도</Badge>
        <View style={{ width: 188, height: 188, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={188} height={188} style={{ position: 'absolute' }}><Circle cx={94} cy={94} r={81} stroke={colors.raised} strokeWidth={9} fill="none" /><Circle cx={94} cy={94} r={81} stroke={colors.accent} strokeWidth={9} fill="none" strokeLinecap="round" strokeDasharray={`${Math.max(0, Math.min(100, result.overall?.similarity_score || 0)) / 100 * 509} 509`} rotation={-90} origin="94, 94" /></Svg>
          <Text style={{ fontSize: 54, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] }}>{result.overall?.similarity_score == null ? '—' : Math.round(result.overall.similarity_score)}<Text style={{ fontSize: 16, color: colors.muted }}> / 100</Text></Text>
          <Text style={{ fontSize: 12, color: colors.muted }}>비교 가능한 부위 기준</Text>
        </View>
        <Body muted style={{ fontSize: 13, textAlign: 'center' }}>{result.overall?.score_rationale}</Body>
      </Card>
      <ErrorNotice message={mediaError} retry={() => void app.refresh()} /><Label>부위별 비교</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{result.parts.map(p => <Pressable key={p.class_name} accessibilityRole="button" accessibilityState={{ selected: selected === p.class_name }} onPress={() => setSelected(p.class_name)} style={{ minHeight: 46, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 24, backgroundColor: selected === p.class_name ? colors.accent : colors.surface, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: selected === p.class_name ? colors.onAccent : colors.ink, fontWeight: '600' }}>{p.name_ko || bodyParts.find(b => b.class_name === p.class_name)?.name_ko || p.class_name}</Text></Pressable>)}</ScrollView>
      <Card style={{ padding: 14 }}><Row style={{ alignItems: 'flex-start' }}><ComparePhoto sessionId={sessionId!} kind="reference" title="나의 레퍼런스" info={segmentation?.reference} local={app.draft?.reference} fallback={photos.reference} selected={segmentation?.comparable.cross_paired ? selected?.replace(/Left|Right/g, side => side === 'Left' ? 'Right' : 'Left') || null : selected} /><ComparePhoto sessionId={sessionId!} kind="user" title="현재의 나" info={segmentation?.user} local={app.draft?.user} fallback={photos.user} selected={selected} /></Row><Body muted style={{ fontSize: 11 }}>부위별 비교는 촬영 각도·조명·옷차림에 영향을 받아요.</Body></Card>
      {part && <Card><Row><Text style={[s.subtitle, { flex: 1 }]}>{part.name_ko || part.class_name}</Text><Badge>{part.gap_level == null ? '확인 어려움' : { NONE: '유사함', SLIGHT: '작은 차이', MODERATE: '차이 있음', SIGNIFICANT: '뚜렷한 차이' }[part.gap_level]}</Badge></Row>{part.blocked_reason && <Body style={{ color: colors.danger, fontSize: 13 }}>{part.blocked_reason}</Body>}<Body>{part.assessment || '이 사진에서는 정확하게 판단하기 어려워요.'}</Body>{part.differences.map((d, i) => <Body muted key={i}>• {d}</Body>)}{part.confidence && <Text style={{ color: colors.muted, fontSize: 12 }}>분석 신뢰도 · {{ HIGH: '높음', MEDIUM: '보통', LOW: '낮음' }[part.confidence]}</Text>}</Card>}
      {result.overall?.key_differences?.length ? <Card><Label>눈에 보이는 주요 차이</Label>{result.overall.key_differences.map((text, i) => <Body key={i}>• {text}</Body>)}</Card> : null}
      {[['현재 나의 특징', result.overall?.user_profile], ['레퍼런스의 특징', result.overall?.reference_profile]].map(([title, profile]) => typeof profile === 'object' && profile ? <Card key={String(title)}><Label>{String(title)}</Label>{profile.summary && <Body>{profile.summary}</Body>}{profile.characteristics.map((text, i) => <Body muted key={i}>• {text}</Body>)}</Card> : null)}
      {result.overall?.realistic_direction && <Card><Label>앞으로의 운동 방향</Label><Body>{result.overall.realistic_direction.summary || result.overall.realistic_direction.reason}</Body></Card>}
      {result.overall?.exercise_strategy && <Card><Label>나에게 맞는 운동 전략</Label><Body>{result.overall.exercise_strategy.mode_reason}</Body>{result.overall.exercise_strategy.focus.map((text, i) => <Body muted key={i}>• {text}</Body>)}{result.overall.exercise_strategy.next_cycle && <Body>{result.overall.exercise_strategy.next_cycle}</Body>}</Card>}
      {result.overall?.silhouette && <Card><Label>전체 균형</Label><Body>{result.overall.silhouette}</Body></Card>}
      {Boolean(result.overall?.strengths.length) && <Card><Label>지금의 좋은 점</Label>{result.overall?.strengths.map((t, i) => <Body key={i}>• {t}</Body>)}</Card>}
      {Boolean(result.overall?.cautions.length || result.overall?.comparison_limitations?.length || result.excluded.length) && <Card><Label>함께 확인해주세요</Label>{[...(result.overall?.cautions || []), ...(result.overall?.comparison_limitations || []), ...result.excluded.map(p => `${p.name_ko || bodyParts.find(b => b.class_name === p.class_name)?.name_ko || p.class_name}: ${p.reason}`)].map((t, i) => <Body muted key={i}>{t}</Body>)}</Card>}
      <Button title={app.routine ? '나의 루틴 이어가기' : '분석에 맞는 루틴 만들기'} icon="barbell-outline" onPress={() => nav.navigate(app.routine ? 'Workout' : 'RoutineSetup')} />
      <Body muted style={{ fontSize: 12 }}>{result.disclaimer}</Body>
    </>}
  </Screen>;
}
