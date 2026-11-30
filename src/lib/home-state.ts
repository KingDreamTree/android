// Home dashboard state. Pure (no React Native imports) so it runs under `node --test`.
// Everything here is derived from real app data; when a value is missing the result says so (null / empty),
// never a made-up number.
import type { ProgressRecord, RoutineDay, RoutineProgress } from '../../shared/contracts';
import { progressStats, sameProgressGoal, validProgressScore } from './progress-history.ts';
import { localizePartKeys } from './part-names.ts';

export type HomeStage = 'before' | 'analyzing' | 'analyzed' | 'routine' | 'completed';
export type AnalyzingPhase = 'preparing' | 'running' | 'failed';

export type HomeInput = {
  hasSession: boolean;
  draft: { started?: boolean; uploaded?: boolean; reference?: unknown; user?: unknown } | null;
  /** a DONE analysis is in hand */
  analysisDone: boolean;
  /** session.steps.analysis.overall_status */
  analysisStatus: string | null | undefined;
  routine: { progress: RoutineProgress } | null;
};

/**
 * routine (completed or not) > analysis done > something started in this session > nothing yet.
 * A routine always wins: it only exists after a finished analysis.
 */
export function homeStage(input: HomeInput): HomeStage {
  if (input.routine) return input.routine.progress.is_completed ? 'completed' : 'routine';
  if (input.analysisDone) return 'analyzed';
  const draft = input.draft;
  const begun = Boolean(draft?.started || draft?.uploaded || draft?.reference || draft?.user || input.analysisStatus);
  return input.hasSession && begun ? 'analyzing' : 'before';
}

export function analyzingPhase(input: Pick<HomeInput, 'draft' | 'analysisStatus'>): AnalyzingPhase {
  if (input.analysisStatus === 'FAILED') return 'failed';
  if (input.draft?.started || input.analysisStatus) return 'running';
  return 'preparing';
}

/** Server routines run 4 one-week cycles. */
export const ROUTINE_WEEKS = 4;

/** One line under the wordmark, e.g. "2주차 루틴 진행 중". */
export function homeStatusLine(stage: HomeStage, input: { phase?: AnalyzingPhase; progress?: RoutineProgress | null }): string {
  switch (stage) {
    case 'before': return '체형 분석부터 시작해요';
    case 'analyzing': return input.phase === 'failed' ? '분석을 다시 확인해주세요' : input.phase === 'running' ? 'AI가 체형을 분석하고 있어요' : '사진 등록을 이어서 진행해요';
    case 'analyzed': return '분석 완료 · 루틴을 만들 차례예요';
    case 'routine': {
      const week = Math.min(ROUTINE_WEEKS, Math.max(1, input.progress?.cycle_no ?? 1));
      return `${week}주차 루틴 진행 중`;
    }
    case 'completed': return '4주 루틴 완주 · 변화를 확인해보세요';
  }
}

export type WeekDot = 'done' | 'next' | 'todo';
/**
 * This week's check strip: one dot per training day. Within a cycle, next_day_order is the next day to do,
 * so the days before it are done. A completed routine shows every day done.
 */
export function weekStrip(progress: RoutineProgress, daysPerWeek: number): WeekDot[] {
  const days = Math.min(7, Math.max(1, Math.round(daysPerWeek) || 1));
  if (progress.is_completed) return Array.from({ length: days }, () => 'done');
  const done = Math.min(days, Math.max(0, progress.next_day_order - 1));
  return Array.from({ length: days }, (_, i) => (i < done ? 'done' : i === done ? 'next' : 'todo'));
}
export function weekDone(strip: WeekDot[]) { return strip.filter(d => d === 'done').length; }

/** "가슴 · 삼두": the day title, else up to three distinct muscle groups of its exercises; null when unknown. */
export function dayFocus(day: Pick<RoutineDay, 'title' | 'exercises'> | null | undefined): string | null {
  if (!day) return null;
  if (day.title?.trim()) return localizePartKeys(day.title.trim());
  const groups = [...new Set(day.exercises.map(e => localizePartKeys(e.muscle_group?.trim())).filter((g): g is string => Boolean(g)))];
  return groups.length ? groups.slice(0, 3).join(' · ') : null;
}

export type SimilaritySummary = {
  /** latest valid score on the latest goal line, or null */
  score: number | null;
  /** latest − first on the same goal line, or null */
  delta: number | null;
  /** normalized sparkline points (0..1) of the latest goal line, oldest first, at most `max` */
  points: { x: number; y: number }[];
  /** at least one bundled demo record is in the line */
  includesDemo: boolean;
};
/** Home "최근 체형 유사도" card from the on-device monthly records. */
export function similaritySummary(items: ProgressRecord[], max = 6): SimilaritySummary {
  const { sorted, latest, delta } = progressStats(items);
  if (!latest) return { score: null, delta: null, points: [], includesDemo: false };
  const line = sorted.filter(item => sameProgressGoal(item, latest) && validProgressScore(item.similarity_score)).slice(-max);
  const scores = line.map(item => item.similarity_score as number);
  const lo = Math.min(...scores); const hi = Math.max(...scores);
  const span = hi - lo;
  const points = line.length > 1 ? scores.map((s, i) => ({ x: i / (line.length - 1), y: span ? (s - lo) / span : 0.5 })) : [];
  return {
    score: validProgressScore(latest.similarity_score) ? latest.similarity_score : null,
    delta,
    points,
    includesDemo: line.some(item => item.is_demo) || latest.is_demo,
  };
}
