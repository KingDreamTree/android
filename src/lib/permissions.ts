// Gallery permission decision. Pure (tested in Node); the screen layer shows the dialogs.
export type PermissionState = { granted: boolean; canAskAgain: boolean };
/** granted → pick; denied but askable → explain; permanently denied → offer the system settings. */
export function galleryAction(state: PermissionState): 'pick' | 'denied' | 'open-settings' {
  if (state.granted) return 'pick';
  return state.canAskAgain ? 'denied' : 'open-settings';
}
export const GALLERY_DENIED = '사진 접근을 허용해야 사진을 고를 수 있어요.';
export const GALLERY_SETTINGS_TITLE = '사진 접근 권한이 꺼져 있어요';
export const GALLERY_SETTINGS_BODY = '설정 > 권한에서 사진 접근을 허용하면 사진을 고를 수 있어요.';
