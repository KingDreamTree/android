# RE:FIT Android

React Native + Expo 기반의 독립 Android 앱 프론트엔드입니다.
앱 이름은 **RE:FIT**, 패키지명은 **com.kingdreamtree.refit**입니다.
기존 `kingdreamtree-fe/mobile`에서 분리했으며, 이 저장소만으로 앱을 설치·빌드할 수 있습니다.
웹 소스 폴더를 참조하거나 WebView로 웹을 감싸지 않습니다.

## 폴더 구조

```text
android/                         # 이 폴더 자체를 GitHub 저장소 루트로 사용
├── App.tsx                      # 앱 진입점과 내비게이션
├── src/screens/                 # 로그인·분석·루틴·운동·코치·마이페이지
├── src/components/              # 앱 UI와 테마
├── src/state/                   # 로그인·세션·분석·루틴 상태
├── src/lib/                     # API, 저장소, 자세 비교 로직
├── shared/contracts.ts          # 기존 백엔드 API 응답/요청 타입
├── assets/                      # 기존 웹에서 사용한 브랜드 이미지
├── modules/refit-pose/          # Android MediaPipe 네이티브 모듈과 모델
├── scripts/                     # S23 실행, SDK 진단, 로컬 서버 실행
├── app.config.ts                # 앱 이름·패키지·권한 설정
└── android/                     # Expo prebuild 시 생성되는 네이티브 빌드 폴더
```

안쪽 `android/`는 자동 생성되는 Gradle 프로젝트로 Git에서 제외합니다.
직접 작성한 Kotlin 코드는 `modules/refit-pose/android/src/`에 있으며 반드시 커밋합니다.
`shared/contracts.ts`와 자세 비교 코드는 이 저장소 안에 포함되어 있습니다.
서버 API 계약이 바뀌면 이 타입과 `src/lib/api-client.ts`도 함께 갱신하세요.

## 설치와 Android 실행

Node 22 이상, JDK 17 이상, Android SDK가 필요합니다.
현재 의존성은 Expo SDK 58 / React Native 0.88이며 정확한 버전은 lockfile로 고정합니다.

```bash
cd android
npm ci
cp .env.example .env
npm run android:doctor
# SDK / Galaxy_S23 AVD가 없을 때 최초 한 번
npm run android:setup
```

첫 빌드는 다음 명령으로 실행합니다. `.env`의 API 주소를 사용합니다.

```bash
npm run android:local
```

네이티브 APK 빌드 → Galaxy_S23 부팅 → 설치 → Metro 연결 순으로 진행합니다.
자세 인식 모듈이 필요하므로 Expo Go 대신 이 개발 빌드를 사용하세요.
기존 APK 재실행은 `npm run android:launch`, Kotlin·네이티브 설정 변경 후에는
`npm run android:local`을 사용합니다. SDK/Gradle/AVD 설치에는 수 GB의 여유 공간이 필요합니다.

기존 `kingdreamtree-fe/mobile`의 Metro가 실행 중이라면 그 터미널에서 Ctrl+C로 종료하고
이 폴더에서 실행하세요. 두 프로젝트가 같은 8081 포트를 함께 사용하지 않도록 합니다.

## 기존 백엔드 연결

