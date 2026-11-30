/**
 * Exercise visuals shared by the routine detail and the workout step view.
 * Catalog images (ExerciseDB CDN, 480×480 JPEG on white) sit in a light tile (Gray 100, radius 20, inner padding)
 * so a white square never jumps out of the dark UI. Loading = soft pulse skeleton; failure / no image = a muscle
 * group icon on the same tile.
 */
import React from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RoutineExercise } from '../../shared/contracts';
import { colors, gray, radius, Text, type } from './ui';
import { PressableScale, Pulse } from './motion';
import { exerciseChips, exerciseImage } from '../lib/routine-view';
import { localizePartKeys } from '../lib/part-names';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
/** Rough body-part icon for the fallback tile (Figma icon set: arm / leg / body). */
function muscleIcon(group: string | null | undefined): IconName {
  const g = group ?? '';
  if (/하체|다리|둔근|엉덩|허벅|종아리|대퇴|leg|glute/i.test(g)) return 'walk-outline';
  if (/팔|이두|삼두|전완|arm|bicep|tricep/i.test(g)) return 'barbell-outline';
  if (/유산소|cardio/i.test(g)) return 'heart-outline';
  return 'body-outline';
}

export function ExerciseIllustration({ exercise, size, rounded = radius.dayCard, padding, style }: { exercise: Pick<RoutineExercise, 'image_url' | 'muscle_group' | 'name'>; size: number | '100%'; rounded?: number; padding?: number; style?: StyleProp<ViewStyle> }) {
  const uri = exerciseImage(exercise);
  const [state, setState] = React.useState<'loading' | 'ready' | 'failed'>(uri ? 'loading' : 'failed');
  React.useEffect(() => { setState(uri ? 'loading' : 'failed'); }, [uri]);
  const inset = padding ?? (typeof size === 'number' ? Math.round(size * 0.08) : 16);
  const iconSize = typeof size === 'number' ? Math.max(20, Math.round(size * 0.32)) : 56;
  return <View accessible accessibilityRole="image" accessibilityLabel={`${exercise.name} 동작 그림`} style={[{ width: size, aspectRatio: 1, borderRadius: rounded, backgroundColor: gray[100], padding: inset, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
    {state === 'loading' && <Pulse mode="opacity" cycles={6} style={{ position: 'absolute', top: inset, left: inset, right: inset, bottom: inset }}><View style={{ flex: 1, borderRadius: Math.max(8, rounded - inset), backgroundColor: gray[200] }} /></Pulse>}
    {state === 'failed'
      ? <Ionicons name={muscleIcon(exercise.muscle_group)} size={iconSize} color={gray[500]} />
      : <Image source={{ uri: uri! }} resizeMode="contain" onLoad={() => setState('ready')} onError={() => setState('failed')} style={{ width: '100%', height: '100%', opacity: state === 'ready' ? 1 : 0 }} />}
  </View>;
}

/** Figma 상세보기 3 chips: small caption over a bold value, equal columns. */
export function StatChips({ exercise, style }: { exercise: Parameters<typeof exerciseChips>[0]; style?: StyleProp<ViewStyle> }) {
  const chips = exerciseChips(exercise);
  if (!chips.length) return null;
  return <View style={[{ flexDirection: 'row', gap: 8 }, style]}>{chips.map(chip => <View key={chip.label} accessible accessibilityLabel={`${chip.label} ${chip.value}`} style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 8, borderRadius: radius.control, backgroundColor: colors.raised, alignItems: 'center', gap: 2 }}>
    <Text style={[type('caption'), { color: colors.muted }]}>{chip.label}</Text>
    <Text style={[type('body1', 'bold'), { color: colors.ink, fontVariant: ['tabular-nums'] }]} numberOfLines={1} adjustsFontSizeToFit>{chip.value}</Text>
  </View>)}</View>;
}

/** Horizontal "다음 운동" card: name, muscle group, small illustration. Selected = yellow border. */
export function ExerciseMiniCard({ exercise, selected = false, done = false, onPress, width = 148 }: { exercise: RoutineExercise; selected?: boolean; done?: boolean; onPress?: () => void; width?: number }) {
  return <PressableScale haptic={onPress ? 'selection' : false} disabled={!onPress} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${exercise.name}${done ? ', 완료' : ''}`}
    style={{ width, padding: 12, gap: 8, borderRadius: radius.card, borderWidth: 1, borderColor: selected ? colors.accent : colors.line, backgroundColor: selected ? colors.selected : colors.surface }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type('body2', 'bold'), { color: colors.ink }]} numberOfLines={2}>{exercise.name}</Text>
        {exercise.muscle_group ? <Text style={[type('caption'), { color: colors.muted }]} numberOfLines={1}>{localizePartKeys(exercise.muscle_group)}</Text> : null}
      </View>
      {done && <Ionicons name="checkmark-circle" size={18} color={colors.successBase} />}
    </View>
    <ExerciseIllustration exercise={exercise} size="100%" rounded={radius.control} padding={6} />
  </PressableScale>;
}
