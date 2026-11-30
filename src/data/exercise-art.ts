import type { ImageSourcePropType } from 'react-native';

/**
 * exercise_ref → bundled illustration. Empty for now: catalog images (ExerciseDB CDN) are used.
 * To replace one (e.g. a watermark-free render for the demo routine), add
 *   ['<exercise_ref>', require('../../assets/exercises/<file>.webp')]
 * and every exercise screen picks it up — the local art always wins over the CDN image.
 */
export const EXERCISE_ART = new Map<string, ImageSourcePropType>([]);

export function localExerciseArt(ref: string | null | undefined): ImageSourcePropType | null {
  return ref ? EXERCISE_ART.get(ref) ?? null : null;
}
