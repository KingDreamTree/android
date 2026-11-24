import Svg, { Circle } from 'react-native-svg';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { manipulateAsync, SaveFormat, FlipType } from 'expo-image-manipulator';
import { Badge, Body, Button, Card, Empty, ErrorNotice, Header, Label, Row, Screen, Title, colors, s } from '../components/ui';
import { useApp } from '../state/AppState';
import { API_URL, api, type LocalPhoto } from '../lib/api';
import { identity } from '../lib/storage';
import type { SegmentationInfo, SessionSegmentation } from '../../shared/contracts';
import type { RootNavigation } from '../navigation';

function ComparePhoto({ title, info, local, fallback, selected }: { title: string; info?: SegmentationInfo | null; local?: LocalPhoto; fallback?: string; selected: string | null }) {
  const [source, setSource] = useState<string | undefined>(info?.photo_url || fallback || local?.uri);
  const [userId, setUserId] = useState<string | null>(null); const [overlayFailed, setOverlayFailed] = useState(false);
  useEffect(() => { let alive = true; setOverlayFailed(false);
    void identity.get().then(id => { if (alive) setUserId(id); });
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
  useEffect(() => setOverlayFailed(false), [selected]);
  const valid = info?.palette.some(p => p.class_name === selected && p.is_valid);
  return <View style={{ flex: 1, gap: 8 }}><Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>{title}</Text><View style={{ width: '100%', aspectRatio: info ? info.map_width / info.map_height : 3 / 4, borderRadius: 14, overflow: 'hidden', backgroundColor: '#333333' }}>
    {source ? <Image source={{ uri: source }} accessibilityLabel={title} resizeMode="contain" style={{ width: '100%', height: '100%' }} /> : <View style={{ padding: 12, flex: 1, justifyContent: 'center' }}><Body muted style={{ fontSize: 12 }}>이 기기에 원본이 없어요.</Body></View>}
    {info && userId && source && valid && !overlayFailed && <Image key={selected} pointerEvents="none" onError={() => setOverlayFailed(true)} source={{ uri: `${API_URL}/photos/${info.photo_id}/segmentation/overlay?class_name=${encodeURIComponent(selected!)}`, headers: { 'X-User-Id': userId } }} resizeMode="contain" style={{ position: 'absolute', width: '100%', height: '100%' }} />}
  </View>{overlayFailed && <Text style={{ color: colors.muted, fontSize: 11 }}>부위 표시를 불러오지 못했어요.</Text>}</View>;
}

export default function AnalysisScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  const [selected, setSelected] = useState<string | null>(null);
  const [segmentation, setSegmentation] = useState<SessionSegmentation | null>(null);
  const [photos, setPhotos] = useState<{ reference?: string; user?: string }>({});
  const result = app.analysis; const part = result?.parts.find(p => p.class_name === selected);
  const sessionId = app.session?.session_id;
  useEffect(() => {
    if (!sessionId || !result) return;
    let active = true; const id = sessionId;
    setSelected(result.parts[0]?.class_name || null); setSegmentation(null); setPhotos({});
    void api.segmentation(id).then(data => { if (active) setSegmentation(data); }).catch(() => undefined);
    void Promise.all([api.photo(id, 'reference'), api.photo(id, 'user')]).then(([reference, user]) => { if (active) setPhotos({ reference: reference.signed_url, user: user.signed_url }); }).catch(() => undefined);
    return () => { active = false; };
  }, [sessionId, result]);
  return <Screen refreshing={app.busy} onRefresh={() => void app.refresh()}>
    <Header title="나의 분석" /><ErrorNotice message={app.error} retry={() => void app.refresh()} />
    {!result ? <Empty title="변화의 방향을 찾아볼까요?" text="목표 사진과 현재 사진을 비교하면 나에게 필요한 운동 방향을 확인할 수 있어요." action={<Button title={app.draft?.started ? '분석 진행 확인' : '분석 시작하기'} onPress={() => { if (app.draft?.started) nav.navigate('Analyze'); else nav.navigate('Main'); }} />} /> : <>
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
      <Label>부위별 비교</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{result.parts.map(p => <Pressable key={p.class_name} accessibilityRole="button" accessibilityState={{ selected: selected === p.class_name }} onPress={() => setSelected(p.class_name)} style={{ minHeight: 46, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 24, backgroundColor: selected === p.class_name ? colors.accent : colors.surface, borderWidth: 1, borderColor: colors.line }}><Text style={{ color: selected === p.class_name ? colors.onAccent : colors.ink, fontWeight: '600' }}>{p.name_ko || p.class_name}</Text></Pressable>)}</ScrollView>
      <Card style={{ padding: 14 }}><Row style={{ alignItems: 'flex-start' }}><ComparePhoto title="나의 레퍼런스" info={segmentation?.reference} local={app.draft?.reference} fallback={photos.reference} selected={selected} /><ComparePhoto title="현재의 나" info={segmentation?.user} local={app.draft?.user} fallback={photos.user} selected={selected} /></Row><Body muted style={{ fontSize: 11 }}>부위별 비교는 촬영 각도·조명·옷차림에 영향을 받아요.</Body></Card>
      {part && <Card><Row><Text style={[s.subtitle, { flex: 1 }]}>{part.name_ko || part.class_name}</Text><Badge>{part.gap_level == null ? '확인 어려움' : { NONE: '유사함', SLIGHT: '작은 차이', MODERATE: '차이 있음', SIGNIFICANT: '뚜렷한 차이' }[part.gap_level]}</Badge></Row>{part.blocked_reason && <Body style={{ color: colors.danger, fontSize: 13 }}>{part.blocked_reason}</Body>}<Body>{part.assessment || '이 사진에서는 정확하게 판단하기 어려워요.'}</Body>{part.differences.map((d, i) => <Body muted key={i}>• {d}</Body>)}{part.confidence && <Text style={{ color: colors.muted, fontSize: 12 }}>분석 신뢰도 · {{ HIGH: '높음', MEDIUM: '보통', LOW: '낮음' }[part.confidence]}</Text>}</Card>}
      {result.overall?.silhouette && <Card><Label>전체 균형</Label><Body>{result.overall.silhouette}</Body></Card>}
      {Boolean(result.overall?.strengths.length) && <Card><Label>지금의 좋은 점</Label>{result.overall?.strengths.map((t, i) => <Body key={i}>• {t}</Body>)}</Card>}
      {Boolean(result.overall?.cautions.length || result.overall?.comparison_limitations?.length || result.excluded.length) && <Card><Label>함께 확인해주세요</Label>{[...(result.overall?.cautions || []), ...(result.overall?.comparison_limitations || []), ...result.excluded.map(p => `${p.name_ko || p.class_name}: ${p.reason}`)].map((t, i) => <Body muted key={i}>{t}</Body>)}</Card>}
      <Button title={app.routine ? '나의 루틴 이어가기' : '분석에 맞는 루틴 만들기'} icon="barbell-outline" onPress={() => nav.navigate(app.routine ? 'Workout' : 'RoutineSetup')} />
      <Body muted style={{ fontSize: 12 }}>{result.disclaimer}</Body>
    </>}
  </Screen>;
}
