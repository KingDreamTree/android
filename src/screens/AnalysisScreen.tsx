import Svg, { Path, Rect } from 'react-native-svg';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { manipulateAsync, SaveFormat, FlipType } from 'expo-image-manipulator';
import { Badge, Body, Button, Card, Collapsible, Empty, ErrorNotice, FeedbackBadge, Header, Label, Row, Screen, Title, colors, metric, radius, s, Text, type } from '../components/ui';
import { AnimatedNumber, PressableScale, ScoreRing } from '../components/motion';
import { useApp } from '../state/AppState';
import { api, ApiError, errorMessage, type LocalPhoto } from '../lib/api';
import { MASK_OPACITY, loadLabelMap, maskPathCached, overlayAligned, overlayLayout, parseHex } from '../lib/seg-mask';
import { blockedBadge, checkItems, directionDetail, displayPartName, gapTone, hasScore, judgedParts, priorityHeadline, retainSelection, scoreExplanation, type GapTone } from '../lib/analysis-format';
import type { BodyPart, SegmentationInfo, SessionSegmentation } from '../../shared/contracts';
import type { RootNavigation } from '../navigation';
import { useTask } from '../lib/useTask';
import { localizePartKeys, partNameKo } from '../lib/part-names';
import { alignSegmentation, mediaGeneration } from '../lib/analysis-media';
import { excludedReasonText, photoSideText } from '../lib/reason-text';
import { useOffline } from '../state/network';
import { cameBackOnline } from '../lib/network-view';
import { useMeasureOptions, useNewMeasurement, usePhotoReplace, useStartAnalysis } from '../state/useStartAnalysis';

type Size = { width: number; height: number };
const fetchBytes = async (url: string) => { const response = await fetch(url); if (!response.ok) throw new Error(`map ${response.status}`); return response.arrayBuffer(); };

