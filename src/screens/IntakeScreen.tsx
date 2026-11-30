import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PressableScale } from '../components/motion';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Badge, Body, Button, Card, ErrorNotice, Header, Label, Progress, Row, Screen, Title, colors, s, Text, illustrations, radius } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { choosePhotos, comparePhotos, inspectPhoto, photoExists } from '../lib/photos';
import { useTask } from '../lib/useTask';
import { BackHandler } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { poseScoreText, uploadFailure } from '../lib/intake-flow';
import type { RootNavigation, RootStackParams } from '../navigation';
import { uploadKinds } from '../lib/remeasure';
import { fetchServerReference } from '../state/referencePhoto';

export default function IntakeScreen() {
  const app = useApp(); const task = useTask(); const nav = useNavigation<RootNavigation>();
  const params = useRoute<RouteProp<RootStackParams, 'Intake'>>().params;
  const replacing = params?.replace;
  const [step, setStep] = useState<'reference' | 'user'>(replacing ?? (app.draft?.reference ? 'user' : 'reference'));
  // Opened again for a replacement (navigate to an existing Intake): jump to the chosen photo.
  React.useEffect(() => { if (replacing) setStep(replacing); }, [replacing]);
  const photo = app.draft?.[step]; const isRef = step === 'reference';
  const [score, setScore] = useState<number | null>(null); const [unavailable, setUnavailable] = useState(false);
  // Passed and uploaded: show the pose score before moving on (web pose-success).
  const [passedState, setPassed] = useState(false);
  // Android back on step 2 returns to step 1 instead of leaving the flow.
  useFocusEffect(React.useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (step !== 'user') return false; setStep('reference'); return true; });
    return () => sub.remove();
  }, [step]));
  const passed = passedState && Boolean(app.draft?.uploaded); // a newly chosen photo resets uploaded
  const pick = () => void task.run(async () => {
    const [chosen] = await choosePhotos(); if (!chosen) return;
    await app.setPhoto(step, await inspectPhoto(chosen, 'UPLOAD'));
  });
  const next = () => void task.run(async signal => {
    setUnavailable(false); setScore(null); setPassed(false);
    if (isRef) { if (!photo || !await photoExists(photo)) throw new Error('사진을 다시 선택해주세요.'); setStep('user'); return; }
    let { reference } = app.draft || {}; const { user } = app.draft || {};
    // Replacing only the current photo after the draft lost the local reference: reuse the server's copy (storage).
    if ((!reference || !await photoExists(reference)) && app.draft && app.session?.steps.reference_photo.uploaded) {
      const config = await api.config();
      const restored = config.photo_pipeline === 'storage' ? await fetchServerReference(app.draft.sessionId).catch(() => null) : null;
      if (restored) { await app.updateDraft({ reference: restored }); reference = restored; }
    }
    if (!reference || !await photoExists(reference)) { setStep('reference'); throw new Error('목표 사진을 다시 골라주세요.'); }
    if (!user || !await photoExists(user)) throw new Error('현재 사진을 다시 선택해주세요.');
    const criteria = await api.criteria(); const check = comparePhotos(reference, user, criteria);
    setScore(check.pose_similarity);
    if (check.blocked) throw new Error(check.message);
    if (!app.draft) return;
    const config = await api.config();
    // Only photos chosen again (or missing on the server) are posted: re-posting discards that photo's old analysis.
    const kinds = uploadKinds(app.draft.changed, { reference: app.session?.steps.reference_photo.uploaded, user: app.session?.steps.user_photo.uploaded });
    try { await api.photos(app.draft.sessionId, reference, user, check, app.draft.mode, config, signal, kinds); }
    catch (error) {
      // 503: the photo is fine, offer the same photo again instead of asking for a new one (web pose-unavailable).
      const failure = uploadFailure(error);
      setUnavailable(failure.kind === 'unavailable');
      throw new Error(failure.message);
    }
    if (signal.aborted) return;
    await app.updateDraft({ uploaded: true, changed: [] }); setPassed(true);
  });
  return <Screen footer={passed && !isRef ? <Button title="다음" onPress={() => nav.navigate('Inbody')} /> : <Button title={isRef ? '이 사진으로 비교할게요' : '자세 확인하고 다음으로'} disabled={!photo} busy={task.busy} onPress={next} />} header={<View style={{ gap: 8, paddingBottom: 8 }}><Header title="내 몸 분석" back={() => isRef ? nav.goBack() : setStep('reference')} right={<Badge>{isRef ? '1' : '2'} / 3</Badge>} /><Progress value={isRef ? 33 : 66} /></View>}>
    {params?.notice && <Card style={{ borderColor: colors.warning }}><Body>{params.notice}</Body></Card>}
    {replacing && <Card style={{ borderColor: colors.info }}><Text style={{ color: colors.ink, fontWeight: '700' }}>사진 바꾸기</Text><Body muted style={{ fontSize: 13 }}>바꾼 사진으로 다시 분석해요. 인바디 정보는 유지돼요.</Body></Card>}
    {app.config?.local_demo && <Body muted style={{ fontSize: 12 }}>로컬 체험이라 결과는 샘플로 보여드려요.</Body>}
    <Title sub={isRef ? '원하는 부위가 잘 보이는 사진을 골라주세요.' : '목표 사진과 비슷한 자세의 사진을 골라주세요.'}>{isRef ? '어떤 모습에\n가까워지고 싶나요?' : '지금의 나를\n담아주세요.'}</Title>
    {isRef && <Card style={{ borderColor: colors.accent }}><Body style={{ fontSize: 14 }}>사진에 나온 부위만 루틴에 반영돼요.</Body></Card>}
    {!isRef && app.draft?.reference && <Row><Image source={{ uri: app.draft.reference.uri }} style={{ width: 52, height: 64, borderRadius: radius.sm }} resizeMode="cover" /><View style={{ flex: 1 }}><Body>목표 사진과 같은 방향·부위가 보이게 골라주세요.</Body></View></Row>}
    <Card style={{ padding: 12 }}>
      {photo ? <Image accessibilityLabel={isRef ? '선택한 목표 사진' : '선택한 현재 사진'} source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.lg, backgroundColor: colors.raised }} resizeMode="contain" /> : <PressableScale accessibilityRole="button" accessibilityLabel={`${isRef ? '목표' : '현재'} 사진 고르기`} disabled={task.busy} onPress={pick} scaleTo={0.985} style={{ height: 200, borderRadius: radius.lg, backgroundColor: colors.raised, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center', gap: 10 }}><Ionicons name="add-circle-outline" size={40} color={colors.muted} /><Text style={s.subtitle}>{isRef ? '목표 사진' : '현재 사진'}</Text></PressableScale>}
      <Button secondary title={task.error && photo ? '사진 바꾸기' : photo ? '다른 사진 선택' : '앨범에서 사진 선택'} icon="images-outline" disabled={task.busy} onPress={pick} />
      {/* A rejected pair can be the goal photo's fault (e.g. a different body framing): offer that too. */}
      {!isRef && task.error && !unavailable && <Button secondary title="목표 사진 바꾸기" icon="swap-horizontal-outline" disabled={task.busy} onPress={() => setStep('reference')} />}
    </Card>
    {!isRef && passed && score != null && <Card style={{ borderColor: colors.accent }}><Text style={{ color: colors.ink, fontWeight: '700' }}>사진이 등록됐어요</Text><Body>자세 일치도 {poseScoreText(score)}</Body></Card>}
    {!isRef && score != null && task.error && !unavailable && <Body muted>자세 일치도 {poseScoreText(score)}</Body>}
    <ErrorNotice message={task.error} retry={unavailable ? next : undefined} />
    <Card><Row style={{ alignItems: 'center' }}><Image source={illustrations.photoGuide} accessibilityLabel="좋은 사진 예시: 혼자, 정면, 몸의 윤곽이 보이는 옷" resizeMode="contain" style={{ width: 84, height: 112 }} /><View style={{ flex: 1, gap: 6 }}><Text style={{ color: colors.ink, fontWeight: '700' }}>사진 선택 팁</Text>{['혼자 나온 밝은 사진', '몸 윤곽이 보이는 옷'].map(text => <Body key={text} muted style={{ fontSize: 13 }}>• {text}</Body>)}</View></Row></Card>
  </Screen>;
}
