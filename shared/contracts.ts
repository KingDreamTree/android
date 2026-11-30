// Shared wire contracts. No browser or native runtime dependencies.

/** Read-only monthly snapshots built from on-device data (bundled demo months + the saved live month). There is no backend /progress API. */
export type ProgressPhoto = { photo_id: string; signed_url: string | null; signed_url_expires_at: string | null };
export type ProgressRecord = {
  record_id: string; target_session_id: string; analysis_session_id: string; measured_at: string;
  similarity_score: number | null; score_source: string; summary: string | null;
  is_demo: boolean; user_photo: ProgressPhoto | null;
};
export type ProgressHistory = { target_session_id: string | null; items: ProgressRecord[] };
export type ProgressDetail = ProgressRecord & { reference_photo: ProgressPhoto | null; analysis: AnalysisResult };


export type ApiErrorPayload = {
  code?: string
  message?: string
  detail?: unknown
}

export type User = { user_id: string; is_pro_user: boolean; created_at: string }

// POST /auth/kakao and POST /auth/refresh. Tokens are opaque: never parse them as JWT.
export type LoginResponse = {
  access_token: string
  refresh_token: string
  token_type?: 'Bearer'
  expires_in: number
  expires_at: string
  user: User
}

// Hand-aligned with api-spec/openapi-app-develop-c6dc810.json (#21). Fields with a server default are
// always serialized, so they are typed as present; `| null` follows the schema's nullable fields.
export type SessionStatus = 'ACTIVE' | 'ARCHIVED'
export type PhotoKind = 'REFERENCE' | 'USER'
export type JobKind = 'SEG_REFERENCE' | 'SEG_USER' | 'OCR_INBODY' | 'VLM_PART' | 'VLM_OVERALL' | 'ROUTINE_GEN' | 'ROUTINE_PATCH'
export type GenerationType = 'INITIAL' | 'DAYS_CHANGED' | 'FEEDBACK'
export type DomainStatus = 'PENDING' | 'DONE' | 'FAILED'

export type Session = { session_id: string; status: SessionStatus; reference_source: 'USER_UPLOAD' | 'PRESET'; contraindications: unknown[]; created_at: string }

export type PhotoStep = { uploaded: boolean; segmented: boolean; job_status: string | null }
export type SessionSteps = {
  reference_photo: PhotoStep
  user_photo: PhotoStep
  inbody: { count: number; done: number; failed: number; pending: number }
  analysis: { part_done: number; part_total: number; overall_status: string | null }
  routine: { active_version: number | null; status: string | null }
}
export type ActiveSession = Session & { steps: SessionSteps }

export type PoseScaleBasis = 'TORSO' | 'HIP_KNEE'

export type CaptureSource = 'CAPTURE' | 'UPLOAD'

/** Local MediaPipe landmark (detection output, upload input). */
export type PoseLandmark = { x: number; y: number; z?: number; visibility?: number }
/** Landmark in server responses: `index` (0~32) is required there. */
export type WirePoseLandmark = PoseLandmark & { index: number }

export type JobStatus = 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED'

/** stalled 는 서버 모니터링용이다 — 프론트는 읽지 않는다. AnalysisProgress.stalled 주석 참고. */
export type Job = { job_id: string; session_id: string; kind: JobKind; status: JobStatus; attempts: number; payload: Record<string, unknown> | null; stalled?: boolean; result: Record<string, unknown> | null; error: string | null; started_at: string | null; finished_at: string | null; created_at: string }

export type JobSummary = { job_id: string; kind: JobKind; status: JobStatus; attempts: number; created_at: string }

/** POST /sessions/{id}/analysis (202). */
export type AnalysisStartResponse = { part_job_id: string | null; overall_job_id: string | null; part_count: number; class_names: string[]; part_jobs: { class_name: string; job_id: string }[]; reused: boolean }

export type AnalysisMode = 'full' | 'quick'

// ── 진단(F08·F09)·세그멘테이션(F06) 응답 타입 — 백엔드 app/schemas 와 1:1 ──

export type GapLevel = 'NONE' | 'SLIGHT' | 'MODERATE' | 'SIGNIFICANT'

