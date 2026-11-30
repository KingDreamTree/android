/**
 * DAY 상세 (Figma 시안 2 "상세보기"): one focused exercise — big illustration on a light tile, three prescription
 * chips (weight only when the server gave one), RIR and load basis, guide/video — and the day's other exercises as
 * horizontal cards. Data: the current routine in AppState; nothing is fetched or changed here.
 */
import React from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import { Body, Button, Card, Empty, Header, Screen, Text, colors, radius, type } from '../components/ui';
import { ExerciseIllustration, ExerciseMiniCard, StatChips } from '../components/exercise';
import { enterAnimation, useReducedMotion } from '../components/motion';
import { useApp } from '../state/AppState';
import { dayFocus } from '../lib/home-state';
import { dayState, exerciseVideo, noteCoversRir, restNote } from '../lib/routine-view';
import { loadText } from '../lib/exercise-format';
import { localizePartKeys } from '../lib/part-names';
import type { RootNavigation, RootStackParams } from '../navigation';

export default function RoutineDayScreen() {
  const app = useApp(); const nav = useNavigation<RootNavigation>(); const route = useRoute<RouteProp<RootStackParams, 'RoutineDay'>>();
  const reduced = useReducedMotion();
  const routine = app.routine;
  const day = routine?.days.find(d => d.day_order === route.params.dayOrder) ?? null;
  const [index, setIndex] = React.useState(0);
  const exercise = day?.exercises[index] ?? null;
  const state = routine && day ? dayState(day.day_order, routine.progress) : 'upcoming';
  if (!routine || !day || !exercise) return <Screen><Header title="상세보기" back={() => nav.goBack()} /><Empty icon="barbell-outline" title="DAY 정보를 찾지 못했어요" text="루틴이 바뀌었을 수 있어요. 루틴 화면에서 다시 열어주세요." /></Screen>;
  const video = exerciseVideo(exercise);
  const footer = state === 'current' && !routine.progress.is_completed ? <Button title="오늘의 운동 시작" icon="play" onPress={() => nav.navigate('Workout')} /> : undefined;
  return <Screen footer={footer} header={<Header title="상세보기" back={() => nav.goBack()} />}>
    <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={[type('heading1', 'bold'), { color: colors.ink }]}>DAY {day.day_order}</Text>
      <Text style={[type('body2'), { color: colors.muted }]}>{[dayFocus(day), `운동 ${day.exercises.length}개`, day.estimated_duration_min ? `약 ${day.estimated_duration_min}분` : null].filter(Boolean).join(' · ')}</Text>
    </View>
    {/* key: the focused exercise re-enters when another one is picked */}
    <Animated.View key={exercise.order_index} entering={enterAnimation(reduced)} style={{ gap: 16 }}>
      <StatChips exercise={exercise} />
      {restNote(exercise) ? <Text style={[type('body2'), { color: colors.muted }]}>{restNote(exercise)}</Text> : null}
      <Card style={{ gap: 10, borderRadius: radius.dayCard }}>
        <View style={{ gap: 2 }}>
          <Text style={[type('heading2', 'bold'), { color: colors.ink }]}>{exercise.name}</Text>
          {exercise.muscle_group ? <Text style={[type('body2'), { color: colors.muted }]}>{localizePartKeys(exercise.muscle_group)}</Text> : null}
        </View>
        <ExerciseIllustration exercise={exercise} height={160} />
        {exercise.rir != null && !noteCoversRir(exercise.note) && <Body style={type('body2')}>약 {exercise.rir}회 더 할 수 있는 여유를 남기고 멈춰요.</Body>}
        {exercise.load_guide && <View style={{ backgroundColor: colors.raised, padding: 12, borderRadius: radius.control, gap: 4 }}>
          <Text style={[type('body2', 'bold'), { color: colors.accent }]}>무게 {loadText(exercise)}</Text>
          <Text style={[type('caption'), { color: colors.muted }]}>{localizePartKeys(exercise.load_guide.basis)} · 남은 횟수 기준에 맞춰 조절해주세요.</Text>
        </View>}
        {exercise.note ? <Body muted style={type('body2')}>{exercise.note}</Body> : null}
        {video && <Button variant="outline" title="자세 영상 보기" icon="play-circle-outline" onPress={() => void Linking.openURL(video)} />}
      </Card>
    </Animated.View>
    {day.exercises.length > 1 && <View style={{ gap: 10 }}>
      <Text style={[type('body1', 'bold'), { color: colors.ink }]}>이 DAY의 운동</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20 }} style={{ marginRight: -20 }}>
        {day.exercises.map((e, i) => <ExerciseMiniCard key={e.order_index} exercise={e} selected={i === index} onPress={() => setIndex(i)} />)}
      </ScrollView>
    </View>}
  </Screen>;
}
