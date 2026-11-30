import type { AnalysisResult, ProgressDetail, ProgressHistory } from '../../shared/contracts.ts';
import { getProgressHistory, getProgressRecord } from '../data/monthly-progress.ts';

// The December live demonstration follows the three bundled historical months.
export const LIVE_PROGRESS_MONTH = '2026-12';
export type CompletedProgressInput = {
  userId: string; sessionId: string; referenceUri: string; userUri: string; analysis: AnalysisResult;
};
type Snapshot = { version: 1; userId: string; signature: string; record: ProgressDetail };
export type CompletedProgressDeps = {
  read(userId: string): Promise<Snapshot | null>;
  write(userId: string, value: Snapshot): Promise<void>;
  remove(userId: string): Promise<void>;
  copyPhoto(uri: string, userId: string, key: string): Promise<string>;
  removePhoto(uri: string): Promise<void>;
};
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export function createCompletedProgress(deps: CompletedProgressDeps) {
  let queue: Promise<unknown> = Promise.resolve(); let sequence = 0;
  const generations = new Map<string, number>();
  const generation = (id: string) => generations.get(id) ?? 0;
  function serial<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.then(work); queue = next.catch(() => undefined); return next;
  }
  async function read(userId: string) {
    const saved = await deps.read(userId);
    if (saved && (saved.version !== 1 || saved.userId !== userId || saved.record.analysis.overall?.status !== 'DONE')) {
      throw new Error('저장된 변화 기록을 확인할 수 없어요.');
    }
    return saved;
  }
  async function removePhotos(record: ProgressDetail) {
    await Promise.allSettled([record.reference_photo, record.user_photo].map(photo =>
      photo?.signed_url ? deps.removePhoto(photo.signed_url) : Promise.resolve()));
  }
  return {
    save(input: CompletedProgressInput): Promise<boolean> {
      const captured = copy(input); const epoch = generation(input.userId);
      return serial(async () => {
        const overall = captured.analysis.overall;
        if (!captured.userId || !captured.sessionId || !captured.referenceUri || !captured.userUri || overall?.status !== 'DONE') {
          throw new Error('완료된 분석과 목표·사용자 사진이 있어야 변화 기록을 저장할 수 있어요.');
        }
        if (overall.similarity_score != null && (!Number.isFinite(overall.similarity_score) || overall.similarity_score < 0 || overall.similarity_score > 100)) {
          throw new Error('분석 점수를 확인할 수 없어요.');
        }
        const alive = () => { if (generation(captured.userId) !== epoch) throw new Error('로그인 계정이 변경되어 기록 저장을 중단했어요.'); };
        alive();
        const previous = await read(captured.userId);
        const signature = JSON.stringify(captured);
        if (previous?.signature === signature) return false;
        const savedUris: string[] = [];
        try {
          const attempt = `${Date.now()}-${++sequence}`;
          const reference = await deps.copyPhoto(captured.referenceUri, captured.userId, `${attempt}-reference`); savedUris.push(reference);
          const own = await deps.copyPhoto(captured.userUri, captured.userId, `${attempt}-user`); savedUris.push(own);
          alive();
          // Same goal series as the bundled months: progress-history.ts joins line/delta by target_session_id.
          const record: ProgressDetail = {
            record_id: LIVE_PROGRESS_MONTH, target_session_id: (await getProgressHistory()).target_session_id!,
            analysis_session_id: captured.sessionId, measured_at: `${LIVE_PROGRESS_MONTH}-01`,
            similarity_score: overall.similarity_score, score_source: overall.score_source,
            summary: overall.summary, is_demo: false,
            reference_photo: { photo_id: `saved-reference-${captured.sessionId}`, signed_url: reference, signed_url_expires_at: null },
            user_photo: { photo_id: `saved-user-${captured.sessionId}`, signed_url: own, signed_url_expires_at: null },
            analysis: captured.analysis,
          };
          await deps.write(captured.userId, { version: 1, userId: captured.userId, signature, record });
          if (previous) await removePhotos(previous.record);
          return true;
        } catch (error) {
          await Promise.allSettled(savedUris.map(uri => deps.removePhoto(uri)));
          throw error;
        }
      });
    },
    async history(userId: string | null, signal?: AbortSignal): Promise<ProgressHistory> {
      const base = await getProgressHistory(signal);
      if (!userId) return base;
      await queue; if (signal?.aborted) throw new Error('작업이 취소됐어요.');
      const saved = await read(userId);
      if (!saved) return base;
      const { analysis, reference_photo, ...row } = saved.record;
      return { ...base, items: [...base.items, copy(row)].sort((a, b) => a.measured_at.localeCompare(b.measured_at)) };
    },
    async detail(userId: string | null, id: string, signal?: AbortSignal): Promise<ProgressDetail> {
      if (id !== LIVE_PROGRESS_MONTH) return getProgressRecord(id, signal);
      await queue; if (signal?.aborted) throw new Error('작업이 취소됐어요.');
      const saved = userId ? await read(userId) : null;
      if (!saved) throw new Error('아직 12월 분석 기록이 없어요.');
      return copy(saved.record);
    },
    clear(userId: string) {
      // Invalidate in-flight copies immediately; then delete this account's local cache.
      generations.set(userId, generation(userId) + 1);
      return serial(async () => { const saved = await read(userId); await deps.remove(userId); if (saved) await removePhotos(saved.record); });
    },
  };
}
