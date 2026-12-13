# Android ↔ 기존 FastAPI 연결

## 월별 변화 기록 (별도 작업 브랜치)

APK 시연을 위해 변화 기록은 `src/data/monthly-progress.ts`에 내장된
9·10·11월 기록에 예시 점수(30·35·40점)와 계산 근거를 표시한다.
총평 문장은 2026-11-30 실서버 분석에서 가져왔다. 목표 사진과 월별 사진 4개는
`assets/monthly-progress/`에 포함하고 정적 `require`로 APK 안에 묶는다.
목록·상세·새로고침은 내장 기록과 기기에 저장된 기록만 읽는다.
현재 운동 세션, 루틴, 사진 draft는 변경하지 않는다. 기존 앱의 카카오/Bearer 로그인과
실제 분석·운동 API 연결은 그대로이며, 앱 전체가 오프라인으로 전환된 것은 아니다.

기존 `AnalyzeScreen`의 `runAnalysis`가 DONE 결과를 반환하면 `ProgressProvider`가
해당 계정의 목표·사용자 사진을 별도 문서 폴더(`refit-progress/`)에 복사하고,
분석 JSON 전체와 원래 점수·총평을 AsyncStorage에 저장한다. 결과나 운동 추천을 재계산하지 않는다.
시연용 월은 `LIVE_PROGRESS_MONTH=2026-12`로 고정했다. 저장 후 목록은 9~12월 4건이 된다.
같은 완료 결과를 다시 받아도 중복 생성하지 않으며, 새 분석은 12월 항목만 교체한다.
분석용 임시 사진 폴더와 분리되어 다음 분석을 시작해도 저장된 사진은 유지된다.
동일 목표 레퍼런스를 선택하는 시연 흐름을 전제로 하며 실제 업로드한 목표 사진도 함께 보관한다.

분석 화면을 벗어난 동안 기존 앱 refresh로 완료 결과를 받으면 진행 상태·최신 결과를
읽기 전용으로 다시 확인하고 저장한다. 로컬 원본 사진이 없는 과거 세션은 기록을 만들지 않고
저장 오류와 재시도 안내를 보여준다. 사진 복사/저장 실패가 기존 분석·운동 처리의 실패가 되지 않는다.
기록은 로그인 계정별로 분리한다. 앱 재시작에는 유지되고 로그아웃·계정 변경·삭제에는
이 기능의 로컬 기록과 복사한 사진을 정리한다. 서버의 기존 분석·운동 기록은 변경하지 않는다.
같은 목표 사진 기준으로 예시와 실측 기록을 한 그래프에 표시하고 첫 기록 대비 점수 차이를 보여준다.
목록과 상세에는 예시 배지가, 그래프에는 ‘예시 기록 포함’이 표시된다. 12월 점수와 총평은 백엔드 값을 그대로 표시한다.

하단 탭은 기존 홈·분석·루틴·마이 4개를 유지한다. 기존 `HistoryScreen`과 `History` 경로는
보존하고 마이페이지의 운동 기록 메뉴 목적지만 `Progress`로 연결한다. 뒤로 가면 마이페이지로 돌아간다.
최신 main의 기존 운동·루틴 변경 내역은 변화 기록 화면의 `운동·루틴 변경 내역 보기` 버튼으로
그대로 접근한다. 기존 사진 재업로드·다시 측정·계정·오프라인 안내·디자인 개선은 유지한다.

이 시연 경로에는 월별 이력 DB 마이그레이션이나 로컬 Python 서버가 필요하지 않다.
기존 `api.progressHistory` / `api.progressRecord` 함수와 백엔드 코드는 보존했다.
실제 이력으로 전환할 때 두 화면의 데이터 로더를 해당 API로 연결하고 월별 테이블·데이터를 준비한다.
점수가 null인 달은 0점으로 표시하지 않는다. 목표 또는 점수 산출 방식이 다른 기록끼리는
증감값을 계산하지 않는다. 그래프는 0~100 고정 축을 사용한다.

이번 범위는 기록 조회다. 월간 사진 업로드·현장 분석 실행·루틴 자동 변경은 추가하지 않았다.
현재 `새 분석 시작` 함수를 월별 업로드로 연결하지 않는다.

Windows에서도 `npm test`가 실제 테스트 파일을 실행하도록 `scripts/test.mjs`를 사용한다.

