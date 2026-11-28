# Android ↔ 기존 FastAPI 연결

백엔드 API 추가/변경 없이 Android 소비 코드만 변경한다. `src/lib/api-client.ts`는
플랫폼 독립 HTTP 클라이언트, `src/lib/api.ts`는 Expo 환경변수와 기기 사용자 ID를 연결한다.
기존 `X-User-Id` 체험 계정을 사용한다. 소셜 로그인 제공자는 카카오만 사용하며,
실제 카카오 OAuth 인증은 보류 상태다. 현재 버튼은 카카오 계정 연결 없이 체험 로그인을 수행한다.

## 기능과 기존 API

경로의 기본 접두사는 `/api/v1`이다.

| 앱 기능 | 기존 API |
| --- | --- |
| 체험 계정·탈퇴 | POST `/users`, GET/DELETE `/users/me` |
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
선택 부위 PNG 오버레이 API가 없는 서버에서는 기존 segmentation 응답의 bbox와 색으로
부위 범위를 표시한다. 사진 원본을 서버에 보관하지 않는 POD 방식에서는 기기 원본이 필요하다.

## 재시도와 기존 서버 호환

- 분석 일부 부위가 FAILED여도 종합 DONE이면 결과를 표시한다.
- 분석 시작 응답의 job ID를 먼저 기다려 이전 시도의 종합 상태를 혼동하지 않는다.
- 루틴 생성은 선택한 일수를 서버에 보내 서버의 일수별 중복 방지를 이용한다.
- 운동 완료는 전송 전 서버의 현재 Day를 확인하고, 미확인 요청과 기존 기록 ID를 저장한다.
  재시도 시 기존 GET 기록/오늘 루틴으로 확인한다. 서버가 409로 명확히 거절하면
  이전 요청을 해제하고 현재 Day를 갱신한다. 기존 서버가 `month_routine_id`를 무시하더라도
  이미 진행된 Day나 다른 루틴으로 같은 요청을 재전송하지 않는다.
- 코치 apply의 응답 유실 시 자동 재전송하지 않는다. 기존 revision 목록에서 변경을 확인한다.
  서버에 요청 고유 ID/멱등 처리 API가 없어 다른 기기와의 동시 변경까지 완전하게 보장하지는 못한다.
- 인바디 필드별 서버 오류와 저장 후 검증 경고를 표시한다. 교체 업로드가 실패했다고 기존
  결과지를 먼저 삭제하지 않으며, 새 결과 확인 후 이전 결과를 정리한다.

## 실제 서버와 로컬 체험

실제 API 주소는 `.env`의 `EXPO_PUBLIC_API_BASE_URL`에 `/api/v1`까지 포함해 설정한다.
POD 방식이면 `EXPO_PUBLIC_POD_BASE_URL`도 필요하다. 변경 후 Metro를 재시작한다.
Android 에뮬레이터에서 Mac의 API는 `http://10.0.2.2:8000/api/v1`이다.
기존 서버의 DB·분석 워커·OCR·AI 연결이 준비되어야 실제 분석이 동작한다.

로컬 체험 서버는 고정 분석/코치 결과를 반환한다. 루틴 버전 목록과 과거 Day 조회는
제공하지 않아 이력 화면에서 안내한다. 실제 API에서는 해당 기능을 그대로 요청한다.
새 기능을 위해 로컬 체험 서버에 API를 추가하지 않았다.

## 검증

```bash
npm run typecheck
npm test
npm run test:android
npm run test:api
npm run export:android
```

`test:api`는 형제 폴더의 기존 FastAPI 로컬 앱을 임시 포트·임시 SQLite DB로 실행하고
실제 Android 클라이언트로 HTTP 통신한다. 사용자 DB나 실행 중인 서버는 사용하지 않는다.
백엔드 위치는 `REFIT_BACKEND_DIR`로 지정할 수 있고 해당 `.venv`가 필요하다.
이 테스트는 실 Supabase·POD·AI 실행이나 에뮬레이터 UI 자동화를 대체하지 않는다.
