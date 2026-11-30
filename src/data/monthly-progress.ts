import type { ProgressDetail, ProgressHistory, ProgressPhoto } from '../../shared/contracts.ts';

// APK demonstration fixtures. These are not results from a live inference run.
// Keep their provenance inside the data; do not write them into a user's real analysis/routine.
const target = 'bundled-progress-target';
const photo = (id: string): ProgressPhoto => ({ photo_id: id, signed_url: null, signed_url_expires_at: null });
/**
 * Where each month's score/summary came from. Values are still hand-written placeholders.
 * To swap in real analysis results: put the real similarity_score and overall.summary of the analysis
 * into `score`/`summary`, set `source` to that analysis (session id + date), and — only when the value is
 * a real result — change score_source/is_demo below. The connection rule (progress-history.ts) joins by
 * target_session_id only, so the chart line and delta keep working after the swap.
 */
type MonthSource = { kind: 'PLACEHOLDER' | 'ANALYSIS'; ref: string | null; note?: string };
const PLACEHOLDER: MonthSource = { kind: 'PLACEHOLDER', ref: null, note: '시연용 임의 값. 실제 분석 결과가 아님' };
const months: { month: string; score: number; summary: string; source: MonthSource }[] = [
  {
    month: '2026-09', source: PLACEHOLDER, score: 62,
    summary: '목표 레퍼런스에 비해 복부와 허리의 윤곽이 부드럽고, 어깨와 가슴의 입체감에는 차이가 보여요. 전신 근력 운동을 꾸준히 이어가며 상체의 볼륨과 몸통의 균형을 함께 만들어가는 방향을 제안해요.',
  },
  {
    month: '2026-10', source: PLACEHOLDER, score: 68,
    summary: '목표 레퍼런스와 비교하면 상체와 하체의 전반적인 균형은 비슷하지만, 복부의 선명도와 어깨·가슴의 볼륨에는 아직 차이가 있어요. 상체 근력 운동과 코어 운동을 균형 있게 구성하고, 무리 없이 지속할 수 있는 운동 습관을 유지해보세요.',
  },
  {
    month: '2026-11', source: PLACEHOLDER, score: 74,
    summary: '목표 레퍼런스의 상체 균형과 비교적 가까운 실루엣을 보이며, 허리 윤곽도 드러나는 모습이에요. 목표의 어깨·가슴 볼륨과 복부의 선명도에는 여전히 차이가 있어요. 현재의 운동 습관을 유지하며 상체 근력과 코어 안정성을 함께 다져가는 방향을 제안해요.',
  },
];
const records: ProgressDetail[] = months.map(({ month, score, summary }) => ({
  record_id: month, target_session_id: target, analysis_session_id: `bundled-${month}`,
  measured_at: `${month}-01`, similarity_score: score, score_source: 'DEMO', summary, is_demo: true,
  user_photo: photo(`bundled-${month}`), reference_photo: photo('bundled-reference'),
  analysis: {
    overall: {
      similarity_score: score, score_source: 'DEMO', score_rationale: '목표 레퍼런스와 비교 가능한 부위 기준',
      summary, priority_parts: [], strengths: [], cautions: [], silhouette: null,
      key_differences: [], confidence: null, comparison_limitations: [], status: 'DONE',
    },
    parts: [], excluded: [], inbody_id: null,
    disclaimer: '사진에 보이는 체형을 바탕으로 한 참고 정보예요. 촬영 자세·조명·옷차림에 따라 결과가 달라질 수 있어요.',
  },
}));

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function checkActive(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('작업이 취소됐어요.');
}

/** Local history only: no login, DB, Storage, or AI request. */
export async function getProgressHistory(signal?: AbortSignal): Promise<ProgressHistory> {
  checkActive(signal);
  return { target_session_id: target, items: records.map(({ analysis, reference_photo, ...row }) => copy(row)) };
}

export async function getProgressRecord(id: string, signal?: AbortSignal): Promise<ProgressDetail> {
  checkActive(signal);
  const record = records.find(row => row.record_id === id);
  if (!record) throw new Error('해당 월의 기록을 찾을 수 없어요.');
  return copy(record);
}