기존 분석·운동 API 계약을 유지한다. 월별 변화 기록 조회 API만 별도로 추가한다. `src/lib/api-client.ts`는
플랫폼 독립 HTTP 클라이언트, `src/lib/auth-client.ts`는 리핏 토큰 저장·갱신·로그아웃을 담당한다.
`src/lib/api.ts`는 Expo 환경변수와 OS 보안 저장소를 연결한다.
인증 계약의 원본은 백엔드 `docs/app-auth.md`(app/develop 브랜치)다.

## 인증

로그인 제공자는 카카오만 사용한다. `X-User-Id`는 보내지 않는다(서버는 이 헤더만 있으면 401).

1. 카카오 SDK(`@react-native-kakao/user`의 `login()`)로 **카카오 액세스 토큰**을 받는다.
   카카오톡이 설치돼 있으면 카카오톡으로, 없으면 카카오 계정으로 로그인한다.
2. `POST /auth/kakao` `{"access_token": "<카카오 토큰>"}` → 리핏 `access_token`·`refresh_token`·`expires_at`·`user`.
3. 토큰은 `expo-secure-store`(Android Keystore)에 **하나의 객체**로 저장한다:
   `{access_token, refresh_token, expires_at, pending_request_id}`.
   AsyncStorage·로그·URL에는 넣지 않는다. 토큰은 불투명 값이며 JWT로 해석하지 않는다.
4. 보호된 API에는 `Authorization: Bearer <access_token>`을 붙인다.
   공개 API(`/health`, `/body-parts`, `/pose-criteria`, `/mobile/config`)는 헤더를 붙이지 않는다.
   POD `/upload`는 기존대로 `X-Upload-Token`만 보낸다.
5. 자동 갱신(`POST /auth/refresh`, Bearer 없음):
   - `expires_at` 30초 전이면 요청 전에 갱신한다. 보호된 API가 401이면 갱신한 뒤 원래 요청을 **한 번만** 재시도한다.
   - 갱신은 동시에 하나만 진행한다. 다른 요청은 그 결과를 기다린다.
   - 보내기 전에 새 UUID `request_id`를 토큰과 함께 저장한다. 네트워크 오류·429·503이면
     같은 `refresh_token`+`request_id`로 최대 3회 재시도한다(429는 `retry_after_sec`만큼 기다린다.
     30초를 넘으면 기다리지 않고 그 오류로 실패한다. 그 시각 전의 갱신 시도는 요청 없이 같은 429로 끝난다).
     `request_id`는 보안 저장소 기록이 확인된 뒤에만 보낸다. 저장에 실패하면 이전 상태를 유지하고 오류를 낸다.
     로그인·로그아웃 뒤 늦게 도착한 이전 세션의 갱신 응답은 새 세션을 지우거나 되살리지 않는다.
     그래도 실패하면 토큰과 `request_id`를 보존한다. 다음 요청이나 앱 재시작 때 같은 값으로 이어서 재시도한다.
   - 성공하면 새 토큰 쌍과 만료 시각으로 객체를 교체하고 `request_id`를 지운다.
     복구된 토큰이 이미 만료됐으면(`expires_in=0`) 새 `refresh_token`과 새 `request_id`로 다시 갱신한다.
   - 재로그인으로 전환하는 경우는 `/auth/refresh`가 `401 INVALID_REFRESH_TOKEN`을 돌려줄 때뿐이다.
     일반 API 401, 오프라인, 429, 503은 로그인 정보를 지우지 않는다.
6. 앱 시작: 저장된 토큰을 복원하고 필요하면 갱신한 뒤 `GET /users/me`로 확인한다(최대 15초).
   성공하면 로그인 상태로 들어간다. 저장된 토큰이 없거나 갱신이 거절되면 로그인 화면을 띄운다.
   오프라인·429·503이면 로그인 상태를 유지하고 오류 안내를 띄운 뒤 다음 새로고침에서 다시 시도한다.
   이전 버전의 게스트 ID와 `signedIn` 값은 시작 시 삭제한다.
   보안 저장소를 읽지 못하면 아무것도 복원하지 않고(토큰 보존) 로그인 화면에 오류를 표시한다.
   저장된 refresh_token이 로그아웃 대기 목록에도 있으면 로그아웃 도중 종료된 것으로 본다.
   이때는 토큰을 지우고 로그인 화면으로 간 뒤 서버 폐기만 다시 보낸다.
