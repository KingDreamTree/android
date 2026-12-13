import React, { useCallback } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Body, Card, Collapsible, ErrorNotice, FeedbackBadge, Header, Row, Screen, Title, colors, metric, s, Text } from '../components/ui';
import { gapTone, judgedParts, scoreBasisText, scoreExplanation } from '../lib/analysis-format';
import { AnimatedNumber, ScoreRing } from '../components/motion';
import ProgressPhoto from '../components/ProgressPhoto';
import { useProgressRecords } from '../state/ProgressState';
import { useProgressData } from '../lib/useProgressData';
import { progressDate, progressMonth, validProgressScore } from '../lib/progress-history';
import { displayPartName } from '../lib/analysis-format';
import { partNameKo } from '../lib/part-names';
import { readableReason } from '../lib/reason-text';
import type { RootStackParams } from '../navigation';

export default function ProgressDetailScreen({ route, navigation }: NativeStackScreenProps<RootStackParams, 'ProgressDetail'>) {
  const progressRecords = useProgressRecords();
  const load = useCallback((signal: AbortSignal) => progressRecords.detail(route.params.recordId, signal), [route.params.recordId, progressRecords.detail]);
  const { data, busy, error, refresh } = useProgressData(load);
  const result = data?.analysis; const overall = result?.overall;
  const score = overall?.similarity_score ?? null;
  return <Screen refreshing={busy} onRefresh={refresh} header={<Header title={data ? `${progressMonth(data.measured_at)} 분석 결과` : '월별 분석 결과'} back={() => navigation.goBack()} right={data?.is_demo ? <Badge tone="neutral" style={{ alignSelf: 'center' }}>예시</Badge> : undefined} />}>
    <ErrorNotice message={error} retry={refresh} />
    {busy && !data && <ActivityIndicator color={colors.accent} accessibilityLabel="분석 결과를 불러오는 중" />}
    {data && result && <>
      <Title sub={`${progressDate(data.measured_at)} 사진 기준`}>목표 사진과 비교</Title>
      <Card style={{ alignItems: 'center' }}>
        <Body muted>체형 유사도</Body>
        {validProgressScore(score)
          ? <ScoreRing score={score} size={188} stroke={10} accessibilityLabel={`체형 유사도${data.is_demo ? ' 예시' : ''} ${score}점, 100점 만점`}>
            <AnimatedNumber value={Math.round(score)} style={[metric.xl, { color: colors.ink }]} delay={200} />
            <Text style={{ fontSize: 13, color: colors.muted }}>/ 100</Text>
          </ScoreRing>
          : <ScoreRing score={null} size={188} stroke={10} accessibilityLabel="비교 가능한 유사도 점수가 없어요"><Text style={[metric.xl, { color: colors.muted }]}>—</Text></ScoreRing>}
        {/* User wording in the hero; the scorer's formula text lives in the folded detail below. */}
        <Body muted style={{ fontSize: 13, textAlign: 'center' }}>{data.is_demo ? '시연용 예시 점수예요.' : scoreBasisText(judgedParts(result.parts).length)}</Body>
      </Card>
      <Card><Row style={{ alignItems: 'flex-start' }}><ProgressPhoto photo={data.reference_photo} title="목표 사진" /><ProgressPhoto photo={data.user_photo} title={`${progressMonth(data.measured_at)} 사진`} /></Row></Card>
      <Card><Text accessibilityRole="header" style={[s.subtitle, { color: colors.accent }]}>AI 분석 총평</Text><Body>{overall?.summary || '이 기록에는 저장된 총평이 없어요.'}</Body></Card>
      {overall?.key_differences?.length ? <Card><Text style={s.subtitle}>주요 차이</Text>{overall.key_differences.map((text, i) => <Body key={i}>{text}</Body>)}</Card> : null}
      {result.parts.map(part => { const gap = gapTone(part.gap_level); return <Card key={part.class_name}><Row><Text style={[s.subtitle, { flex: 1 }]}>{partNameKo(part.class_name, [part])}</Text>{gap.tone === 'neutral' ? <Badge>{gap.label}</Badge> : <FeedbackBadge tone={gap.tone}>{gap.label}</FeedbackBadge>}</Row><Body>{part.assessment || readableReason(part.blocked_reason, '사진으로 판단하기 어려워요') || '비교하기 어려운 부위예요.'}</Body>{part.differences.map((text, i) => <Body muted key={i}>• {text}</Body>)}</Card>; })}
      {overall?.realistic_direction?.summary && <Card><Text style={s.subtitle}>앞으로의 운동 방향</Text><Body>{overall.realistic_direction.summary}</Body></Card>}
      <Collapsible title="점수 계산 방식 자세히 보기"><Card><Body muted style={{ fontSize: 13 }}>{scoreExplanation(overall?.score_rationale, judgedParts(result.parts).length)}</Body></Card></Collapsible>
      {overall?.comparison_limitations?.map((text, i) => <Body muted key={i}>{text}</Body>)}
    </>}
  </Screen>;
}
