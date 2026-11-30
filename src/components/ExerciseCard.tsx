import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Body, Card, Row, colors, s, Text } from './ui';
import type { RoutineExercise } from '../../shared/contracts';
import { exerciseSummary, loadText } from '../lib/exercise-format';
import { localizePartKeys } from '../lib/part-names';
import { noteCoversRir } from '../lib/routine-view';
import { ExerciseIllustration } from './exercise';

export default function ExerciseCard({ exercise: e, checked, onToggle }: { exercise: RoutineExercise; checked?: boolean; onToggle?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const media = e.video_url?.startsWith('https://') ? e.video_url : null;
  return <Card style={checked ? { backgroundColor: colors.selected, borderColor: colors.accent } : undefined}>
    <Row>{e.image_url?.startsWith('https://') && <ExerciseIllustration exercise={e} square={62} rounded={12} />}<View style={{ flex: 1, gap: 5 }}><Text style={[s.subtitle, { fontSize: 17 }]}>{e.name}</Text><Body muted>{exerciseSummary(e)}</Body>{e.muscle_group ? <Text style={{ fontSize: 12, color: colors.muted }}>{localizePartKeys(e.muscle_group)}</Text> : null}</View>{onToggle && <Pressable accessibilityRole="checkbox" accessibilityLabel={`${e.name} 완료`} accessibilityState={{ checked }} onPress={onToggle} style={{ padding: 10, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={checked ? colors.accent : colors.subtle} /></Pressable>}</Row>
    {e.rir != null && !noteCoversRir(e.note) && <Body style={{ fontSize: 13 }}>약 {e.rir}회 더 할 수 있는 여유를 남겨주세요.</Body>}
    {e.load_guide && <View style={{ backgroundColor: colors.raised, padding: 12, borderRadius: 12, gap: 5 }}><Text style={{ color: colors.accent, fontWeight: '700' }}>무게 {loadText(e)}</Text><Body muted style={{ fontSize: 12 }}>{localizePartKeys(e.load_guide.basis)} · 위의 남은 횟수 기준에 맞춰 조절해주세요.</Body></View>}
    {(e.note || media) && <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontWeight: '600' }}>운동 가이드 {expanded ? '접기 −' : '보기 +'}</Text></Pressable>}
    {expanded && <>{e.note && <Body muted>{e.note}</Body>}{media && <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(media)} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ fontWeight: '700', color: colors.accent }}>자세 영상 열기 ↗</Text></Pressable>}</>}
  </Card>;
}
