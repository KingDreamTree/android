/**
 * Android react-native-svg builds an android.graphics.RadialGradient from the filled shape's size; a radius of
 * 0 throws "ending radius must be > 0" during the frame and crashes the app (seen with an animated mask ellipse
 * starting at rx/ry 0). Every gradient-filled radius / size that can reach 0 goes through this. Worklet-safe.
 */
export const MIN_SVG_RADIUS = 1;

export function safeRadius(value: number): number {
  'worklet';
  return Number.isFinite(value) && value > MIN_SVG_RADIUS ? value : MIN_SVG_RADIUS;
}
