import type { ImageSourcePropType } from 'react-native';

// Static require paths make Metro include every photograph inside the APK/web export.
// These photos are demo assets supplied for this project, not server-side user uploads.
export const monthlyProgressAssets = new Map<string, ImageSourcePropType>([
  ['bundled-reference', require('../../assets/monthly-progress/target-reference.png')],
  ['bundled-2026-09', require('../../assets/monthly-progress/2026-09-generated.png')],
  ['bundled-2026-10', require('../../assets/monthly-progress/2026-10-original.jpg')],
  ['bundled-2026-11', require('../../assets/monthly-progress/2026-11-generated.png')],
]);