7. 로그아웃: 진행 중인 갱신을 기다린 뒤 `POST /auth/logout` `{"refresh_token": ...}`(Bearer 없음)을 보낸다.
   로그아웃 중에는 API와 갱신을 막는다. 갱신을 기다리던 요청도 보내지 않는다.
   서버 폐기 정보(refresh_token)를 보안 저장소의 대기 목록에 먼저 옮긴다.
   이 기록에 실패하면 토큰을 지우지 않고 "로그아웃하지 못했어요. 다시 시도해주세요."를 표시한다.
   그다음 서버 응답과 관계없이 로컬 토큰, 사용자 캐시(초안, 코치 기록, 미확인 요청, 로컬 사진)를 지우고
   카카오 SDK 로그아웃을 한다. 서버가 204(또는 400/401)를 주면 대기 목록에서 지운다.
   네트워크 오류나 503이면 다음 앱 시작이나 로그인 때 다시 보낸다.
8. 회원 탈퇴: `DELETE /users/me`(Bearer). 204 뒤 로컬 토큰·캐시를 지우고 카카오 SDK 로그아웃을 한다.
   서버 세션은 계정과 함께 삭제되므로 `/auth/logout`은 부르지 않는다. 카카오 연결 해제(unlink)는 하지 않는다.

`POST /users`(익명 계정 생성)는 더 이상 호출하지 않는다.

## 기능과 기존 API

경로의 기본 접두사는 `/api/v1`이다.

| 앱 기능 | 기존 API |
| --- | --- |
| 로그인·갱신·로그아웃 | POST `/auth/kakao`, POST `/auth/refresh`, POST `/auth/logout` |
| 내 정보·탈퇴 | GET/DELETE `/users/me` |
| 분석 시작·복원·보관 | POST `/sessions`, GET `/sessions/active`, POST `/sessions/{id}/archive` |
| 자세 기준 | GET `/pose-criteria` |
| 사진 등록·조회 | POST/GET `/sessions/{id}/photos/reference`, POST/GET `/sessions/{id}/photos/user` |
| POD 전송 | POST `/sessions/{id}/upload-token`, POD의 POST `/upload` |
| 인바디 | POST/GET `/sessions/{id}/inbody`, GET/PATCH/DELETE `/inbody/{id}` |
| 분석 | POST `/sessions/{id}/analysis`, GET `/sessions/{id}/analysis/progress`, GET `/sessions/{id}/analysis` |
| 비동기 처리·복원 | GET `/jobs/{id}`, GET `/sessions/{id}/jobs` |
| 부위 이름·비교 | GET `/body-parts`, GET `/sessions/{id}/segmentation`, GET `/photos/{id}/segmentation` |
| 만료된 사진 링크 재발급 | POST `/storage/signed-urls` (서버가 발급한 Supabase URL의 bucket/path 사용) |
| 루틴 생성·일수 변경 | POST `/sessions/{id}/routines` |
| 현재 루틴·오늘 운동 | GET `/sessions/{id}/routines/active`, GET `/sessions/{id}/routines/today` |
| 버전 이력·과거 운동 상세 | GET `/sessions/{id}/routines`, GET `/routines/{id}/days/{order}` |
| 운동 완료·기록 | POST/GET `/sessions/{id}/workout-logs` |
| 코치 상담·변경 적용 | POST `/sessions/{id}/coach-chat`, POST `/sessions/{id}/coach-chat/apply` |
| 변경 이유·주의 부위 | GET `/sessions/{id}/revisions` |
| 연결 확인 | GET `/health` (접두사 없음) |

`/mobile/config`는 있으면 활용하고 404이면 기존 서버와 호환되는 설정을 사용한다.
`EXPO_PUBLIC_PHOTO_PIPELINE`을 서버의 `PHOTO_PIPELINE`과 맞춘다. 지정하지 않으면
POD URL 유무로 선택한다. `/mobile/config`의 실제 응답이 환경변수보다 우선한다.
선택 부위 하이라이트는 웹과 같은 방식이다. segmentation 응답의 `merged_map_url`(없으면 `map_url`)
8-bit 라벨 맵 PNG를 JS로 디코딩한다(`src/lib/seg-mask.ts`, fflate). 선택 부위 bbox 안에서
`label_value` 픽셀만 SVG Path로 칠하고, 맵을 사진 전체에 x/y 독립 배율로 늘려 겹친다.
맵을 읽지 못하면 같은 배율로 정렬한 bbox 점선을 표시한다. 사진 원본을 서버에 보관하지 않는 POD 방식에서는 기기 원본이 필요하다.

