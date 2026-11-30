import type { ProgressDetail, ProgressHistory, ProgressPhoto } from '../../shared/contracts.ts';

// Bundled 9~11월 history. Scores, summaries and rationales are REAL analysis results from the live server
// (see `SOURCE`); only the photos are synthetic demonstration images, hence is_demo stays true.
// Keep their provenance inside the data; do not write them into a user's real analysis/routine.
const target = 'bundled-progress-target';
const photo = (id: string): ProgressPhoto => ({ photo_id: id, signed_url: null, signed_url_expires_at: null });
/**
 * Where each month's score/summary/rationale came from. To re-measure: replace `score`, `summary`, `rationale`
 * with the new analysis' similarity_score / overall.summary / overall.score_rationale and update `SOURCE`.
 * The connection rule (progress-history.ts) joins by target_session_id only, so the chart line and delta
 * keep working after any swap.
 */
type MonthSource = { kind: 'PLACEHOLDER' | 'ANALYSIS'; ref: string | null; note?: string };
const SOURCE: MonthSource = {
  kind: 'ANALYSIS', ref: 'live-server c6dc810 · 2026-11-30',
  note: '실서버 실제 분석, 2026-11-30, 목표 박재범_레퍼런스, 인바디 없음; 사진은 시연용 합성 이미지',
};
const RATIONALE = '판단된 5개 부위의 격차 등급을 등간 사상(등급당 25점)한 신뢰도 가중 평균';
const months: { month: string; score: number; summary: string; rationale: string; source: MonthSource }[] = [
  {
    month: '2026-09', source: SOURCE, score: 45,
    summary: '현재 체형은 상체의 두께가 두드러집니다. 목표 체형과의 차이는 주로 몸통에서 나타납니다. 전신을 하되 몸통에 중점을 두는 방향으로 잡아갈 계획입니다.',
    rationale: `${RATIONALE} — 보통 4 · 큰 격차 1`,
  },
  {
    month: '2026-10', source: SOURCE, score: 55,
    summary: '현재 체형은 상체의 두께가 두드러집니다. 목표 체형과의 차이는 몸통에서 가장 큽니다. 전신을 하되 몸통에 더 집중할 예정입니다.',
    rationale: `${RATIONALE} — 근소 2 · 보통 2 · 큰 격차 1`,
  },
  {
    month: '2026-11', source: SOURCE, score: 55,
    summary: '현재 체형은 상체가 두드러지고 허리 라인이 덜 뚜렷합니다. 목표 체형과의 차이는 몸통에서 가장 큽니다. 전신을 하되 몸통에 더 집중할 예정입니다.',
    rationale: `${RATIONALE} — 근소 2 · 보통 2 · 큰 격차 1`,
  },
];
const records: ProgressDetail[] = months.map(({ month, score, summary, rationale }) => ({
  record_id: month, target_session_id: target, analysis_session_id: `bundled-${month}`,
  measured_at: `${month}-01`, similarity_score: score, score_source: 'RULE', summary, is_demo: true,
  user_photo: photo(`bundled-${month}`), reference_photo: photo('bundled-reference'),
  analysis: {
    overall: {
      similarity_score: score, score_source: 'RULE', score_rationale: rationale,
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
