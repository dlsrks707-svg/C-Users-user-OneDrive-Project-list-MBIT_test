# MBTI 정밀 테스트 (Android)

56문항으로 4개 축(E/I · S/N · T/F · J/P)과 8개 인지기능을 함께 진단하는 안드로이드 앱입니다.
축이 애매하게 걸리면(45~55%) 상황 판별 문항으로 한 번 더 확인합니다.

- **버전**: v1.0.0 (versionCode 1, versionName 1.0.0)
- **패키지**: `com.dlsrks707.mbtitest`
- **APK**: [`apk/mbti-test.apk`](apk/mbti-test.apk) · [릴리스 v1.0.0](https://github.com/dlsrks707-svg/C-Users-user-OneDrive-Project-list-MBIT_test/releases/tag/v1.0.0)
- **지원**: Android 7.0(API 24) ~ Android 14(API 34) / targetSdk 34

## 설치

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
| 안드로이드 | `app/src/test/.../MainActivityLaunchTest.kt` (Robolectric) | API 24·34 실행, versionName 1.0.0, `LOAD_NO_CACHE`, 권한 없음, 뒤로가기 | **7 통과** |
| 정적 검사 | `./gradlew lintDebug` | | **오류 0** (경고 1: WebViewApiAvailability) |

```bash
npm install      # jsdom
npm test         # 엔진 + 화면 테스트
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
tests/                      # Node 테스트
apk/mbti-test.apk           # 배포용 APK
```

## 알아둘 점

- 이 테스트는 자기 이해를 돕기 위한 것이며 심리 진단이나 의학적 판단이 아닙니다. MBTI는 학술적으로 검증된 진단 도구가 아닙니다.
- 8개 인지기능 점수는 MBTI 이론의 기능 위계를 참고해 문항을 배분한 결과이며, 별도의 표준화 규준과 비교한 값은 아닙니다.
- 응답과 결과는 기기에만 저장되며 서버로 전송되지 않습니다. 앱을 삭제하면 함께 사라집니다.