## 재시도와 기존 서버 호환

- 분석 일부 부위가 FAILED여도 종합 DONE이면 결과를 표시한다.
- 분석은 웹 runAnalysis와 같은 방식이다(`src/lib/analysis-run.ts`).
  - 진행률·결과 조회 실패는 분석 실패가 아니다. 간격을 늘려 다시 조회하되 연속 12회를 넘으면 오류 화면으로 간다.
  - 시작 재시도는 네트워크 오류·일반 5xx(연속 12회까지)와 POD_BUSY/SCREENING_UNAVAILABLE만 자동으로 한다.
    설정 오류, POD_UNAVAILABLE 등 웹이 fatal로 다루는 POD 코드, 4xx는 오류 화면으로 간다.
    429는 retry_after_sec를 안내하고, 그 시간이 지난 뒤에 수동으로 다시 시도한다.
  - 시작 응답(또는 POD 업로드)의 part/overall job ID가 끝난 뒤에만 progress와 결과를 채택한다(이전 시도 결과 오채택 방지).
  - `POST /analysis`의 409(세그멘테이션 대기)는 기다린다. 세그멘테이션이 FAILED면 사진 재선택을 안내한다.
  - 503 `POD_BUSY`/`SCREENING_UNAVAILABLE`이면 안내를 띄우고 15초 뒤 다시 시도한다.
  - `completed`인데 DONE 종합이 없으면 force로 최대 2회 조용히 재실행한다.
  - 수동 재시도는 먼저 DONE 결과를 확인하고, force 없이 시작해 서버의 진행 중·완료 가드를 따른다.
  - 진행 단계는 시작 → 부위 결과 → 완료 순으로 앞으로만 간다.
- 루틴 생성은 선택한 일수를 서버에 보내 서버의 일수별 중복 방지를 이용한다.
- 운동 완료 요청은 계약대로 `{day_order, cycle_no, feedback_text}`만 보낸다(`month_routine_id`는 서버가 채운다).
  전송 전 서버의 현재 Day를 확인하고, 미확인 요청·루틴 버전·기존 기록 ID를 로컬에 저장한다.
  재시도 시 기존 GET 기록/오늘 루틴으로 확인한다. 서버가 409로 명확히 거절하면
  이전 요청을 해제하고 현재 Day를 갱신한다. 이미 진행된 Day나 다른 루틴으로 같은 요청을 재전송하지 않는다.
- 코치 apply의 응답 유실 시 자동 재전송하지 않는다. 기존 revision 목록에서 변경을 확인한다.
  첫 요청 뒤 60초가 지났고, 목록을 정상 조회했는데 해당 변경이 없고, 루틴 버전도 같을 때만 [다시 적용]을 보여준다.
  누르면 revision과 활성 루틴을 다시 조회해 재판정한 뒤에만 같은 messages를 보낸다. 세션이나 루틴 버전이 바뀌면 버튼은 사라진다.
  조회가 실패하면 재전송하지 않는다. 서버에 멱등 API가 없어 다른 기기와의 동시 변경까지 완전하게 보장하지는 못한다.
- 인바디 필드별 서버 오류와 저장 후 검증 경고를 표시한다. 교체 업로드가 실패했다고 기존
  결과지를 먼저 삭제하지 않으며, 새 결과 확인 후 이전 결과를 정리한다.

## 사진 재업로드 (사진 바꾸기 / 새로 측정하기)

정책 코드는 `src/lib/remeasure.ts`에 있고, 화면 연결은 `src/state/useStartAnalysis.ts`에 있다.

- **사진 바꾸기**(같은 세션)는 루틴을 만들기 전에만 보인다. 분석 완료·분석 실패·사진 반려 상태가 해당한다.
  - 바꿀 사진(목표 또는 현재)을 고르면 화면의 이전 결과·draft 상태·오버레이 캐시를 즉시 정리한다.
  - 그 뒤 Intake의 기존 판정(자세 비교·basis)을 거쳐, **다시 고른 사진만** `POST photos/{kind}`로 보낸다.
  - 서버는 그 사진의 이전 사진·파생물·잡·부위·종합 진단을 지운다(루틴은 유지). 인바디는 그대로 두고 Analyze가 재분석한다.
  - 기기에 목표 사진 원본이 없으면 storage 파이프라인에서 서버 사본을 받아 비교에 쓴다.
