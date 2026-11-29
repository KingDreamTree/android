import React, { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Badge, Body, Button, Card, ErrorNotice, Header, Label, Progress, Row, Screen, Title, colors, s } from '../components/ui';
import { useApp } from '../state/AppState';
import { api } from '../lib/api';
import { choosePhotos, comparePhotos, inspectPhoto, photoExists } from '../lib/photos';
import { useTask } from '../lib/useTask';
import { poseScoreText, uploadFailure } from '../lib/intake-flow';
import type { RootNavigation } from '../navigation';

export default function IntakeScreen() {
  const app = useApp(); const task = useTask(); const nav = useNavigation<RootNavigation>();
  const [step, setStep] = useState<'reference' | 'user'>(app.draft?.reference ? 'user' : 'reference');
  const photo = app.draft?.[step]; const isRef = step === 'reference';
  const [score, setScore] = useState<number | null>(null); const [unavailable, setUnavailable] = useState(false);
  // Passed and uploaded: show the pose score before moving on (web pose-success).
  const [passedState, setPassed] = useState(false);
  const passed = passedState && Boolean(app.draft?.uploaded); // a newly chosen photo resets uploaded
  const pick = () => void task.run(async () => {
    const [chosen] = await choosePhotos(); if (!chosen) return;
    await app.setPhoto(step, await inspectPhoto(chosen, 'UPLOAD'));
  });
  const next = () => void task.run(async signal => {
    setUnavailable(false); setScore(null); setPassed(false);
    if (isRef) { if (!photo || !await photoExists(photo)) throw new Error('사진을 다시 선택해주세요.'); setStep('user'); return; }
    const { reference, user } = app.draft || {};
    if (!reference || !user || !await photoExists(reference) || !await photoExists(user)) throw new Error('비교할 사진 두 장을 다시 선택해주세요.');
    const criteria = await api.criteria(); const check = comparePhotos(reference, user, criteria);
    setScore(check.pose_similarity);
    if (check.blocked) throw new Error(check.message);
    if (!app.draft) return;
    const config = await api.config();
    try { await api.photos(app.draft.sessionId, reference, user, check, app.draft.mode, config, signal); }
    catch (error) {
      // 503: the photo is fine, offer the same photo again instead of asking for a new one (web pose-unavailable).
      const failure = uploadFailure(error);
      setUnavailable(failure.kind === 'unavailable');
      throw new Error(failure.message);
    }
    if (signal.aborted) return;
    await app.updateDraft({ uploaded: true }); setPassed(true);
  });
  return <Screen footer={passed && !isRef ? <Button title="다음" onPress={() => nav.navigate('Inbody')} /> : <Button title={isRef ? '이 사진으로 비교할게요' : '자세 확인하고 다음으로'} disabled={!photo} busy={task.busy} onPress={next} />}>
    <Header title="내 몸 분석" back={() => isRef ? nav.goBack() : setStep('reference')} right={<Badge>{isRef ? '1' : '2'} / 3</Badge>} />
    <Progress value={isRef ? 33 : 66} />
    {app.config?.local_demo && <Body muted style={{ fontSize: 12 }}>로컬 체험에서는 사진을 등록해도 결과는 샘플로 표시됩니다. 실제 AI 분석은 실행하지 않습니다.</Body>}
    <Label>{isRef ? 'STEP 01 · 레퍼런스' : 'STEP 02 · 현재 사진'}</Label>
    <Title sub={isRef ? '원하는 체형의 사진을 선택해주세요. 한 사람의 어깨부터 다리까지 보이면 좋아요.' : '레퍼런스와 비슷한 방향·자세의 사진을 선택해주세요. 촬영 후 자세를 확인해드려요.'}>{isRef ? '어떤 모습에\n가까워지고 싶나요?' : '지금의 나를\n담아주세요.'}</Title>
    {isRef && <Card style={{ borderColor: '#FFE250' }}><Text style={{ color: colors.ink, fontWeight: '700' }}>레퍼런스 주의 사항</Text><Body muted style={{ fontSize: 13 }}>레퍼런스 사진에 나온 부위에 대해서만 루틴을 만들어요. 원하는 부위가 모두 보이는 사진으로 신중하게 골라주세요.</Body>{['배경과 인물이 잘 구분되는 사진을 권장해요.', '저해상도 이미지는 분석 정확도가 낮아질 수 있어요.', '여러 명이 함께 나온 사진은 피해주세요.'].map(text => <Body key={text} muted style={{ fontSize: 12 }}>• {text}</Body>)}</Card>}
    {!isRef && app.draft?.reference && <Row><Image source={{ uri: app.draft.reference.uri }} style={{ width: 52, height: 64, borderRadius: 10 }} resizeMode="cover" /><View style={{ flex: 1 }}><Body>이 자세와 비슷하게 맞춰주세요</Body><Body muted style={{ fontSize: 12 }}>레퍼런스에 나온 부위가 잘 보이도록 맞춰주세요</Body></View></Row>}
    <Card style={{ padding: 12 }}>
      {photo ? <Image accessibilityLabel={isRef ? '선택한 레퍼런스' : '선택한 내 사진'} source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 16, backgroundColor: '#333333' }} resizeMode="contain" /> : <View style={{ aspectRatio: 3 / 4, borderRadius: 16, backgroundColor: '#333333', alignItems: 'center', justifyContent: 'center', gap: 16 }}><Text style={{ fontSize: 54, color: '#B0B0B0' }}>＋</Text><Text style={s.subtitle}>{isRef ? '나의 레퍼런스' : '나의 현재 모습'}</Text><Body muted>밝은 곳에서 원하는 부위가 잘 보이도록</Body></View>}
      <Row><View style={{ flex: 1 }}><Button secondary title="사진 선택" icon="images-outline" disabled={task.busy} onPress={pick} /></View><View style={{ flex: 1 }}><Button secondary title="직접 촬영" icon="camera-outline" disabled={task.busy} onPress={() => nav.navigate('Capture', { kind: step })} /></View></Row>
    </Card>
    {!isRef && passed && score != null && <Card style={{ borderColor: colors.accent }}><Text style={{ color: colors.ink, fontWeight: '700' }}>사진이 등록됐어요</Text><Body>자세 일치도 {poseScoreText(score)}</Body><Body muted style={{ fontSize: 12 }}>다른 사진으로 바꾸려면 사진을 다시 선택해주세요.</Body></Card>}
    {!isRef && score != null && task.error && !unavailable && <Body muted>자세 일치도 {poseScoreText(score)}</Body>}
    <ErrorNotice message={task.error} retry={unavailable ? next : undefined} />
    <Body muted style={{ fontSize: 12 }}>몸의 윤곽이 잘 보이는 옷을 입고, 다른 사람이 나오지 않게 촬영해주세요. 자세가 많이 다르면 다시 촬영하도록 안내해요.</Body>
    {!isRef && <Badge>{app.draft?.mode === 'quick' ? '카메라 사진 · 빠른 비교 (부위별 점수 없음)' : '앨범 사진 · 부위별 정밀 비교'}</Badge>}
  </Screen>;
}
