import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AnalysisResult, ProgressDetail, ProgressHistory } from '../../shared/contracts';
import { getProgressHistory, getProgressRecord } from '../data/monthly-progress';
import { completedProgress } from '../lib/completed-progress-native';
import { progressFailureNotice } from '../lib/completed-progress';
import { photoExists } from '../lib/photos';
import { fetchServerPhoto } from './referencePhoto';
import { api, errorMessage } from '../lib/api';
import { useApp, type Draft } from './AppState';

type ProgressState = {
  history(signal?: AbortSignal): Promise<ProgressHistory>;
  detail(id: string, signal?: AbortSignal): Promise<ProgressDetail>;
  /** origin 'user': right after the user's own analysis (a failure shows a retryable notice); 'auto': background recovery (fails quietly) */
  save(analysis: AnalysisResult, draft: Draft, origin?: 'user' | 'auto'): Promise<boolean>;
  warning: string | null; retry(): Promise<void>;
};
// The standalone preview has bundled records only. The actual app provides account-scoped persistence.
const Context = createContext<ProgressState>({ history: getProgressHistory, detail: getProgressRecord,
  save: async () => false, warning: null, retry: async () => undefined });
export const useProgressRecords = () => useContext(Context);

export function ProgressProvider({ children }: React.PropsWithChildren) {
  const app = useApp(); const userId = app.user?.user_id ?? null;
  const owner = useRef(userId); owner.current = userId;
  const previous = useRef(userId);
  const latestDraft = useRef(app.draft); latestDraft.current = app.draft;
  const retryInput = useRef<{ userId: string; analysis: AnalysisResult; draft: Draft } | null>(null);
  const [revision, setRevision] = useState(0);
  const [failure, setFailure] = useState<{ userId: string; message: string } | null>(null);
  const save = useCallback(async (analysis: AnalysisResult, draft: Draft, origin: 'user' | 'auto' = 'user') => {
    if (!userId || owner.current !== userId) return false;
    retryInput.current = { userId, analysis, draft };
    try {
      // A draft restored from the server (new install, other device) has no on-device originals, and a picked
      // photo may have been cleaned up: use the local file only if it still exists, else this session's
      // server photo (downloaded only when the record actually needs saving).
      const local = async (photo?: Draft['reference']) => (photo && await photoExists(photo).catch(() => false) ? photo.uri : '');
      const [referenceUri, userUri] = await Promise.all([local(draft.reference), local(draft.user)]);
      const changed = await completedProgress.save({ userId, sessionId: draft.sessionId, referenceUri, userUri, analysis,
        fetchPhoto: async kind => (await fetchServerPhoto(draft.sessionId, kind))?.uri ?? null });
      if (owner.current === userId) { setFailure(null); if (changed) setRevision(value => value + 1); }
      return changed;
    } catch (error) {
      const message = progressFailureNotice(error, origin, errorMessage);
      if (owner.current === userId && message) setFailure({ userId, message });
      else if (__DEV__) console.warn('[progress] background save skipped:', errorMessage(error));
      return false; // Saving history must never restart or fail the completed analysis/routine flow.
    }
  }, [userId]);
  useEffect(() => {
    const before = previous.current; previous.current = userId;
    if (before && before !== userId) {
      retryInput.current = null;
      void completedProgress.clear(before).catch(() => undefined);
    }
  }, [userId]);

  // Recover a completion received by the existing app refresh after leaving Analyze/backgrounding.
  // Re-read DONE status and result; never snapshot an older visible result against newly uploaded photos.
  const recoveryKey = JSON.stringify([userId, app.session?.session_id, app.draft, app.analysis]);
  useEffect(() => {
    const draft = app.draft;
    if (!userId || app.analysis?.overall?.status !== 'DONE' || !draft?.started || !draft.uploaded || draft.sessionId !== app.session?.session_id) return;
    const controller = new AbortController();
    void (async () => {
      const progress = await api.progress(draft.sessionId, controller.signal);
      if (!progress.completed || controller.signal.aborted) return;
      const result = await api.analysis(draft.sessionId, controller.signal);
      const current = latestDraft.current;
      if (controller.signal.aborted || owner.current !== userId || current?.sessionId !== draft.sessionId
        || current.reference?.uri !== draft.reference?.uri || current.user?.uri !== draft.user?.uri) return;
      if (result.overall?.status === 'DONE') await save(result, draft, 'auto');
    })().catch(() => undefined); // Existing refresh/retry handles network reads; this does not run inference.
    return () => controller.abort();
  }, [recoveryKey, save]);
  const history = useCallback((signal?: AbortSignal) => completedProgress.history(userId, signal), [userId, revision]);
  const detail = useCallback((id: string, signal?: AbortSignal) => completedProgress.detail(userId, id, signal), [userId, revision]);
  const retry = useCallback(async () => {
    const input = retryInput.current;
    if (input && input.userId === userId) await save(input.analysis, input.draft);
  }, [userId, save]);
  const value = useMemo(() => ({ history, detail, save, warning: failure?.userId === userId ? failure.message : null, retry }),
    [history, detail, save, failure, userId, retry]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
