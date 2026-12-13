import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shouldPlayExerciseVideo } from './exercise-video.ts';

const visible = {
  uri: 'https://cdn.exercisedb.dev/demo.mp4',
  failed: false,
  active: true,
  reducedMotion: false,
  playRequested: null,
};

test('visible videos autoplay unless paused or reduced motion is enabled', () => {
  assert.equal(shouldPlayExerciseVideo(visible), true);
  assert.equal(shouldPlayExerciseVideo({ ...visible, playRequested: false }), false);
  assert.equal(shouldPlayExerciseVideo({ ...visible, reducedMotion: true }), false);
  assert.equal(shouldPlayExerciseVideo({ ...visible, reducedMotion: true, playRequested: true }), true);
});

test('a missing, failed or inactive video stays stopped even on a play request', () => {
  const requested = { ...visible, playRequested: true };
  assert.equal(shouldPlayExerciseVideo({ ...requested, uri: null }), false);
  assert.equal(shouldPlayExerciseVideo({ ...requested, failed: true }), false);
  assert.equal(shouldPlayExerciseVideo({ ...requested, active: false }), false);
});
