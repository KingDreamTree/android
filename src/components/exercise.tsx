/**
 * Exercise visuals shared by the routine detail and the workout step view.
 * Catalog images (ExerciseDB CDN, 480×480 JPEG on white) sit in a light tile (Gray 100, radius 20, inner padding)
 * so a white square never jumps out of the dark UI. Loading = soft pulse skeleton; failure / no image = a muscle
 * group icon on the same tile.
 */
import React from 'react';
import { AppState, Image, Pressable, StyleSheet, View, type ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import type { RoutineExercise } from '../../shared/contracts';
import { colors, gray, radius, Text, type } from './ui';
import { PressableScale, Pulse, useReducedMotion } from './motion';
import { exerciseChips, exerciseImage, exerciseVideo } from '../lib/routine-view';
import { shouldPlayExerciseVideo } from '../lib/exercise-video';
import { localizePartKeys } from '../lib/part-names';
import { localExerciseArt } from '../data/exercise-art';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
/** Rough body-part icon for the fallback tile (Figma icon set: arm / leg / body). */
function muscleIcon(group: string | null | undefined): IconName {
  const g = group ?? '';
  if (/하체|다리|둔근|엉덩|허벅|종아리|대퇴|leg|glute/i.test(g)) return 'walk-outline';
  if (/팔|이두|삼두|전완|arm|bicep|tricep/i.test(g)) return 'barbell-outline';
  if (/유산소|cardio/i.test(g)) return 'heart-outline';
  return 'body-outline';
}

/**
 * Exercise art on a white card (radius 20) so the catalog's white background reads as the card itself — no second
 * tile frame. The height is capped (default 188dp) because catalog images carry a stock watermark: they are shown
 * as a reference figure, never blown up into a full-width hero. A bundled image mapped by exercise_ref
 * (src/data/exercise-art.ts) replaces the CDN image when present.
 */
export function ExerciseIllustration({ exercise, height = 188, square, rounded = radius.dayCard, style }: { exercise: Pick<RoutineExercise, 'image_url' | 'muscle_group' | 'name' | 'exercise_ref'>; /** fixed height, full width */ height?: number; /** square thumbnail size instead of a full-width card */ square?: number; rounded?: number; style?: StyleProp<ViewStyle> }) {
  const local = localExerciseArt(exercise.exercise_ref);
  const uri = local ? null : exerciseImage(exercise);
  const [state, setState] = React.useState<'loading' | 'ready' | 'failed'>(local || uri ? 'loading' : 'failed');
  React.useEffect(() => { setState(local || uri ? 'loading' : 'failed'); }, [uri, local]);
  const box: ViewStyle = square ? { width: square, height: square } : { width: '100%', height };
  const iconSize = Math.max(20, Math.round((square ?? height) * 0.3));
  return <View accessible accessibilityRole="image" accessibilityLabel={`${exercise.name} 동작 그림`} style={[box, { borderRadius: rounded, backgroundColor: gray[0], overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
    {state === 'loading' && <Pulse mode="opacity" cycles={6} style={StyleSheet.absoluteFill}><View style={{ flex: 1, backgroundColor: gray[100] }} /></Pulse>}
    {state === 'failed'
      ? <Ionicons name={muscleIcon(exercise.muscle_group)} size={iconSize} color={gray[500]} />
      : <Image source={local ?? { uri: uri! }} resizeMode="contain" onLoad={() => setState('ready')} onError={() => setState('failed')} style={{ width: '100%', height: '100%', opacity: state === 'ready' ? 1 : 0 }} />}
  </View>;
}

/** Measure against the scroll viewport, which excludes fixed headers and footers. */
export function useExerciseVideoVisibility(exerciseKey: number | undefined) {
  const scrollRef = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const videoRef = React.useRef<React.ComponentRef<typeof View>>(null);
  const [visibleKey, setVisibleKey] = React.useState<number>();
  const measurement = React.useRef(0);
  const measure = React.useCallback(() => {
    const viewport = scrollRef.current;
    const video = videoRef.current;
    const request = ++measurement.current;
    if (!viewport || !video || exerciseKey === undefined) return;
    viewport.measureInWindow((_x, top, _width, height) => {
      video.measureInWindow((_left, videoTop, _videoWidth, videoHeight) => {
        if (request !== measurement.current || video !== videoRef.current) return;
        const visible = height > 0 && videoHeight > 0 && videoTop < top + height && videoTop + videoHeight > top;
        setVisibleKey(visible ? exerciseKey : undefined);
      });
    });
  }, [exerciseKey]);
  return { scrollRef, measure, tile: { videoRef, onLayout: measure, visible: exerciseKey !== undefined && visibleKey === exerciseKey } };
}

export function ExerciseMotion({ exercise, height, tile, covered = false }: {
  exercise: RoutineExercise;
  height: number;
  tile: ReturnType<typeof useExerciseVideoVisibility>['tile'];
  covered?: boolean;
}) {
  const focused = useIsFocused();
  const [appActive, setAppActive] = React.useState(() => AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setAppActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  const uri = exerciseVideo(exercise);
  const active = focused && appActive && tile.visible && !covered;
  return <View ref={tile.videoRef} onLayout={tile.onLayout} collapsable={false} style={{ width: '100%', height, borderRadius: radius.dayCard, backgroundColor: gray[0], overflow: 'hidden' }}>
    <MotionTile key={`${exercise.order_index}:${uri}`} exercise={exercise} height={height} uri={uri} active={active} />
  </View>;
}

function MotionTile({ exercise, height, uri, active }: { exercise: RoutineExercise; height: number; uri: string | null; active: boolean }) {
  const reducedMotion = useReducedMotion();
  const [playRequested, setPlayRequested] = React.useState<boolean | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [firstFrame, setFirstFrame] = React.useState(false);
  const markFirstFrame = React.useCallback(() => setFirstFrame(true), []);
  const markFailed = React.useCallback(() => setFailed(true), []);
  // A released player must draw a new frame before replacing the cover.
  React.useLayoutEffect(() => {
    if (!active) {
      setFirstFrame(false);
      setFailed(false);
    }
  }, [active]);
  const playing = shouldPlayExerciseVideo({ uri, failed, active, reducedMotion, playRequested });
  const showVideo = active && firstFrame && !failed;
  const interactive = Boolean(uri) && active && !failed;
  return <>
    {uri && (playing || showVideo) && <SilentExerciseVideo uri={uri} playing={playing} onFrame={markFirstFrame} onFailure={markFailed} />}
    <View pointerEvents="none" importantForAccessibility={interactive || showVideo ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={interactive || showVideo} style={[StyleSheet.absoluteFill, { opacity: showVideo ? 0 : 1 }]}>
      <ExerciseIllustration exercise={exercise} height={height} />
    </View>
    {interactive && <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${exercise.name} 동작 영상 ${playing ? '일시정지' : '재생'}`}
      accessibilityState={{ busy: playing && !firstFrame }}
      accessibilityValue={{ text: playing ? (showVideo ? '재생 중' : '불러오는 중') : '일시정지됨' }}
      onPress={() => setPlayRequested(!playing)}
      style={StyleSheet.absoluteFill}
    >
      {!playing && <View pointerEvents="none" style={motionStyles.playIcon}><Ionicons name="play" size={20} color={gray[0]} /></View>}
    </Pressable>}
  </>;
}

function SilentExerciseVideo({ uri, playing, onFrame, onFailure }: { uri: string; playing: boolean; onFrame: () => void; onFailure: () => void }) {
  const player = useVideoPlayer({ uri, useCaching: true }, player => {
    player.audioMixingMode = 'mixWithOthers';
    player.muted = true;
    player.loop = true;
  });
  React.useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status }) => { if (status === 'error') onFailure(); });
    if (player.status === 'error') onFailure();
    return () => subscription.remove();
  }, [player, onFailure]);
  React.useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    <VideoView player={player} style={StyleSheet.absoluteFill} surfaceType="textureView" contentFit="contain" nativeControls={false} useExoShutter={false} onFirstFrameRender={onFrame} />
  </View>;
}

const motionStyles = StyleSheet.create({
  playIcon: { position: 'absolute', right: 10, bottom: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
});

/** Figma 상세보기 3 chips: small caption over a bold value, equal columns. */
export function StatChips({ exercise, style }: { exercise: Parameters<typeof exerciseChips>[0]; style?: StyleProp<ViewStyle> }) {
  const chips = exerciseChips(exercise);
  if (!chips.length) return null;
  return <View style={[{ flexDirection: 'row', gap: 8 }, style]}>{chips.map(chip => <View key={chip.label} accessible accessibilityLabel={`${chip.label} ${chip.value}`} style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, borderRadius: radius.control, backgroundColor: colors.raised, alignItems: 'center', gap: 2 }}>
    <Text style={[type('caption'), { color: colors.muted }]}>{chip.label}</Text>
    <Text style={[type('body1', 'bold'), { color: colors.ink, fontVariant: ['tabular-nums'] }]} numberOfLines={1} adjustsFontSizeToFit>{chip.value}</Text>
  </View>)}</View>;
}

/** Horizontal "다음 운동" card: name, muscle group, small illustration. Selected = yellow border. */
export function ExerciseMiniCard({ exercise, selected = false, done = false, onPress, width = 148 }: { exercise: RoutineExercise; selected?: boolean; done?: boolean; onPress?: () => void; width?: number }) {
  return <PressableScale haptic={onPress ? 'selection' : false} disabled={!onPress} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${exercise.name}${done ? ', 완료' : ''}`}
    style={{ width, padding: 12, gap: 8, borderRadius: radius.card, borderWidth: 1, borderColor: selected ? colors.accent : colors.line, backgroundColor: selected ? colors.selected : colors.surface }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
      {/* Fixed text height (2-line name + group) so every card's illustration starts on the same line (F-14). */}
      <View style={{ flex: 1, gap: 2, minHeight: 60 }}>
        <Text style={[type('body2', 'bold'), { color: colors.ink }]} numberOfLines={2}>{exercise.name}</Text>
        {exercise.muscle_group ? <Text style={[type('caption'), { color: colors.muted }]} numberOfLines={1}>{localizePartKeys(exercise.muscle_group)}</Text> : null}
      </View>
      {done && <Ionicons name="checkmark-circle" size={18} color={colors.successBase} />}
    </View>
    <ExerciseIllustration exercise={exercise} height={96} rounded={radius.control} />
  </PressableScale>;
}
