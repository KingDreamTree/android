import type { ProgressDetail, ProgressHistory, ProgressPhoto } from '../../shared/contracts.ts';

// 9~11월 내장 기록의 점수와 근거는 시연용 예시이며, 총평 문장은 2026-11-30 실서버 분석에서 가져왔다.
// 이전 실측 점수(9~11월)는 45/55/55였다.
const target = 'bundled-progress-target';
const photo = (id: string): ProgressPhoto => ({ photo_id: id, signed_url: null, signed_url_expires_at: null });
type MonthSource = { kind: 'EXAMPLE'; ref: string; note: string };
const SOURCE: MonthSource = {
  kind: 'EXAMPLE', ref: '총평 출처: live-server c6dc810 · 2026-11-30',
  note: '점수·근거는 시연용 예시 값. 총평은 목표 박재범_레퍼런스, 인바디 없이 진행한 실서버 분석에서 발췌.',
};
const SCORE_SOURCE = 'LOCAL_SAMPLE';
const RATIONALE = '5개 부위에 같은 비중을 두고 격차별 점수(근소 75점, 보통 50점, 큰 격차 25점)를 평균한 예시예요.';
const months: { month: string; score: number; summary: string; rationale: string; source: MonthSource }[] = [
  {
    month: '2026-09', source: SOURCE, score: 30,
    summary: '현재 체형은 상체의 두께가 두드러집니다. 목표 체형과의 차이는 주로 몸통에서 나타납니다. 전신을 하되 몸통에 중점을 두는 방향으로 잡아갈 계획입니다.',
    rationale: `${RATIONALE} 보통 1 · 큰 격차 4`,
  },
  {
    month: '2026-10', source: SOURCE, score: 35,
    summary: '현재 체형은 상체의 두께가 두드러집니다. 목표 체형과의 차이는 몸통에서 가장 큽니다. 전신을 하되 몸통에 더 집중할 예정입니다.',
    rationale: `${RATIONALE} 보통 2 · 큰 격차 3`,
  },
  {
    month: '2026-11', source: SOURCE, score: 40,
    summary: '현재 체형은 상체가 두드러지고 허리 라인이 덜 뚜렷합니다. 목표 체형과의 차이는 몸통에서 가장 큽니다. 전신을 하되 몸통에 더 집중할 예정입니다.',
    rationale: `${RATIONALE} 보통 3 · 큰 격차 2`,
  },
];
const records: ProgressDetail[] = months.map(({ month, score, summary, rationale }) => ({
  record_id: month, target_session_id: target, analysis_session_id: `bundled-${month}`,
  measured_at: `${month}-01`, similarity_score: score, score_source: SCORE_SOURCE, summary, is_demo: true,
  user_photo: photo(`bundled-${month}`), reference_photo: photo('bundled-reference'),
  analysis: {
    overall: {
      similarity_score: score, score_source: SCORE_SOURCE, score_rationale: rationale,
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
