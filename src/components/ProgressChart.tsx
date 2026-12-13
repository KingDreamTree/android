/**
 * Monthly similarity chart: dynamic Y axis (with an "축 범위" note), smooth line, yellow area gradient,
 * a score label on every node and a glow on the latest one. Drawn at the measured width so text never stretches.
 */
import React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import type { ProgressRecord } from '../../shared/contracts';
import { colors, Text, type } from './ui';
import { FadeIn } from './motion';
import { progressLabelIndexes, progressMonth, sameProgressGoal } from '../lib/progress-history';
import { labelPlacement, progressChartModel } from '../lib/progress-chart';

const HEIGHT = 190;

export default function ProgressChart({ items }: { items: ProgressRecord[] }) {
  const [width, setWidth] = React.useState(0);
  const model = width ? progressChartModel(items, width, HEIGHT) : null;
  const labels = progressLabelIndexes(model?.points.length ?? 0);
  const description = (model?.points ?? []).map(({ item, score }) => `${progressMonth(item.measured_at)}${item.is_demo ? ' 예시' : ''} ${score == null ? '점수 없음' : `${score}점`}`).join(', ');
  const axisFull = model ? model.range.lo === 0 && model.range.hi === 100 : true;
  return <View style={{ gap: 6 }}>
    <View onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))} accessible accessibilityLabel={`월별 체형 유사도. ${description}`} style={{ height: HEIGHT }}>
      {model && <FadeIn><Svg width={width} height={HEIGHT}>
        <Defs>
          <LinearGradient id="progressArea" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={colors.accent} stopOpacity={0.32} /><Stop offset="1" stopColor={colors.accent} stopOpacity={0} /></LinearGradient>
        </Defs>
        {model.grid.map(g => <React.Fragment key={g.value}>
          <Line x1={30} x2={width - 16} y1={g.y} y2={g.y} stroke={colors.line} strokeDasharray={g.value === model.range.lo ? undefined : '3 4'} />
          <SvgText x={0} y={g.y + 4} fill={colors.muted} fontSize={10}>{g.value}</SvgText>
        </React.Fragment>)}
        {model.areas.map((d, i) => <Path key={`a${i}`} d={d} fill="url(#progressArea)" />)}
        {model.lines.map((d, i) => <Path key={`l${i}`} d={d} stroke={colors.accent} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
        {model.latest?.y != null && <Circle cx={model.latest.x} cy={model.latest.y} r={12} fill={colors.accent} opacity={0.22} />}
        {model.points.map((p, index) => {
          const latest = p === model.latest;
          return <React.Fragment key={p.item.record_id}>
            {p.y != null && <Circle cx={p.x} cy={p.y} r={latest ? 5.5 : 4} fill={latest ? colors.accent : colors.surface} stroke={colors.accent} strokeWidth={2} />}
            {p.y != null && p.score != null && (() => { const prev = model.points[index - 1]; const next = model.points[index + 1]; const at = labelPlacement(prev && sameProgressGoal(prev.item, p.item) ? prev.y : null, p.y, next && sameProgressGoal(next.item, p.item) ? next.y : null); return <SvgText x={p.x + at.dx} y={p.y + at.dy} textAnchor={at.anchor} fill={latest ? colors.accent : colors.ink} fontSize={latest ? 12 : 11} fontWeight={latest ? 'bold' : 'normal'}>{Math.round(p.score)}</SvgText>; })()}
            {labels.has(index) && <SvgText x={p.x} y={HEIGHT - 6} textAnchor="middle" fill={colors.muted} fontSize={11}>{progressMonth(p.item.measured_at)}</SvgText>}
          </React.Fragment>;
        })}
      </Svg></FadeIn>}
    </View>
    {model && !axisFull && <Text style={[type('caption'), { color: colors.muted, textAlign: 'right' }]}>표시 범위 {model.range.lo}–{model.range.hi}점</Text>}
  </View>;
}
