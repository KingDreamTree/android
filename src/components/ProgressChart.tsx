import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import type { ProgressRecord } from '../../shared/contracts';
import { colors } from './ui';
import { progressChart, progressMonth } from '../lib/progress-history';

export default function ProgressChart({ items }: { items: ProgressRecord[] }) {
  const points = progressChart(items);
  const labels = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);
  const description = points.map(({ item }) => `${item.measured_at}: ${item.similarity_score == null ? '점수 없음' : `${item.similarity_score}점`}`).join(', ');
  return <View accessible accessibilityLabel={`월별 체형 유사도. ${description}`}>
    <Svg width="100%" height={160} viewBox="0 0 330 160">
      {[0, 50, 100].map(score => <React.Fragment key={score}><Line x1={34} x2={310} y1={122 - score * .96} y2={122 - score * .96} stroke={colors.line} /><SvgText x={2} y={126 - score * .96} fill={colors.muted} fontSize={10}>{score}</SvgText></React.Fragment>)}
      {points.map((point, index) => {
        const prev = points[index - 1];
        return <React.Fragment key={point.item.record_id}>
          {point.y != null && prev?.y != null && prev.item.target_session_id === point.item.target_session_id && prev.item.score_source === point.item.score_source && <Line x1={prev.x} x2={point.x} y1={prev.y} y2={point.y} stroke={colors.accent} strokeWidth={2.5} />}
          {point.y != null && <Circle cx={point.x} cy={point.y} r={4} fill={colors.accent} />}
          {labels.has(index) && <SvgText x={point.x} y={149} textAnchor="middle" fill={colors.muted} fontSize={12}>{progressMonth(point.item.measured_at)}</SvgText>}
        </React.Fragment>;
      })}
    </Svg>
  </View>;
}