// Photo + selected-part highlight. The label map is stretched over the displayed photo on both axes
// (web ComparisonAnalysisScreen PhotoWithOverlay). If the map cannot be read, the aligned bbox outline is shown.
function ComparePhoto({ title, info, local, fallback, selected, sessionId, kind }: { sessionId: string; kind: 'reference' | 'user'; title: string; info?: SegmentationInfo | null; local?: LocalPhoto; fallback?: string; selected: string | null }) {
  const [source, setSource] = useState<string | undefined>(info?.photo_url || fallback || local?.uri);
  const [size, setSize] = useState<Size | null>(info?.photo_url && info.photo_width && info.photo_height ? { width: info.photo_width, height: info.photo_height } : null);
  const retried = useRef(false); const [photoFailed, setPhotoFailed] = useState(false);
  const [mask, setMask] = useState<{ key: string; path: string } | null>(null); const [maskFailed, setMaskFailed] = useState(false);
  // False while/if a local original could not be cropped into the map's coordinate space: photo only, no overlay.
  const [aligned, setAligned] = useState(true);
  useEffect(() => { let alive = true; setPhotoFailed(false); retried.current = false;
    void (async () => {
      setAligned(overlayAligned(info?.photo_url || fallback ? { source: 'server' } : { source: 'local', crop: Boolean(local && info?.crop_box), cropApplied: false }));
      if (info?.photo_url || fallback) {
        setSource(info?.photo_url || fallback);
        setSize(info?.photo_url && info.photo_width && info.photo_height ? { width: info.photo_width, height: info.photo_height } : null);
        return;
      }
      const crop = info?.crop_box;
      if (!local || !crop) { setSource(local?.uri); setSize(local ? { width: local.width, height: local.height } : null); return; }
      const scaleX = local.width / crop.source_width; const scaleY = local.height / crop.source_height;
      const actions: Parameters<typeof manipulateAsync>[1] = [];
      if (crop.flipped) actions.push({ flip: FlipType.Horizontal });
      actions.push({ crop: { originX: Math.round(crop.x * scaleX), originY: Math.round(crop.y * scaleY), width: Math.round(crop.w * scaleX), height: Math.round(crop.h * scaleY) } });
      const result = await manipulateAsync(local.uri, actions, { format: SaveFormat.JPEG });
      if (alive) { setSource(result.uri); setSize({ width: result.width, height: result.height }); setAligned(overlayAligned({ source: 'local', crop: true, cropApplied: true })); }
    })().catch(() => { if (alive) { setSource(local?.uri); setSize(local ? { width: local.width, height: local.height } : null); setAligned(overlayAligned({ source: 'local', crop: true, cropApplied: false })); } });
    return () => { alive = false; };
  }, [info, local, fallback]);
  const entry = info?.palette.find(p => p.class_name === selected) ?? null;
  const mapUrl = info ? info.merged_map_url ?? info.map_url : null;
  const maskKey = entry && mapUrl ? `${mapUrl}#${entry.label_value}` : '';
  useEffect(() => {
    let alive = true; setMaskFailed(false);
    if (!entry || !mapUrl) return;
    void loadLabelMap(mapUrl, fetchBytes).then(map => {
      if (!alive) return;
      const path = maskPathCached(map, entry.label_value, entry.bbox);
      if (path) setMask({ key: maskKey, path }); else setMaskFailed(true);
    }, () => { if (alive) setMaskFailed(true); });
    return () => { alive = false; };
  }, [maskKey]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const layout = info ? overlayLayout({ width: info.map_width, height: info.map_height }, size) : { aspect: size ? size.width / size.height : 3 / 4, viewBox: '', preserveAspectRatio: 'none' as const };
  const color = parseHex(entry?.color_hex);
  const showMask = Boolean(aligned && info && entry && source && !maskFailed && mask?.key === maskKey);
  const showBox = Boolean(aligned && info && entry && source && maskFailed);
  // Caption above the frame (never over the face); one fixed-height line keeps both photos aligned.
  return <View style={{ flex: 1, gap: 6 }}><Text numberOfLines={1} style={[type('caption', 'bold'), { color: kind === 'reference' ? colors.accent : colors.muted, height: 18 }]}>{title}</Text><View style={{ width: '100%', aspectRatio: layout.aspect, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.raised, borderWidth: 1, borderColor: kind === 'reference' ? colors.accent : colors.line }}>
    {source ? <Image onError={() => void refreshImage()} onLoad={event => { const loaded = event.nativeEvent.source; if (!size && loaded?.width && loaded?.height) setSize({ width: loaded.width, height: loaded.height }); }} source={{ uri: source }} accessibilityLabel={entry ? `${title}, ${entry.name_ko} 표시` : title} resizeMode="stretch" style={{ width: '100%', height: '100%' }} /> : <View style={{ padding: 12, flex: 1, justifyContent: 'center' }}><Body muted style={{ fontSize: 12 }}>이 기기에 원본이 없어요.</Body></View>}
    {(showMask || showBox) && <Svg pointerEvents="none" viewBox={layout.viewBox} preserveAspectRatio={layout.preserveAspectRatio} style={{ position: 'absolute', width: '100%', height: '100%' }}>
      {showMask ? <Path d={mask!.path} fill={color} fillOpacity={MASK_OPACITY} /> : <Rect x={entry!.bbox.x} y={entry!.bbox.y} width={entry!.bbox.w} height={entry!.bbox.h} fill="transparent" stroke={color} strokeWidth={3} strokeDasharray="8 4" vectorEffect="non-scaling-stroke" />}
    </Svg>}
  </View>{photoFailed && <Text style={[type('caption'), { color: colors.muted }]}>사진을 불러오지 못했어요. 아래로 당겨 다시 확인해주세요.</Text>}{showBox && <Text style={[type('caption'), { color: colors.muted }]}>선택한 부위의 범위를 점선으로 표시해요.</Text>}</View>;
}

/** Status-color dot for a part chip (Figma semantic base colors; neutral = Gray 500). */
function toneColor(tone: GapTone) {
  return tone === 'success' ? colors.successBase : tone === 'info' ? colors.infoBase : tone === 'warning' ? colors.warningBase : tone === 'danger' ? colors.dangerBase : colors.subtle;
}

export default function AnalysisScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const task = useTask(); const start = useStartAnalysis(task.run); const options = useMeasureOptions(); const replacePhotos = usePhotoReplace(task.run); const newMeasurement = useNewMeasurement(task.run);
  const [selected, setSelected] = useState<string | null>(null);
  const [segmentation, setSegmentation] = useState<SessionSegmentation | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [bodyParts, setBodyParts] = useState<BodyPart[]>([]);
  const [photos, setPhotos] = useState<{ reference?: string; user?: string }>({});
  // Media generation (session + local photos): a same-session photo replacement starts a new one (Codex R1).
  const loadedGeneration = useRef<string | null>(null);
  // Back online with a media error on screen: load the photos again (F-02).
  const offline = useOffline(); const wasOffline = useRef<boolean | null>(null); const [mediaRetry, setMediaRetry] = useState(0);
  useEffect(() => { if (cameBackOnline(wasOffline.current, offline)) setMediaRetry(n => n + 1); wasOffline.current = offline; }, [offline]);
  const result = app.analysis; const pickable = result ? judgedParts(result.parts) : []; const part = pickable.find(p => p.class_name === selected);
  // name_ko from the result, then body-parts, then the static map; never the raw class_name.
  const partName = (p: { class_name: string; name_ko?: string | null }) => p.name_ko?.trim() ? displayPartName(p.name_ko) : partNameKo(p.class_name, bodyParts);
  const sessionId = app.session?.session_id;
  const generation = mediaGeneration(sessionId, app.draft);
  // prepareReplace clears the result first: drop the old photos and masks right away, not when the new result lands.
  useEffect(() => {
    if (result) return;
    setSegmentation(null); setPhotos({}); loadedGeneration.current = null;
  }, [result]);
  useEffect(() => {
    if (!sessionId || !result) return;
    let active = true; const id = sessionId;
    // A refresh hands over a new result object for the same session: keep the chosen part and the photos on screen.
    setSelected(previous => retainSelection(previous, result.parts));
    if (loadedGeneration.current !== generation) { setSegmentation(null); setPhotos({}); loadedGeneration.current = generation; }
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
      // Only the segmentation of the photos the server reports as current (never an older upload's mask).
      if (active) setSegmentation(alignSegmentation(data, reference.photo_id, user.photo_id));
    })().catch(error => { if (active) setMediaError(errorMessage(error)); });
    void api.bodyParts().then(data => { if (active) setBodyParts(data.items); }).catch(() => undefined);
    return () => { active = false; };
  }, [sessionId, result, generation, mediaRetry]);
  // The next step stays visible (footer) instead of sitting under a long report.
  const cta = result ? <Button title={app.routine ? '나의 루틴 이어가기' : '분석에 맞는 루틴 만들기'} icon="barbell-outline" onPress={() => nav.navigate(app.routine ? 'Workout' : 'RoutineSetup')} /> : undefined;
  const oneLine = result?.overall?.realistic_direction?.summary || result?.overall?.realistic_direction?.reason || result?.overall?.summary || '사진에서 확인할 수 있는 특징을 정리했어요.';
  return <Screen refreshing={app.busy} onRefresh={() => void app.refresh()} footer={cta}>
    <Header title="나의 분석" /><ErrorNotice message={app.error} retry={() => void app.refresh()} /><ErrorNotice message={task.error} />
    {/* Before the first sync the result is unknown, not missing: no empty-state flash. */}
    {!app.synced && !result ? <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />
      : !result ? <Empty title="아직 분석 결과가 없어요" text="목표와 현재 사진을 비교해 맞춤 방향을 찾아요." action={<Button title={app.draft?.started ? '분석 진행 확인' : '체형 분석 시작'} busy={task.busy} onPress={() => { if (app.draft?.started) nav.navigate('Analyze'); else start(); }} />} /> : <>
      {result.overall?.score_source === 'LOCAL_SAMPLE' && <Label>샘플 리포트 · 실제 체형 평가가 아니에요</Label>}<Title>체형 비교 분석</Title>
      {/* Summary first: similarity + one-line direction. The full report is folded below. */}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        {hasScore(result.overall?.similarity_score) && <ScoreRing score={result.overall!.similarity_score!} size={116} stroke={9} accessibilityLabel={`체형 유사도 ${Math.round(result.overall!.similarity_score!)}점, 100점 만점, 비교 가능한 부위 기준`}>
          <AnimatedNumber value={Math.round(result.overall!.similarity_score!)} style={[metric.lg, { color: colors.ink }]} delay={200} />
          <Text style={[type('caption'), { color: colors.muted }]}>/ 100 유사도</Text>
        </ScoreRing>}
        <View style={{ flex: 1, gap: 6 }}><Badge>한 줄 요약</Badge><Body>{oneLine}</Body></View>
      </Card>
      {/* Before a routine: replace photos in this session. After: a new measurement (keeps this one in history). */}
      {options.replacePhotos ? <Button secondary title="사진 바꾸기" icon="swap-horizontal-outline" busy={task.busy} onPress={replacePhotos} />
        : options.newMeasurement ? <Button secondary title="새로 측정하기" icon="camera-reverse-outline" busy={task.busy} onPress={newMeasurement} /> : null}
      <ErrorNotice message={mediaError} retry={() => void app.refresh()} />
      {pickable.length > 0 && <><Label>부위별 비교</Label><Text style={s.subtitle}>{localizePartKeys(priorityHeadline(result.overall?.priority_parts, result.parts), [...result.parts, ...bodyParts])}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{pickable.map(p => { const on = selected === p.class_name; const gap = gapTone(p.gap_level); return <PressableScale key={p.class_name} haptic="selection" accessibilityRole="button" accessibilityLabel={`${partName(p)}, ${gap.label}`} accessibilityState={{ selected: on }} onPress={() => setSelected(p.class_name)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.chip, backgroundColor: on ? colors.accent : colors.surface, borderWidth: 1, borderColor: on ? colors.accent : colors.line }}>{/* Selected (yellow fill): a dark check, no colour dot. Unselected: a round status dot. The gap level stays in the label and the part card's badge. */}{on ? <Ionicons name="checkmark" size={14} color={colors.onAccent} accessible={false} /> : <View style={{ width: 8, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: toneColor(gap.tone) }} />}<Text style={[type('body2', on ? 'bold' : 'medium'), { color: on ? colors.onAccent : colors.ink }]}>{partName(p)}</Text></PressableScale>; })}</ScrollView></>}
      <Card style={{ padding: 14 }}><Row style={{ alignItems: 'flex-start' }}><ComparePhoto sessionId={sessionId!} kind="reference" title="목표 사진" info={segmentation?.reference} local={app.draft?.reference} fallback={photos.reference} selected={segmentation?.comparable.cross_paired ? selected?.replace(/Left|Right/g, side => side === 'Left' ? 'Right' : 'Left') || null : selected} /><ComparePhoto sessionId={sessionId!} kind="user" title="현재의 나" info={segmentation?.user} local={app.draft?.user} fallback={photos.user} selected={selected} /></Row></Card>
      {part && <Card><Row><Text style={[s.subtitle, { flex: 1 }]}>{partName(part)}</Text>{(() => { const gap = gapTone(part.gap_level); return gap.tone === 'neutral' ? <Badge>{gap.label}</Badge> : <FeedbackBadge tone={gap.tone}>{gap.label}</FeedbackBadge>; })()}</Row>{blockedBadge(part, result.inbody_id) && <Badge dark>{blockedBadge(part, result.inbody_id)}</Badge>}<Body>{part.assessment || '이 사진에서는 정확하게 판단하기 어려워요.'}</Body>{part.differences.map((d, i) => <Body muted key={i}>• {d}</Body>)}{part.confidence && <Text style={{ color: colors.muted, fontSize: 12 }}>분석 신뢰도 · {{ HIGH: '높음', MEDIUM: '보통', LOW: '낮음' }[part.confidence]}</Text>}</Card>}
      <Collapsible title="세부 리포트 펼쳐보기">
      <Card><Label>유사도는 이렇게 계산했어요</Label><Body muted>{scoreExplanation(result.overall?.score_rationale, pickable.length)}</Body></Card>
      {result.overall?.key_differences?.length ? <Card><Label>눈에 보이는 주요 차이</Label>{result.overall.key_differences.map((text, i) => <Body key={i}>• {text}</Body>)}</Card> : null}
      {[['현재 나의 특징', result.overall?.user_profile], ['목표 체형의 특징', result.overall?.reference_profile]].map(([title, profile]) => typeof profile === 'object' && profile ? <Card key={String(title)}><Label>{String(title)}</Label>{profile.summary && <Body>{profile.summary}</Body>}{profile.characteristics.map((text, i) => <Body muted key={i}>• {text}</Body>)}</Card> : null)}
      {directionDetail(result.overall?.realistic_direction, oneLine) && <Card><Label>앞으로의 운동 방향</Label><Body>{directionDetail(result.overall?.realistic_direction, oneLine)}</Body></Card>}
      {result.overall?.exercise_strategy && <Card><Label>나에게 맞는 운동 전략</Label><Body>{result.overall.exercise_strategy.mode_reason}</Body>{result.overall.exercise_strategy.focus.map((text, i) => <Body muted key={i}>• {text}</Body>)}{result.overall.exercise_strategy.next_cycle && <Body>{result.overall.exercise_strategy.next_cycle}</Body>}</Card>}
      {result.overall?.silhouette && <Card><Label>전체 균형</Label><Body>{result.overall.silhouette}</Body></Card>}
      {Boolean(result.overall?.strengths.length) && <Card><Label>지금의 좋은 점</Label>{result.overall?.strengths.map((t, i) => <Body key={i}>• {t}</Body>)}</Card>}
      {(() => { const items = checkItems(result.overall?.cautions, result.overall?.comparison_limitations, result.excluded.map(p => { const side = photoSideText(p.side); return `${partName(p)}${side ? `(${side})` : ''}: ${excludedReasonText(p.reason)}`; })); return items.length ? <Card><Label>함께 확인해주세요</Label>{items.map((t, i) => <Body muted key={i}>• {t}</Body>)}</Card> : null; })()}
      </Collapsible>
      <Body muted style={{ fontSize: 12 }}>{result.disclaimer}</Body>
    </>}
  </Screen>;
}
