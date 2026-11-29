import React, { useCallback } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Badge, Body, Card, ErrorNotice, Header, Row, Screen, Title, colors, s } from '../components/ui';
import ProgressPhoto from '../components/ProgressPhoto';
import { api } from '../lib/api';
import { useProgressData } from '../lib/useProgressData';
import { progressDate, progressMonth, validProgressScore } from '../lib/progress-history';
import { displayPartName } from '../lib/analysis-format';
import type { RootStackParams } from '../navigation';

export default function ProgressDetailScreen({ route, navigation }: NativeStackScreenProps<RootStackParams, 'ProgressDetail'>) {
  const load = useCallback((signal: AbortSignal) => api.progressRecord(route.params.recordId, signal), [route.params.recordId]);
  const { data, busy, error, refresh } = useProgressData(load);
  const result = data?.analysis; const overall = result?.overall;
  const score = overall?.similarity_score ?? null;
  return <Screen refreshing={busy} onRefresh={refresh}>
    <Header title={data ? `${progressMonth(data.measured_at)} 분석 결과` : '월별 분석 결과'} back={() => navigation.goBack()} />
    <ErrorNotice message={error} retry={refresh} />
    {busy && !data && <ActivityIndicator color={colors.accent} accessibilityLabel="분석 결과를 불러오는 중" />}
    {data && result && <>
      {data.is_demo && <Badge>{overall?.score_source === 'DEMO' ? '시연용 예시 데이터 · 실제 분석 아님' : '시연용 사진으로 분석한 기록'}</Badge>}
      <Title sub={`${progressDate(data.measured_at)} 사진 기준`}>목표 레퍼런스와의 비교</Title>
      <Card style={{ alignItems: 'center' }}>
        <Body muted>체형 유사도</Body>
        <View accessible accessibilityLabel={validProgressScore(score) ? `체형 유사도 ${score}점, 100점 만점` : '비교 가능한 유사도 점수가 없어요'} style={{ width: 188, height: 188, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={188} height={188} style={{ position: 'absolute' }}><Circle cx={94} cy={94} r={81} fill="none" stroke={colors.raised} strokeWidth={9} />{validProgressScore(score) && <Circle cx={94} cy={94} r={81} fill="none" stroke={colors.accent} strokeWidth={9} strokeLinecap="round" strokeDasharray={`${score / 100 * 509} 509`} rotation={-90} origin="94, 94" />}</Svg>
          <Text style={{ fontSize: 54, color: colors.ink, fontWeight: '600' }}>{validProgressScore(score) ? Math.round(score) : '—'}<Text style={{ fontSize: 16, color: colors.muted }}> / 100</Text></Text>
        </View>
        {overall?.score_rationale && <Body muted style={{ fontSize: 13 }}>{overall.score_rationale}</Body>}
      </Card>
      <Card><Row style={{ alignItems: 'flex-start' }}><ProgressPhoto photo={data.reference_photo} title="처음 목표 이미지" /><ProgressPhoto photo={data.user_photo} title={`${progressMonth(data.measured_at)} 사진`} /></Row></Card>
      <Card><Text accessibilityRole="header" style={[s.subtitle, { color: colors.accent }]}>{overall?.score_source === 'DEMO' ? 'AI 분석 총평 · 시연 예시' : 'AI 분석 총평'}</Text><Body>{overall?.summary || '이 기록에는 저장된 총평이 없어요.'}</Body></Card>
      {overall?.key_differences?.length ? <Card><Text style={s.subtitle}>주요 차이</Text>{overall.key_differences.map((text, i) => <Body key={i}>{text}</Body>)}</Card> : null}
      {result.parts.map(part => <Card key={part.class_name}><Text style={s.subtitle}>{displayPartName(part.name_ko || part.class_name)}</Text><Body>{part.assessment || part.blocked_reason || '비교하기 어려운 부위예요.'}</Body>{part.differences.map((text, i) => <Body muted key={i}>{text}</Body>)}</Card>)}
      {overall?.realistic_direction?.summary && <Card><Text style={s.subtitle}>앞으로의 운동 방향</Text><Body>{overall.realistic_direction.summary}</Body></Card>}
      {overall?.comparison_limitations?.map((text, i) => <Body muted key={i}>{text}</Body>)}
      <Body muted style={{ fontSize: 12 }}>{result.disclaimer}</Body>
    </>}
  </Screen>;
}