- **새로 측정하기**(새 세션)는 루틴이 생긴 뒤의 유일한 경로다. 홈, 분석 결과, 4주기 완주에서 같은 흐름을 쓴다.
  - 순서: `POST /sessions/{id}/archive` → `POST /sessions`.
  - 재시도는 안전하다. archive는 멱등이다. 이전 시도가 만든 ACTIVE 세션이 있으면 그것을 이어서 쓴다. 409면 `detail.session_id`로 이어간다.
  - 기본은 "같은 목표로 측정"이다. storage는 이전 세션 레퍼런스를 서버에서 받고(GET의 새 signed URL, 실패 시 `/storage/signed-urls` 재발급), pod이거나 받지 못하면 기기 원본을 쓰고, 둘 다 없으면 다시 고르게 안내한다.
  - "목표도 바꾸기"를 고르면 레퍼런스부터 새로 고른다.
  - draft, 완료·코치 apply 대기 기록, 코치 대화, 로컬 사진, 오버레이 캐시는 새 세션 기준으로 초기화한다.

## 실제 서버와 로컬 체험

`dev:local`·`test:api`·`backend:local`은 레포에 없는 로컬 체험 서버(`app.local.main`) 전용이라
현재 사용할 수 없다. 이 서버는 새 Bearer 인증을 지원하지 않는다. 앱의 **샘플로 먼저 둘러보기**
(`/local/sample`, `X-User-Id` 게스트) 경로도 제거했다. `local_demo` 안내 문구 분기는 실서버에서 동작하지 않으며 그대로 둔다.

실제 API 주소는 `.env`의 `EXPO_PUBLIC_API_BASE_URL`에 `/api/v1`까지 포함해 설정한다.
POD 방식이면 `EXPO_PUBLIC_POD_BASE_URL`도 필요하다. 변경 후 Metro를 재시작한다.
Android 에뮬레이터에서 Mac의 API는 `http://10.0.2.2:8000/api/v1`이다.
기존 서버의 DB·분석 워커·OCR·AI 연결이 준비되어야 실제 분석이 동작한다.

로컬 체험 서버는 고정 분석/코치 결과를 반환한다. 루틴 버전 목록과 과거 Day 조회는
제공하지 않아 이력 화면에서 안내한다. 실제 API에서는 해당 기능을 그대로 요청한다.
새 기능을 위해 로컬 체험 서버에 API를 추가하지 않았다.

## 검증

### 월별 기록 브라우저 시연

`npm run preview:progress`로 별도 시연 화면을 `.expo/progress-preview-dist`에 export한다.
이 스크립트는 빌드가 끝나거나 실패하면 `index.ts`를 원래대로 복원한다.
`scripts/progress-preview-entry.tsx`는 시연 전용이며 모바일 앱에서는 사용하지 않는다.
export 폴더를 정적 HTTP 서버로 열면 앱과 같은 내장 데이터·사진을 확인할 수 있다.
예: `python -m http.server 9188 --bind 127.0.0.1 --directory .expo/progress-preview-dist`.
SQLite나 시연 API 서버가 필요하지 않으며 독립 미리보기에서는 내장 9~11월 기록만 표시한다.
실제 12월 기록은 로그인한 앱에서 기존 사진 분석이 완료된 뒤에만 추가된다.
사진 원본은 로컬 assets에 포함했다. 시연 사진의 외부 공유·커밋 여부는 별도로 확인한다.
월별 상세는 사진·점수·총평을 표시하고 과거 운동 전략 카드는 표시하지 않는다.

```bash
npm run typecheck
npm test
npm run test:android
npm run export:android
```

`npm test`는 Bearer 헤더, 단일 갱신, 같은 `request_id` 재시도, `INVALID_REFRESH_TOKEN` 로그아웃 전환,
로그아웃 대기 목록을 가짜 fetch로 검증한다. 실제 카카오 SDK 로그인은 개발 빌드 기기에서 확인한다.
`test:api`는 위 로컬 체험 서버 전용이라 현재 실행할 수 없다.
