/**
 * When the brand intro may leave and the real content appear (pure, node --test).
 *
 * The intro must have played. For a signed-in user going to the main tabs, it also waits for the first data
 * sync so Home opens on its settled state instead of a skeleton (or partial states). A slow network never
 * blocks: after SYNC_WAIT_MS past the intro the content shows anyway (Home then shows its skeleton until the
 * sync lands; the intro shows a spinner meanwhile). Onboarding and login do not depend on the sync.
 */
export const SYNC_WAIT_MS = 2000;

export type GateInput = {
  ready: boolean; introPlayed: boolean; signedIn: boolean; onboardingSeen: boolean; synced: boolean;
  /** SYNC_WAIT_MS have passed since the intro finished */ syncWaitOver: boolean;
};

export function contentReady(i: GateInput): boolean {
  if (!i.ready || !i.introPlayed) return false;
  if (!i.signedIn || !i.onboardingSeen) return true;
  return i.synced || i.syncWaitOver;
}
