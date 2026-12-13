export function shouldPlayExerciseVideo({
  uri, failed, active, reducedMotion, playRequested,
}: {
  uri: string | null;
  failed: boolean;
  active: boolean;
  reducedMotion: boolean;
  playRequested: boolean | null;
}): boolean {
  return Boolean(uri) && !failed && active && (playRequested ?? !reducedMotion);
}