export type Confidence = 'LOW' | 'MEDIUM' | 'HIGH'

export interface AnalysisPart {
  class_name: string
  name_ko: string | null
  part_group: string | null
  color_hex: string | null
  differences: string[]
  assessment: string | null
  gap_level: GapLevel | null
  priority: number | null
  confidence: Confidence | null
  /** 판단 불가/보완 사유 — 있으면 배지 필수 (assessment 유무와 무관) */
  blocked_reason: string | null
  vlm_input_type?: 'CROP' | 'HIGHLIGHT'
  status: DomainStatus
}

export interface AnalysisOverall {
  similarity_score: number | null
  score_source: string
  score_rationale: string | null
  summary: string | null
  key_differences: string[]
  confidence: number | null
  user_profile?: { summary: string | null; characteristics: string[] } | null
  reference_profile?: { summary: string | null; characteristics: string[] } | null
  realistic_direction?: { priority: string | null; reason: string | null; summary: string | null } | null
  exercise_strategy?: { mode: string | null; mode_basis: string | null; mode_reason: string | null; focus: string[]; next_cycle: string | null } | null
  priority_parts: string[]
  strengths: string[]
  cautions: string[]
  /** 두 사진을 직접 본 전체 형태 판단 — summary 보다 구체적인 실루엣 서술 */
  silhouette: string | null
  /** 이번 비교에서 못 본 부위 + 사유. 규칙이 DB 에서 만든다 — LLM 문장이 아니다
   *  (백엔드 handlers/vlm.py `_comparison_limitations`). "왼쪽 팔뚝: 대부분
   *  옷에 가려져 있어 비교에서 뺐습니다" 처럼 부위명이 이미 문장 안에 있다. */
  comparison_limitations: string[]
  status: DomainStatus
}

export interface AnalysisExcludedPart { class_name: string; name_ko: string | null; reason: string; side: string }

export interface AnalysisResult {
  overall: AnalysisOverall | null
  parts: AnalysisPart[]
  excluded: AnalysisExcludedPart[]
  inbody_id: string | null
  disclaimer: string
}

export interface AnalysisProgress {
  part: { done: number; failed: number; total: number; status: string }
  overall: { status: string }
  completed: boolean
  /**
   * 워커 풀이 이 잡을 집어가지 않고 있다(서버 판정). completed 와 독립 필드다.
   *
   * ⚠️ **프론트는 이 값을 쓰지 않는다 — 화면에 옮기지 말 것.** 서버 사정은 사용자가
   *    손쓸 수 없어서 로딩 화면에 «지연되고 있어요 + 다시 시도»를 띄웠더니 불안만 줬다.
   *    (게다가 판정 자체도 한동안 오탐이었다 — 워커가 다른 kind 를 처리 중이면 정상
   *    대기를 정지로 봤다. 2026-08-19 서버에서 풀 단위 판정으로 수정됨.)
   *    지금 이 신호의 용도는 **서버 경고 로그**다. 정지는 거기서 감지한다.
   *    타입만 남겨 두는 이유는 응답에 계속 내려오기 때문이다.
   */
  stalled?: boolean
}

export interface SegPaletteEntry {
  label_value: number
  class_name: string
  name_ko: string
  color_hex: string | null
  is_comparable: boolean
  is_valid: boolean
  invalid_reason: string | null
  pixel_count: number
  area_ratio: number
  bbox: { x: number; y: number; w: number; h: number }
  is_truncated: boolean
}

export type PhotoCropBox = {
  x: number
  y: number
  w: number
  h: number
  source_width: number
  source_height: number
  flipped: boolean
}

export interface SegmentationInfo {
  segmentation_id: string
  photo_id: string
  kind: PhotoKind
  map_url: string
  /** 오버레이용 병합 맵 — 옷 픽셀이 인접 부위로 흡수돼 있어 옷 입은 사진도 매끈하게
   *  칠해진다. 하이라이트는 이걸 우선 쓰고, 옛 세션(null)은 map_url 로 폴백. */
  merged_map_url?: string | null
  map_width: number
  map_height: number
  photo_url: string | null
  photo_width: number | null
  photo_height: number | null
  person_area_ratio: number
  palette: SegPaletteEntry[]
  signed_url_expires_at: string
  crop_box: PhotoCropBox | null
  was_mirrored: boolean
  model: { name: string; version: string }
}

