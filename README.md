# MBTI 정밀 테스트 (Android 앱 + 웹 PWA)

56문항으로 4개 축(E/I · S/N · T/F · J/P)과 8개 인지기능을 함께 진단합니다.
축이 애매하게 걸리면(45~55%) 상황 판별 문항으로 한 번 더 확인합니다.
같은 앱을 **안드로이드 APK**와 **브라우저에서 설치하는 PWA(웹)** 두 가지로 쓸 수 있습니다.

- **버전**: v1.0.0 / v1.0.0 PWA (versionCode 1)
- **패키지**: `com.dlsrks707.mbtitest`
- **APK**: [`apk/mbti-test.apk`](apk/mbti-test.apk) · [릴리스 v1.0.0](https://github.com/dlsrks707-svg/C-Users-user-OneDrive-Project-list-MBIT_test/releases/tag/v1.0.0)
- **PWA(웹)**: <https://dlsrks707-svg.github.io/C-Users-user-OneDrive-Project-list-MBIT_test/>
- **지원**: Android 7.0(API 24) ~ Android 14(API 34) / targetSdk 34 · Chrome·Safari 등 최신 모바일 브라우저

## 설치 — 웹(PWA)

1. 안드로이드 크롬에서 위 **PWA(웹)** 주소를 엽니다.
2. 시작 화면 아래의 **"홈 화면에 앱으로 설치"** 카드에서 **설치**를 누릅니다.
   (카드가 안 보이면 크롬 오른쪽 위 ⋮ 메뉴 → **앱 설치** / **홈 화면에 추가**)
3. 홈 화면의 `MBTI 테스트` 아이콘으로 열면 주소창 없이 전체 화면으로 실행되고, 인터넷이 없어도 열립니다.

- 첫 방문 때 Service Worker 가 앱 전체(HTML·CSS·JS·아이콘)를 캐시해 두므로 이후에는 오프라인에서도 동작합니다.
- 응답·결과는 APK 와 마찬가지로 `localStorage` 에만 저장되고 서버로 전송되지 않습니다.
- iOS 사파리는 설치 프롬프트가 없어 **공유 → 홈 화면에 추가** 안내로 대신합니다.

## 설치 — APK

1. 아래 릴리스에서 `mbti-test.apk`를 내려받습니다.
2. 안드로이드 설정에서 "출처를 알 수 없는 앱 설치"를 허용한 뒤 APK를 엽니다.
3. 앱은 인터넷 권한이 없습니다. 모든 문항과 결과는 APK 안에 들어 있고 응답은 기기 안에만 저장됩니다.

## 무엇을 재는가

### 56개 핵심 문항

- 축마다 **14문항**: 4축 × 14 = 56문항
- 축마다 **정방향 7문항 / 역방향 7문항**의 50:50 배분으로 동조 편향(acquiescence bias)을 줄였습니다.
- 8개 융 심리기능(`Ni Ne Si Se Ti Te Fi Fe`)에 각각 **7문항**씩 고르게 배분했습니다.
- 일상의 행동·인지 습관을 묻는 중립적 문장으로, 사회적 바람직성 편향을 줄였습니다.
- 5점 리커트(전혀 아니다 / 아니다 / 보통이다 / 그렇다 / 매우 그렇다)로 모바일 터치에 맞췄습니다.

### 채점

| 값 | 규칙 |
| --- | --- |
| 문항 점수 | 응답 1~5 → `raw = 응답 - 3` (−2 ~ +2) |
| 축 점수 | `Σ (방향 × raw)` — 축마다 −28 ~ +28 |
| 축 비율 | `(축 점수 + 28) / 56 × 100` |
| 인지기능 | 기능별 7문항 raw 합 → 0~100%로 정규화 |
| 경계선 | 축 비율 45% ~ 55% |

### 동적 경계선 판별

45~55%에 걸린 축이 있으면, 56문항이 끝난 뒤 **그 축에 대해서만** 상황 판별 문항 3개를 추가로 묻습니다
(최대 4축 × 3 = 12문항). 판별 문항 하나는 핵심 문항 2개 무게이고, A/B 선택지의 좌우는 문항마다 섞여 있습니다.

### 결과

- 4글자 유형 + 유형명, 축별 비율(%)과 명확도(매우 명확 / 명확 / 다소 명확 / 경계선)
- 경계선 배지와 "판별 문항 반영" 표시
- 8개 인지기능 점수와 지배/보조/3차/열등 **인지기능 스택** (예: `Ni - Fe - Ti - Se`)
- 16유형 한국어 프로필: 핵심 성향, 강점 3, 주의할 점 2, 스택 설명, 잘 맞는 유형
- 결과 텍스트 복사/공유, 다시 테스트하기

## 앱 동작

- **WebView + Kotlin 셸**: `WebViewAssetLoader`(`https://appassets.androidplatform.net/assets/index.html?v=1.0.0`)로 로드하고
  실패하면 `file:///android_asset/index.html`로 한 번 더 시도합니다. 그래도 실패하면 앱이 죽는 대신 원인을 보여주는 네이티브 화면이 나옵니다.
- **캐시 방지**: `LOAD_NO_CACHE` + `clearCache(true)` + 에셋 응답의 `Cache-Control: no-store`
- **상태 보존**: `configChanges`(orientation·screenSize·density·fontScale 등)로 화면을 돌려도 문항 진행이 끊기지 않습니다.
- **이어하기**: 응답은 매번 `localStorage`에 저장되어 앱을 닫아도 이어서 할 수 있습니다.
- **뒤로가기**: 결과 → 시작 화면, 문항 → 이전 문항으로 이동하고, 더 되돌릴 곳이 없을 때만 앱이 닫힙니다.
- **권한 없음**: 인터넷을 포함해 어떤 권한도 요청하지 않습니다.

## PWA(웹) 동작

- **구성**: `docs/` 를 GitHub Pages(`main` 브랜치 `/docs`)로 그대로 서비스합니다. 빌드 과정 없이 정적 파일만 올라갑니다.
- **manifest**: `docs/manifest.webmanifest` — `name` "MBTI 정밀 테스트", `short_name` "MBTI 테스트", `start_url`·`scope` `./`,
  `display` standalone, `theme_color` `#10132b`, `background_color` `#0d1026`, 아이콘 192(any)·512(any maskable).
- **Service Worker**: `docs/sw.js` — 설치 시 앱 셸 10개 파일을 미리 캐시, 활성화 시 이전 캐시 삭제.
  화면 이동은 네트워크 우선(실패 시 캐시된 `index.html`), 정적 파일은 캐시 우선 + 백그라운드 갱신.
- **설치 안내**: `docs/pwa.js` — 크롬이 `beforeinstallprompt` 를 보내면 시작 화면에 "홈 화면에 앱으로 설치" 카드를 띄우고,
  `display-mode: standalone` 이면 숨깁니다. 닫으면 14일간 다시 띄우지 않습니다.
  iOS 사파리는 "공유 → 홈 화면에 추가" 안내로 대체합니다.
- **앱 본체 공유**: `app.js`·`mbti-data.js`·`mbti-engine.js`·`style.css` 는 `app/src/main/assets/` 와 **바이트 단위로 동일**합니다
  (`tests/pwa.test.js` 가 검사). 웹 전용 동작만 `docs/pwa.js`·`docs/sw.js` 에 따로 두었습니다.
- **업데이트**: 파일을 고칠 때는 `app/src/main/assets/` 를 먼저 고친 뒤 `docs/` 로 복사하고, `sw.js` 의 `VERSION` 을 올리면
  다음 방문에서 새 캐시로 교체됩니다.

## 빌드

```bash
# 요구: JDK 17, Android SDK 34
./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
./gradlew lintDebug            # 오류 0
./gradlew testDebugUnitTest    # Robolectric (API 24 · API 34)
```

## 테스트

| 구분 | 파일 | 내용 | 결과 |
| --- | --- | --- | --- |
| 채점 엔진 | `tests/engine.test.js` | 56문항 구조(정·역 50:50, 8기능 균형), 결정적 채점, 유형 판정, 경계선·판별 문항, 16프로필 완전성 | **29 통과** |
| 화면 동작 | `tests/ui.test.js` (jsdom) | 시작 → 56문항 → 판별 → 결과, 이전 문항, 뒤로가기, localStorage 이어하기, 이전 결과 보기, 다시 하기 | **23 통과** |
| PWA 정적 검증 | `tests/pwa.test.js` | manifest 필드·아이콘 실물 크기(PNG IHDR), sw 프리캐시 목록과 실파일 일치, index.html 연결, 앱 에셋 동기화 | **25 통과** |
| PWA 설치 안내 | `tests/pwa-ui.test.js` (jsdom) | 버전 배지 `v1.0.0 PWA`, beforeinstallprompt → 배너 표시, 설치 버튼 → `prompt()`, standalone 시 숨김, 닫기 후 재표시 안 함 | **8 통과** |
| 안드로이드 | `app/src/test/.../MainActivityLaunchTest.kt` (Robolectric) | API 24·34 실행, versionName 1.0.0, `LOAD_NO_CACHE`, 권한 없음, 뒤로가기 | **7 통과** |
| 정적 검사 | `./gradlew lintDebug` | | **오류 0** (경고 1: WebViewApiAvailability) |

```bash
npm install          # jsdom
npm test             # 엔진 + 화면 + PWA 검증 (85개: 29 + 23 + 25 + 8)
npm run test:app     # APK 에셋 대상 엔진·화면 테스트 (52)
npm run test:docs    # docs/ 사본 대상 같은 엔진·화면 테스트 (52)
npm run test:pwa     # manifest·SW·아이콘·설치 안내 (33)
```

## 구조

```
app/src/main/assets/        # 화면과 로직 (앱에 그대로 들어감)
  index.html                # 시작 / 문항 / 판별 / 결과 화면
  style.css                 # 모바일 우선 스타일
  app.js                    # 화면 제어, 저장, 뒤로가기, 공유
  mbti-engine.js            # 채점 엔진 (순수 JS, 테스트 대상)
  mbti-data.js              # 56문항 · 12판별문항 · 16유형 프로필
app/src/main/java/.../MainActivity.kt   # WebView 셸
app/src/test/java/.../MainActivityLaunchTest.kt
docs/                       # PWA (GitHub Pages 로 서비스)
  index.html                # 앱 셸 + manifest/테마/설치 배너
  app.js · mbti-*.js · style.css   # app/src/main/assets/ 와 동일
  pwa.js                    # Service Worker 등록, 설치 프롬프트, 버전 배지
  sw.js                     # 오프라인 캐시
  manifest.webmanifest
  icons/                    # icon-192 · icon-512 · apple-touch-icon
tests/                      # Node 테스트 (engine · ui · pwa · pwa-ui)
tools/make-icons.py         # PWA 아이콘 생성 스크립트 (Pillow)
apk/mbti-test.apk           # 배포용 APK
```

## 알아둘 점

- 이 테스트는 자기 이해를 돕기 위한 것이며 심리 진단이나 의학적 판단이 아닙니다. MBTI는 학술적으로 검증된 진단 도구가 아닙니다.
- 8개 인지기능 점수는 MBTI 이론의 기능 위계를 참고해 문항을 배분한 결과이며, 별도의 표준화 규준과 비교한 값은 아닙니다.
- 응답과 결과는 기기에만 저장되며 서버로 전송되지 않습니다. 앱을 삭제하면 함께 사라집니다.