로그인은 **카카오만** 사용합니다. 앱은 카카오 SDK(`@react-native-kakao/core`·`user`)로
카카오 액세스 토큰을 받아 `POST /auth/kakao`로 교환합니다. 이후 보호된 API에는
리핏 토큰을 `Authorization: Bearer`로 보냅니다. `X-User-Id` 체험 계정은 더 이상 사용하지 않습니다.
토큰 저장·자동 갱신·로그아웃 규칙은 [API 연결 문서](docs/api-integration.md#인증)를 참고하세요.
오프라인에서 로그아웃하면 로컬 로그인 정보는 즉시 정리하고, 서버 폐기는 다음 실행 때 재시도합니다.

`.env`에서 서버 주소를 설정합니다. 주소에 `/api/v1`을 포함하세요.

```dotenv
# Android 에뮬레이터 → Mac에서 실행 중인 API
EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8000/api/v1
# 기존 운영 API를 연결할 때는 위 줄을 해당 HTTPS 주소로 변경
# EXPO_PUBLIC_API_BASE_URL=https://api.refit.live/api/v1

# PHOTO_PIPELINE=pod인 실제 서버에서만 설정
EXPO_PUBLIC_POD_BASE_URL=
# /mobile/config가 없는 서버에서는 서버 PHOTO_PIPELINE에 맞춰 지정
EXPO_PUBLIC_PHOTO_PIPELINE=storage
REFIT_ALLOW_HTTP=true

# 카카오 Developers의 네이티브 앱 키. 두 값은 같아야 합니다.
KAKAO_NATIVE_APP_KEY=
EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY=

# 로컬 서버 실행 스크립트용. 이 앱 폴더 기준 상대 경로 또는 절대 경로
REFIT_BACKEND_DIR=../KingDreamTree-Backend
```

카카오 키는 코드에 넣지 않고 빌드 환경변수로만 전달합니다.
- `KAKAO_NATIVE_APP_KEY`: prebuild 시 `app.config.ts`가 `@react-native-kakao/core` 플러그인에 넘깁니다.
  Android 매니페스트에 `kakao{키}://oauth` 콜백과 `AuthCodeHandlerActivity`가 추가됩니다.
- `EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY`: JS에서 SDK를 초기화할 때 씁니다. 번들에 포함되며 네이티브 앱 키는 비밀값이 아닙니다.
- 두 값이 다르면 `app.config.ts`가 오류를 냅니다. 키가 없으면 플러그인을 건너뛰고,
  앱은 크래시 없이 로그인 화면에 **카카오 설정 없음**을 표시합니다.
- 키를 바꾸면 `npm run android:local`로 prebuild·네이티브 빌드를 다시 해야 합니다.
  JS 키만 바꿀 때는 Metro를 `--clear`로 재시작합니다.
- Kakao Android SDK는 Kakao Maven 저장소에서 받습니다. `expo-build-properties`의 `extraMavenRepos`로 추가합니다.
- Android 패키지는 `com.kingdreamtree.refit`입니다. 카카오 Developers에 등록한 패키지명·키 해시와 같아야 합니다.

에뮬레이터의 `localhost`는 에뮬레이터 자신입니다. Mac의 API는 `10.0.2.2`로 연결합니다.
실제 휴대폰에서는 접근 가능한 서버 주소를 사용하세요. 배포 빌드에서는 HTTPS 주소를
설정하고 `REFIT_ALLOW_HTTP=false`를 사용합니다. `EXPO_PUBLIC_*` 값은 앱에 포함되므로
Supabase service role, OpenAI 키, OAuth secret을 넣지 마세요.
서버 코드는 이 저장소에 복제하지 않습니다. 실행 중인 원격 API를 사용할 때는 로컬 백엔드
체크아웃이 필요 없으며, `.env` 설정 후 `npm run android:local`만 실행합니다.

## 폰트

- 본문: Pretendard 1.3.9 (Regular·SemiBold·Bold OTF, SIL OFL 1.1), 공식 GitHub 릴리스 [orioncactus/pretendard](https://github.com/orioncactus/pretendard). 라이선스: `assets/fonts/LICENSE-Pretendard.txt`.
- 워드마크: 이사만루체 Bold(GongGothic Bold, (주)공게임즈, 상업 사용·임베딩 허용, 수정 후 유료 판매 금지). 웹과 같은 눈누 CDN woff를 TTF 컨테이너로만 바꿨다. 출처와 라이선스: `assets/fonts/LICENSE-GongGothic.txt`. 공식 TTF로 교체할 수 있다(파일명 `GongGothic-Bold.ttf` 유지).
- 폰트는 `expo-font`의 `useFonts`로 실행 시 로드한다. 로드에 실패하면 시스템 글꼴로 표시한다.

## 브랜드 에셋

- 아이콘·adaptive 아이콘·스플래시: `assets/brand/{icon,adaptive-foreground,splash-logo}.png`.
  `scripts/generate-brand-assets.py`가 워드마크 폰트의 글리프 외곽선을 SVG path로 만들고 resvg로 PNG를 렌더링한다(`pip install fonttools resvg-py`).
- 일러스트: `assets/illustrations/*.webp`. 원본은 웹 `src/assets`와 `asset-drafts`이고, `scripts/optimize-illustrations.py`로 리사이즈·압축했다.
- 아이콘·스플래시, 카메라 제거, NetInfo는 네이티브 변경이라 `npm run android:local`로 다시 빌드해야 반영된다.

## 알려진 제한

- 코치 "다시 적용"은 서버에 멱등 API가 없어 완전한 중복 방지가 아니다. 첫 요청 뒤 60초가 지나고, 보내기 직전에 다시 조회한 revision에 같은 변경이 없고, 루틴 버전이 같을 때만 보낸다. 그래도 처리가 늦은 첫 요청과 겹칠 수 있다.
- 카카오 로그인 직후 새 토큰을 보안 저장소에 쓰는 짧은 동안, 같은 앱 실행 안의 다른 요청은 이전 세션 상태(보통 비로그인)를 볼 수 있다.

## 키 없이 로컬 체험 (현재 사용 불가)

> `dev:local`·`test:api`·`backend:local`은 레포에 없는 로컬 체험 서버(`app.local.main`) 전용이라
> 현재 사용할 수 없습니다. 이 서버는 새 Bearer 인증을 지원하지 않습니다.
> 앱에서도 `X-User-Id` 게스트 계정과 **샘플로 먼저 둘러보기**(`/local/sample`) 경로를 제거했습니다.
> 아래 내용은 기록용으로 남겨 둡니다.

현재 워크스페이스에서는 다음과 같이 배치합니다.

```text
kingdreamtree/
├── android/                     # 이 앱
├── KingDreamTree-Backend/        # 기존 백엔드
└── kingdreamtree-fe/             # 기존 웹
```

백엔드 가상환경이 없다면 최초 한 번 준비합니다.

```bash
cd ../KingDreamTree-Backend
python3.11 -m venv .venv
.venv/bin/pip install -r requirements.txt
cd ../android
npm run dev:local
```

`dev:local`은 `app.local.main` SQLite 체험 서버와 S23 앱을 함께 실행합니다.
이 명령은 항상 로컬 체험 API(`10.0.2.2:8000`)를 사용합니다.
홈의 **샘플로 먼저 둘러보기** → 분석 → 루틴 → 운동 완료 → 코치 흐름을 체험할 수 있습니다.
분석·코치는 고정 샘플, OCR은 수동 입력이며 운동 기록과 루틴 변경은 실제 저장됩니다.
데이터는 백엔드의 `data/local/refit.sqlite3`, 서버 로그는 이 폴더의 `.expo/local-api.log`에
저장합니다. 자동 시작한 서버는 터미널 종료 후에도 유지됩니다.

서버만 직접 실행/종료하려면 `npm run backend:local`을 별도 터미널에서 실행하세요.
실제 Supabase/AI 연결은 백엔드 `.env`와 워커를 준비한 뒤 `npm run backend:service`로
실행합니다. 백엔드를 다른 위치에 두면 `REFIT_BACKEND_DIR`를 변경하세요.

## 검사

```bash
npm run typecheck
npm test
npm run test:android
npm run export:android
```

자세 검사는 Android 개발 빌드에서 확인합니다. 사진은 앨범 업로드만 지원합니다(실시간·직접 촬영 없음, CAMERA 권한 없음). 브라우저 미리보기(`npm run web`)는
샘플 경로의 UI 확인용이며, 브라우저에서는 API 주소를 `http://127.0.0.1:8000/api/v1`로 설정합니다.

## GitHub 저장소

저장소: [KingDreamTree/android](https://github.com/KingDreamTree/android).
이 폴더가 저장소 루트이며 기본 브랜치는 `main`입니다.

다른 환경에서는 다음과 같이 내려받습니다.

```bash
git clone https://github.com/KingDreamTree/android.git
cd android
npm ci
cp .env.example .env
```

비공개 저장소이므로 해당 저장소에 접근 가능한 GitHub 계정 인증이 필요합니다.
백엔드는 별도 저장소이며 위의 백엔드 연결 설정을 따르세요.

`.gitignore`는 node_modules, .env, 빌드 결과, 로컬 SDK 경로와 서명 키를 제외합니다.
`.env.example`, `package-lock.json`, `assets/`, `shared/`,
`modules/refit-pose/android/src/main/assets/pose_landmarker_lite.task`는 포함합니다.

## 기존 API 연동 범위

오늘 운동, 루틴 버전 이력과 과거 Day 상세, 분석 세부 결과, 사진 링크 재발급,
인바디 검증 안내와 재시도 복구를 포함합니다. [API 연결표와 검증 방법](docs/api-integration.md)을 참고하세요.