export interface SessionSegmentation {
  reference: SegmentationInfo | null
  user: SegmentationInfo | null
  comparable: {
    /** 사용자 기준 부위명 — 카드 목록·라벨·진단문 모두 이 기준 */
    class_names: string[]
    count: number
    sufficient: boolean
    min_required: number
    reference_only: string[]
    user_only: string[]
    excluded: Array<{ class_name: string; name_ko: string; side: string; reason: string | null; message: string }>
    /** 2026-08-18 교차 짝짓기 폐지로 항상 false — 하위 호환용으로만 내려옴. 사용하지 말 것 */
    cross_paired: boolean
  }
}

// ── 루틴(F10~F12)·인바디(F07)·코치(F13) 응답 타입 — 백엔드 app/schemas 와 1:1 ──

export interface RoutineExercise {
  order_index: number
  name: string
  exercise_ref: string | null
  image_url: string | null
  /** 시연 영상(mp4). ⚠️ null 가능 — 없으면 image_url 로 폴백한다.
   *  저장값이 아니라 조회 시 카탈로그에서 붙으므로 옛 루틴에도 나온다. */
  video_url: string | null
  exercise_kind: 'STRENGTH' | 'CARDIO'
  muscle_group: string | null
  sets: number | null
  reps: number | null
  duration_min: number | null
  rest_sec: number | null
  /** N회 남기고 멈추는 무게. 강도의 **본체**는 여전히 이것이다 */
  rir: number | null
  /** 첫 세트를 몇 kg 으로 집을지 — **처방이 아니라 출발점**이다.
   *  ⚠️ null 인 경우가 정상이다: 맨몸 운동 / 인바디 없음(체중 모름) / 근육군 미상.
   *     그때는 화면에 무게를 **띄우지 않는다** — 서버가 지어내지 않기 때문이다.
   *  ⚠️ 반드시 rir 안내와 함께 보여야 한다. 숫자만 있으면 "이 무게로 하라"는
   *     처방으로 읽힌다. */
  load_guide: {
    min_kg: number
    max_kg: number
    equipment: string
    /** 사용자에게 그대로 보여도 되는 근거 문장 (서버가 만든다) */
    basis: string
    adjust: number
  } | null
  boosted_by: string | null
  note: string | null
}

export interface RoutineDay { day_order: number; title: string | null; estimated_duration_min: number | null; exercises: RoutineExercise[] }

export interface RoutineProgress {
  completed_count: number
  total_count: number
  cycle_no: number
  next_day_order: number
  is_completed: boolean
  percent: number
  day_source: string
}

export interface RoutineDetail {
  month_routine_id: string
  version: number
  exercise_days_per_week: number
  total_cycles: number
  goal: string | null
  focus_areas: string[]
  generation_type: GenerationType
  status: DomainStatus
  is_active: boolean
  days: RoutineDay[]
  progress: RoutineProgress
  //: 옛 필드 — 소제목과 본문이 빈 줄로 이어 붙은 한 덩어리. 새 화면은 notices 를 쓴다.
  notice: string | null
  //: 안내를 **조건별로 나눈** 목록. 감량 안내(체지방률 기준)와 주 7일 안내처럼
  //  대상이 서로 다른 이야기가 한 문단으로 섞여 읽히지 않아서 나뉘었다.
  //  ⚠️ 이 필드 이전에 만들어진 루틴은 빈 배열이다 — notice 로 폴백할 것.
  notices: RoutineNotice[]
  //: 루틴 구성 근거. LLM 이 쓴 글이 아니라 실제 생성된 루틴에서 조립한 것.
  //  이 필드 이전 루틴은 null 이므로 goal/focus_areas 폴백을 쓴다.
  strategy: RoutineStrategy | null
  disclaimer: string
}

