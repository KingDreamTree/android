import React, { useCallback } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Body, Button, Card, Empty, ErrorNotice, FeedbackBadge, Header, Row, Screen, Title, colors, metric, numeric, s, Text, type } from '../components/ui';
import { AnimatedNumber } from '../components/motion';
import { PressableScale } from '../components/motion';
import { deltaTone } from '../lib/progress-chart';
import ProgressChart from '../components/ProgressChart';
import ProgressPhoto from '../components/ProgressPhoto';
import { useProgressRecords } from '../state/ProgressState';
import { useProgressData } from '../lib/useProgressData';
import { progressDate, progressStats, validProgressScore } from '../lib/progress-history';
import type { RootNavigation } from '../navigation';

export default function ProgressScreen() {
  const nav = useNavigation<RootNavigation>();
  const progressRecords = useProgressRecords();
  const load = useCallback((signal: AbortSignal) => progressRecords.history(signal), [progressRecords.history]);
  const { data, busy, error, refresh } = useProgressData(load);
  const { sorted, latest, delta } = progressStats(data?.items ?? []);
  return <Screen refreshing={busy} onRefresh={refresh} header={<Header title="변화 기록" back={nav.canGoBack() ? () => nav.goBack() : undefined} />}>
    <Title sub="같은 목표 레퍼런스를 기준으로, 매달의 변화를 확인해요.">목표에 가까워지는 나</Title>
    <ErrorNotice message={error} retry={refresh} />
    <ErrorNotice message={progressRecords.warning} retry={() => void progressRecords.retry()} />
    {busy && !data && <ActivityIndicator color={colors.accent} accessibilityLabel="변화 기록을 불러오는 중" />}
    {!busy && !error && !latest && <Empty icon="trending-up-outline" title="아직 월별 기록이 없어요" text="저장된 월별 분석 결과가 여기에 쌓여요." />}
    {latest && <>
      <Card>
        <Body muted>목표 레퍼런스 체형 유사도</Body>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          {validProgressScore(latest.similarity_score)
            ? <AnimatedNumber value={Math.round(latest.similarity_score)} suffix=" / 100" accessibilityLabel={`최근 체형 유사도 ${latest.similarity_score}점, 100점 만점`} style={[metric.xl, { color: colors.accent }]} suffixStyle={{ fontSize: 16, color: colors.muted }} />
            : <Text accessibilityLabel="최근 기록의 유사도 점수 없음" style={[metric.xl, { color: colors.muted }]}>—</Text>}
          <View style={{ gap: 6, alignItems: 'flex-end' }}><Body muted style={{ fontSize: 12 }}>{progressDate(latest.measured_at)}</Body><DeltaBadge delta={delta} /></View>
        </Row>
        <ProgressChart items={sorted} />
        <Body muted style={{ fontSize: 12 }}>비교 가능한 부위 기준이에요. 촬영 자세·조명·옷차림에 따라 점수가 달라질 수 있어요.</Body>
      </Card>
      <Text accessibilityRole="header" style={s.subtitle}>월별 분석 기록</Text>
      {[...sorted].reverse().map(record => <PressableScale key={record.record_id} accessibilityRole="button" accessibilityLabel={`${progressDate(record.measured_at)} 분석 결과, ${record.similarity_score == null ? '점수 없음' : `${record.similarity_score}점`}`} onPress={() => nav.navigate('ProgressDetail', { recordId: record.record_id })} scaleTo={0.985} style={s.card}>
        <Row><ProgressPhoto photo={record.user_photo} title={`${progressDate(record.measured_at)} 사진`} compact /><View style={{ flex: 1, gap: 6 }}><Text style={[type('body1', 'medium'), { color: colors.ink }]}>{progressDate(record.measured_at)}</Text><Body muted style={{ fontSize: 12 }}>분석 결과 보기</Body></View><Text style={[type('heading2', 'bold'), numeric, { color: colors.accent }]}>{record.similarity_score == null ? '—' : `${Math.round(record.similarity_score)}점`}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} /></Row>
      </PressableScale>)}
    </>}
    {nav.getState().routeNames.includes('History') && <Button secondary title="운동·루틴 변경 내역 보기" onPress={() => nav.navigate('History')} />}
  </Screen>;
}

/** 첫 기록 대비 변화: up = green, down = warning (never red — a dip is information, not an error). */
function DeltaBadge({ delta }: { delta: number | null }) {
  const tone = deltaTone(delta);
  if (!tone) return null;
  return tone.tone === 'neutral' ? <Body muted style={{ fontSize: 12 }}>첫 기록 대비 {tone.text}</Body> : <FeedbackBadge tone={tone.tone}>{`첫 기록 대비 ${tone.text}`}</FeedbackBadge>;
}
