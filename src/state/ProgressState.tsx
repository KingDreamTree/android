import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AnalysisResult, ProgressDetail, ProgressHistory } from '../../shared/contracts';
import { getProgressHistory, getProgressRecord } from '../data/monthly-progress';
import { completedProgress } from '../lib/completed-progress-native';
import { api, errorMessage } from '../lib/api';
import { useApp, type Draft } from './AppState';

type ProgressState = {
  history(signal?: AbortSignal): Promise<ProgressHistory>;
  detail(id: string, signal?: AbortSignal): Promise<ProgressDetail>;
  save(analysis: AnalysisResult, draft: Draft): Promise<boolean>;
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
  const save = useCallback(async (analysis: AnalysisResult, draft: Draft) => {
    if (!userId || owner.current !== userId) return false;
    retryInput.current = { userId, analysis, draft };
    try {
      const changed = await completedProgress.save({ userId, sessionId: draft.sessionId,
        referenceUri: draft.reference?.uri ?? '', userUri: draft.user?.uri ?? '', analysis });
      if (owner.current === userId) { setFailure(null); if (changed) setRevision(value => value + 1); }
      return changed;
    } catch (error) {
      if (owner.current === userId) setFailure({ userId, message: `분석은 완료됐지만 변화 기록을 저장하지 못했어요. ${errorMessage(error)}` });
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
      if (result.overall?.status === 'DONE') await save(result, draft);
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