/** 루틴 안내 한 건 — 소제목과 본문. */
export interface RoutineNotice {
  title: string
  body: string
}

export interface RoutineStrategy {
  headline: string | null
  body: string | null
}

export interface TodayRoutine { month_routine_id: string; cycle_no: number; day: RoutineDay; progress: RoutineProgress; disclaimer: string }

export type InbodySegmentKey = 'LEFT_ARM' | 'RIGHT_ARM' | 'TRUNK' | 'LEFT_LEG' | 'RIGHT_LEG'

export interface InbodySegmentDto { segment: InbodySegmentKey; lean_mass: number | null; fat_mass: number | null }

export interface InbodyDetail {
  inbody_id: string
  status: string
  device_type: string | null
  measured_at: string | null
  /** inbody 테이블 컬럼 (weight, bmi, height, age, gender, skeletal_muscle_mass, body_fat_percentage, …) */
  fields: Record<string, unknown>
  /** 서버 계산값 (골격근량 ÷ 신장²) — 읽기 전용 */
  smi: number | null
  segments: InbodySegmentDto[]
  /** WARN 필드만 {"필드": {level, message}} */
  validation: Record<string, { level: string; message: string }>
  raw_ocr?: Record<string, unknown> | null
  verified_at: string | null
}
export type InbodyListItem = { inbody_id: string; status: string; device_type: string | null; measured_at: string | null; created_at: string }

export interface CoachChatMessage { role: string; content: string | null; tool_calls?: unknown[]; tool_call_id?: string; [key: string]: unknown }

export interface CoachFinalized { summary: string; changes: Array<{ what: string; why: string }> }

export interface CoachChatResponse {
  reply: string
  messages: CoachChatMessage[]
  tool_events: Array<{ name: string; args: Record<string, unknown> }>
  finalized: CoachFinalized | null
  turn: number
  max_turns: number
}

/** force=true — 이미 끝난 분석을 무시하고 다시 돌린다. 실패 후 «다시 시도» 전용. */
export type UploadTokenResponse = { token: string; expires_at: number; session_id: string }

export type PodUploadResponse = {
  accepted: boolean
  session_id: string
  mode: 'full' | 'quick'
  jobs?: Record<string, string>
  crop_box?: Partial<Record<'REFERENCE' | 'USER', PhotoCropBox>>
  face_masked?: Record<string, boolean>
  photo_size?: Record<string, unknown>
}

export type RoutineVersion = { month_routine_id: string; version: number; exercise_days_per_week: number; goal: string | null; generation_type: GenerationType; is_active: boolean; status: DomainStatus };
export type WorkoutLog = { workout_log_id: string; routine_day_id: string; completed_at: string; cycle_no: number; feedback_text?: string | null };
export type RoutineRevision = { routine_revision_id: string; month_routine_id: string; interpretation: string | null; created_at: string; feedback_text: string | null; changes: Record<string, unknown>[]; contraindications_added: Record<string, unknown>[] };
export type BodyPart = { class_name: string; name_ko: string; part_group: string; inbody_segment: string | null; is_comparable: boolean; color_hex: string | null; display_order: number };
/**
 * ReferencePhotoResponse: GET /sessions/{id}/photos/reference AND /photos/user (both return this schema),
 * and POST .../photos/reference.
 */
export type SessionPhoto = {
  photo_id: string; kind: PhotoKind; width: number | null; height: number | null; pose_scale_basis: PoseScaleBasis | null
  was_mirrored: boolean; crop_box: PhotoCropBox | null; created_at: string; job_id: string | null
  pose_landmarks: WirePoseLandmark[]; signed_url: string | null; signed_url_expires_at: string | null; segmented: boolean
};
/** UserPhotoResponse: POST .../photos/user only. capture_source is NOT part of the GET response. */
export type UserPhotoUploadResponse = {
  photo_id: string; kind: PhotoKind; width: number | null; height: number | null; pose_scale_basis: PoseScaleBasis | null
  was_mirrored: boolean; crop_box: PhotoCropBox | null; created_at: string; job_id: string | null
  capture_source: CaptureSource; pose_similarity: number; framing_score: number; multi_person: boolean
};
