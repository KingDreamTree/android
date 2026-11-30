import type { ImageSourcePropType } from 'react-native';

// Static require paths make Metro include every photograph inside the APK/web export.
// These photos are demo assets supplied for this project, not server-side user uploads.
// Detail images are WebP with the long side at 1000px (two side-by-side on a 1080px-wide screen);
// list rows use 192px-wide thumbnails so the history list never decodes the full photo.
export const monthlyProgressAssets = new Map<string, ImageSourcePropType>([
  ['bundled-reference', require('../../assets/monthly-progress/target-reference.webp')],
  ['bundled-2026-09', require('../../assets/monthly-progress/2026-09-generated.webp')],
  ['bundled-2026-10', require('../../assets/monthly-progress/2026-10-original.jpg')],
  ['bundled-2026-11', require('../../assets/monthly-progress/2026-11-generated.webp')],
]);
export const monthlyProgressThumbs = new Map<string, ImageSourcePropType>([
  ['bundled-reference', require('../../assets/monthly-progress/thumbs/target-reference.webp')],
  ['bundled-2026-09', require('../../assets/monthly-progress/thumbs/2026-09-generated.webp')],
  ['bundled-2026-10', require('../../assets/monthly-progress/thumbs/2026-10-original.webp')],
  ['bundled-2026-11', require('../../assets/monthly-progress/thumbs/2026-11-generated.webp')],
]);
