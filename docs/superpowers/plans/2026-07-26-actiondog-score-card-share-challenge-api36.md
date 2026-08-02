# 액션독 스코어 카드 공유 + 도전 링크 + API 36 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 액션독(Expo RN) 앱에 게임 종료 스코어 카드 이미지 공유, 커스텀 스킴 도전 링크 처리, Android 16/API 36 대응을 추가한다.

**Architecture:** 기존 클린 아키텍처(domain/application/infrastructure/presentation)를 그대로 따른다. 순수 로직(링크 파싱·공유 문구·캐시 정리 선택)은 `application/`에 두고 vitest로 TDD한다. 네이티브 캡처/공유는 `infrastructure/share/`에서 `react-native-view-shot` + `expo-file-system` + `expo-sharing`으로 오케스트레이션한다. 딥링크는 `App.tsx`에서 수신해 `challengeScore`를 상태로 보유하고 AsyncStorage로 백업하며, `StartScreen`/`GameScreen`에 prop으로 전달한다.

**Tech Stack:** Expo SDK 53, React Native 0.79.6, React 19, TypeScript, vitest. 신규: `react-native-view-shot`, `expo-sharing` (`expo-file-system`은 이미 존재).

작업 디렉터리: `apps/action-dog/` (모든 상대 경로는 이 기준). 모노레포 루트: `/Users/limgiho/Desktop/Source/MonoRepoApp`.

**참고 스펙:** `docs/superpowers/specs/2026-07-26-actiondog-score-card-share-challenge-api36-design.md`

---

## 파일 구조

**신규 생성**
- `apps/action-dog/src/application/challengeLink.ts` — 도전 링크 순수 로직(파싱·생성·결과 판정)
- `apps/action-dog/src/application/scoreShare.ts` — 공유 문구·Play 링크·캐시 정리 순수 로직
- `apps/action-dog/src/infrastructure/share/scoreCardShare.ts` — 네이티브 캡처+공유 오케스트레이션
- `apps/action-dog/src/presentation/components/ScoreCardCanvas.tsx` — 오프스크린 1080×1080 카드 View
- `apps/action-dog/tests/challengeLink.test.js` — challengeLink 단위 테스트
- `apps/action-dog/tests/scoreShare.test.js` — scoreShare 단위 테스트

**수정**
- `apps/action-dog/src/application/storageKeys.ts` — 도전 점수 저장 키 추가
- `apps/action-dog/App.tsx` — 딥링크 수신, `challengeScore` 상태, prop 전달
- `apps/action-dog/src/presentation/screens/ActionDogGameScreen.tsx` — 스코어 카드/공유 버튼/도전 결과 UI
- `apps/action-dog/src/presentation/screens/ActionDogStartScreen.tsx` — 도전 배너
- `apps/action-dog/package.json` — 의존성 추가

---

## Task 1: 의존성 추가

**Files:**
- Modify: `apps/action-dog/package.json`

- [ ] **Step 1: expo install로 호환 버전 의존성 추가**

모노레포 루트에서 실행(Expo가 SDK 53 호환 버전을 골라 `package.json`에 기록):

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx expo install react-native-view-shot expo-sharing
```

Expected: `package.json` dependencies에 `react-native-view-shot`, `expo-sharing` 추가. (`expo-file-system`은 이미 존재하므로 건드리지 않음.)

- [ ] **Step 2: 설치 확인**

```bash
ls /Users/limgiho/Desktop/Source/MonoRepoApp/node_modules/react-native-view-shot /Users/limgiho/Desktop/Source/MonoRepoApp/node_modules/expo-sharing
```

Expected: 두 디렉터리 모두 존재.

- [ ] **Step 3: Commit**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/package.json pnpm-lock.yaml && git commit -m "chore(action-dog): add view-shot and expo-sharing deps"
```

---

## Task 2: challengeLink 순수 로직 (TDD)

도전 링크 파싱/검증/생성/결과 판정. `react-native` 의존 없음 → vitest에서 직접 테스트.

**Files:**
- Create: `apps/action-dog/src/application/challengeLink.ts`
- Test: `apps/action-dog/tests/challengeLink.test.js`

- [ ] **Step 1: 실패하는 테스트 작성**

`apps/action-dog/tests/challengeLink.test.js`:

```javascript
import { describe, expect, it } from 'vitest';

import {
  MAX_CHALLENGE_SCORE,
  buildChallengeUrl,
  parseChallengeUrl,
  resolveChallengeResult,
} from '../src/application/challengeLink';

describe('parseChallengeUrl', () => {
  it('정상 도전 링크에서 점수를 읽는다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=12345&v=1')).toEqual({ score: 12345 });
  });

  it('score 파라미터 순서가 달라도 읽는다', () => {
    expect(parseChallengeUrl('actiondog://challenge?v=1&score=42')).toEqual({ score: 42 });
  });

  it('score=0 은 유효하다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=0&v=1')).toEqual({ score: 0 });
  });

  it('음수 점수는 차단한다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=-5&v=1')).toBeNull();
  });

  it('숫자가 아닌 점수는 차단한다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=abc&v=1')).toBeNull();
    expect(parseChallengeUrl('actiondog://challenge?score=1.5&v=1')).toBeNull();
    expect(parseChallengeUrl('actiondog://challenge?score=&v=1')).toBeNull();
  });

  it('비정상적으로 큰 점수는 차단한다', () => {
    expect(parseChallengeUrl(`actiondog://challenge?score=${MAX_CHALLENGE_SCORE + 1}&v=1`)).toBeNull();
  });

  it('score가 없으면 null', () => {
    expect(parseChallengeUrl('actiondog://challenge?v=1')).toBeNull();
  });

  it('다른 스킴/호스트는 null', () => {
    expect(parseChallengeUrl('actiondog://home?score=10')).toBeNull();
    expect(parseChallengeUrl('https://example.com/challenge?score=10')).toBeNull();
    expect(parseChallengeUrl('actiondog://challengeX?score=10')).toBeNull();
  });

  it('빈 값/비문자열은 null', () => {
    expect(parseChallengeUrl('')).toBeNull();
    expect(parseChallengeUrl(null)).toBeNull();
    expect(parseChallengeUrl(undefined)).toBeNull();
  });
});

describe('buildChallengeUrl', () => {
  it('점수로 도전 URL을 만든다', () => {
    expect(buildChallengeUrl(999)).toBe('actiondog://challenge?score=999&v=1');
  });

  it('round-trip: build 후 parse하면 같은 점수', () => {
    expect(parseChallengeUrl(buildChallengeUrl(777))).toEqual({ score: 777 });
  });
});

describe('resolveChallengeResult', () => {
  it('내 점수가 도전 점수 이상이면 success', () => {
    expect(resolveChallengeResult(100, 100)).toBe('success');
    expect(resolveChallengeResult(101, 100)).toBe('success');
  });

  it('내 점수가 도전 점수 미만이면 retry', () => {
    expect(resolveChallengeResult(99, 100)).toBe('retry');
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx vitest run tests/challengeLink.test.js
```

Expected: FAIL — `Cannot find module '../src/application/challengeLink'`.

- [ ] **Step 3: 최소 구현 작성**

`apps/action-dog/src/application/challengeLink.ts`:

```typescript
// 도전 링크 순수 로직. 향후 Android App Links(https) 전환 시 이 파일만 교체하면 되도록 분리한다.
// 전달받은 점수는 절대 랭킹/최고점수로 신뢰하지 않는다. 도전 화면 표시와 결과 비교에만 쓴다.

export const CHALLENGE_SCHEME = 'actiondog';
export const CHALLENGE_HOST = 'challenge';
export const MAX_CHALLENGE_SCORE = 100_000_000;

export interface ChallengeLink {
  score: number;
}

export type ChallengeResult = 'success' | 'retry';

const CHALLENGE_URL_PREFIX = `${CHALLENGE_SCHEME}://${CHALLENGE_HOST}`;

const readScoreParam = (query: string): string | null => {
  for (const pair of query.split('&')) {
    const eq = pair.indexOf('=');
    const key = eq === -1 ? pair : pair.slice(0, eq);
    if (key === 'score') {
      return eq === -1 ? '' : pair.slice(eq + 1);
    }
  }
  return null;
};

export const parseChallengeUrl = (url: string | null | undefined): ChallengeLink | null => {
  if (typeof url !== 'string' || url.length === 0) {
    return null;
  }

  // 스킴+호스트가 정확히 actiondog://challenge 여야 한다 (challengeX 등 방지).
  const rest = url.slice(CHALLENGE_URL_PREFIX.length);
  if (!url.startsWith(CHALLENGE_URL_PREFIX) || (rest.length > 0 && rest[0] !== '?' && rest[0] !== '/')) {
    return null;
  }

  const queryIndex = url.indexOf('?');
  if (queryIndex === -1) {
    return null;
  }

  const scoreRaw = readScoreParam(url.slice(queryIndex + 1));
  if (scoreRaw === null || !/^\d+$/.test(scoreRaw)) {
    return null; // 숫자만 허용 → 음수/소수/빈값/문자 차단
  }

  const score = Number(scoreRaw);
  if (!Number.isFinite(score) || score < 0 || score > MAX_CHALLENGE_SCORE) {
    return null;
  }

  return { score };
};

export const buildChallengeUrl = (score: number): string =>
  `${CHALLENGE_URL_PREFIX}?score=${score}&v=1`;

export const resolveChallengeResult = (myScore: number, challengeScore: number): ChallengeResult =>
  myScore >= challengeScore ? 'success' : 'retry';
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx vitest run tests/challengeLink.test.js
```

Expected: PASS (전체 통과).

- [ ] **Step 5: Commit**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/src/application/challengeLink.ts apps/action-dog/tests/challengeLink.test.js && git commit -m "feat(action-dog): add challenge link parser/validator (TDD)"
```

---

## Task 3: scoreShare 순수 로직 (TDD)

공유 문구, Play 스토어 URL, 캐시 정리 대상 선택. `react-native` 의존 없음.

**Files:**
- Create: `apps/action-dog/src/application/scoreShare.ts`
- Test: `apps/action-dog/tests/scoreShare.test.js`

- [ ] **Step 1: 실패하는 테스트 작성**

`apps/action-dog/tests/scoreShare.test.js`:

```javascript
import { describe, expect, it } from 'vitest';

import {
  PLAY_STORE_URL,
  SHARE_CACHE_PREFIX,
  buildShareCacheFileName,
  buildShareText,
  selectStaleShareFiles,
} from '../src/application/scoreShare';

describe('buildShareText', () => {
  it('점수와 Play 링크, 도전 링크를 포함한다', () => {
    const text = buildShareText(12345);
    expect(text).toContain('12345');
    expect(text).toContain('내 기록에 도전해보세요');
    expect(text).toContain(PLAY_STORE_URL);
    expect(text).toContain('actiondog://challenge?score=12345&v=1');
  });
});

describe('buildShareCacheFileName', () => {
  it('공유 캐시 prefix로 시작하고 png로 끝난다', () => {
    const name = buildShareCacheFileName(42);
    expect(name.startsWith(SHARE_CACHE_PREFIX)).toBe(true);
    expect(name.endsWith('.png')).toBe(true);
  });
});

describe('selectStaleShareFiles', () => {
  it('공유 캐시 파일만 골라 정리 대상으로 반환한다', () => {
    const files = [
      `${SHARE_CACHE_PREFIX}old-1.png`,
      `${SHARE_CACHE_PREFIX}old-2.png`,
      'other-file.png',
      'audio.mp3',
    ];
    expect(selectStaleShareFiles(files)).toEqual([
      `${SHARE_CACHE_PREFIX}old-1.png`,
      `${SHARE_CACHE_PREFIX}old-2.png`,
    ]);
  });

  it('keep로 지정한 파일은 제외한다', () => {
    const files = [`${SHARE_CACHE_PREFIX}a.png`, `${SHARE_CACHE_PREFIX}b.png`];
    expect(selectStaleShareFiles(files, `${SHARE_CACHE_PREFIX}b.png`)).toEqual([`${SHARE_CACHE_PREFIX}a.png`]);
  });

  it('빈 목록은 빈 배열', () => {
    expect(selectStaleShareFiles([])).toEqual([]);
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx vitest run tests/scoreShare.test.js
```

Expected: FAIL — `Cannot find module '../src/application/scoreShare'`.

- [ ] **Step 3: 최소 구현 작성**

`apps/action-dog/src/application/scoreShare.ts`:

```typescript
import { buildChallengeUrl } from './challengeLink';

export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.giholim.actiondog';
export const SHARE_CACHE_PREFIX = 'actiondog-score-';

export const buildShareText = (score: number): string =>
  [
    `액션독에서 ${score}점을 기록했어요! 내 기록에 도전해보세요.`,
    PLAY_STORE_URL,
    buildChallengeUrl(score),
  ].join('\n');

export const buildShareCacheFileName = (score: number): string =>
  `${SHARE_CACHE_PREFIX}${score}-${Date.now()}.png`;

// 캐시 디렉터리 파일명 목록에서 오래된 공유 이미지(현재 파일 제외)를 정리 대상으로 고른다.
export const selectStaleShareFiles = (fileNames: string[], keepFileName?: string): string[] =>
  fileNames.filter((name) => name.startsWith(SHARE_CACHE_PREFIX) && name !== keepFileName);
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx vitest run tests/scoreShare.test.js
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/src/application/scoreShare.ts apps/action-dog/tests/scoreShare.test.js && git commit -m "feat(action-dog): add share text and cache cleanup logic (TDD)"
```

---

## Task 4: 오프스크린 스코어 카드 컴포넌트

1080×1080 카드를 화면 밖에 렌더해 `captureRef`로 캡처할 수 있게 한다. 점수를 가장 크게, 한글은 시스템 폰트로 렌더한다.

**Files:**
- Create: `apps/action-dog/src/presentation/components/ScoreCardCanvas.tsx`

- [ ] **Step 1: 컴포넌트 작성**

`apps/action-dog/src/presentation/components/ScoreCardCanvas.tsx`:

```tsx
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

export const SCORE_CARD_SIZE = 1080;

interface ScoreCardCanvasProps {
  score: number;
  bestCombo: number;
}

// 화면 밖에 배치되는 1080x1080 카드. 부모가 이 View의 ref를 captureRef로 캡처한다.
// collapsable={false}로 두어 네이티브 뷰가 반드시 생성되도록 한다.
export const ScoreCardCanvas = React.forwardRef<View, ScoreCardCanvasProps>(
  ({ score, bestCombo }, ref) => (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.header}>
        <Image source={require('../../../assets/icon-foreground.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.appName}>액션독</Text>
      </View>

      <View style={styles.scoreBlock}>
        <Text style={styles.scoreLabel}>최종 점수</Text>
        <Text style={styles.scoreValue} numberOfLines={1} adjustsFontSizeToFit>
          {score.toLocaleString('ko-KR')}
        </Text>
      </View>

      <View style={styles.statsRow}>
        <Text style={styles.statText}>최고 콤보 {bestCombo}</Text>
      </View>

      <Image source={require('../../../assets/health-dog.png')} style={styles.character} resizeMode="contain" />

      <Text style={styles.challengeLine}>내 기록을 넘을 수 있을까요?</Text>
      <Text style={styles.linkLine}>actiondog://challenge · Google Play: 액션독</Text>
    </View>
  ),
);

ScoreCardCanvas.displayName = 'ScoreCardCanvas';

const styles = StyleSheet.create({
  card: {
    width: SCORE_CARD_SIZE,
    height: SCORE_CARD_SIZE,
    backgroundColor: '#0b0f1f',
    paddingHorizontal: 90,
    paddingVertical: 96,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
  },
  logo: {
    width: 120,
    height: 120,
  },
  appName: {
    color: '#f8f9ff',
    fontSize: 84,
    fontWeight: '900',
    letterSpacing: 2,
  },
  scoreBlock: {
    alignItems: 'center',
  },
  scoreLabel: {
    color: '#8ea0d0',
    fontSize: 56,
    fontWeight: '700',
    marginBottom: 8,
  },
  scoreValue: {
    color: '#ffd84d',
    fontSize: 300,
    fontWeight: '900',
    lineHeight: 320,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 32,
  },
  statText: {
    color: '#dfe8ff',
    fontSize: 64,
    fontWeight: '800',
  },
  character: {
    width: 360,
    height: 360,
  },
  challengeLine: {
    color: '#ffffff',
    fontSize: 72,
    fontWeight: '900',
    textAlign: 'center',
  },
  linkLine: {
    color: '#8ea0d0',
    fontSize: 40,
    fontWeight: '600',
    textAlign: 'center',
  },
});
```

- [ ] **Step 2: 타입 체크**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx tsc --noEmit
```

Expected: 에러 없음. (에러 시 import 경로/타입 수정 후 재실행.)

- [ ] **Step 3: Commit**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/src/presentation/components/ScoreCardCanvas.tsx && git commit -m "feat(action-dog): add offscreen 1080x1080 score card canvas"
```

---

## Task 5: 네이티브 캡처+공유 오케스트레이션

`react-native-view-shot`로 카드 View를 PNG로 캡처 → 캐시 디렉터리 저장 → 오래된 공유 이미지 정리 → `expo-sharing`으로 시스템 공유 시트 오픈.

**Files:**
- Create: `apps/action-dog/src/infrastructure/share/scoreCardShare.ts`

- [ ] **Step 1: 구현 작성**

`apps/action-dog/src/infrastructure/share/scoreCardShare.ts`:

```typescript
import type React from 'react';
import type { View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

import {
  SHARE_CACHE_PREFIX,
  buildShareCacheFileName,
  buildShareText,
  selectStaleShareFiles,
} from '../../application/scoreShare';
import { SCORE_CARD_SIZE } from '../../presentation/components/ScoreCardCanvas';

export interface ShareScoreCardResult {
  shared: boolean;
  reason?: 'capture_failed' | 'sharing_unavailable' | 'share_error';
}

// 캐시 디렉터리에서 오래된 공유 이미지(방금 만든 파일 제외)를 삭제한다.
const cleanStaleShareFiles = async (keepUri: string): Promise<void> => {
  const dir = FileSystem.cacheDirectory;
  if (!dir) {
    return;
  }
  try {
    const entries = await FileSystem.readDirectoryAsync(dir);
    const keepName = keepUri.split('/').pop();
    const stale = selectStaleShareFiles(entries, keepName);
    await Promise.all(
      stale.map((name) => FileSystem.deleteAsync(dir + name, { idempotent: true }).catch(() => undefined)),
    );
  } catch {
    // 정리는 베스트에포트. 실패해도 공유는 진행.
  }
};

export const shareScoreCard = async (
  cardRef: React.RefObject<View | null>,
  score: number,
): Promise<ShareScoreCardResult> => {
  const dir = FileSystem.cacheDirectory;
  let capturedUri: string;

  try {
    const target = cardRef.current;
    if (!target || !dir) {
      return { shared: false, reason: 'capture_failed' };
    }
    const tmpUri = await captureRef(target, {
      format: 'png',
      quality: 1,
      width: SCORE_CARD_SIZE,
      height: SCORE_CARD_SIZE,
      result: 'tmpfile',
    });
    // 예측 가능한 prefix로 캐시에 복사(정리 대상 식별용).
    capturedUri = dir + buildShareCacheFileName(score);
    await FileSystem.copyAsync({ from: tmpUri, to: capturedUri });
  } catch {
    return { shared: false, reason: 'capture_failed' };
  }

  await cleanStaleShareFiles(capturedUri);

  try {
    if (!(await Sharing.isAvailableAsync())) {
      return { shared: false, reason: 'sharing_unavailable' };
    }
    // expo-sharing은 Expo FileProvider의 content:// URI로 공유하며 저장소 권한이 필요 없다.
    // dialogTitle에 공유 문구를 넣어 텍스트를 살리는 앱에서 함께 노출한다.
    await Sharing.shareAsync(capturedUri, {
      mimeType: 'image/png',
      dialogTitle: buildShareText(score),
      UTI: 'public.png',
    });
    return { shared: true };
  } catch {
    return { shared: false, reason: 'share_error' };
  }
};

export const SHARE_CACHE_PREFIX_REF = SHARE_CACHE_PREFIX;
```

> 주의: `expo-sharing`은 이미지 파일만 공유한다. 공유 텍스트를 함께 전달하려면 `dialogTitle`을 사용하지만, 카카오톡 등 일부 앱은 이를 무시한다. 그래서 스코어 카드 이미지에 점수·문구·링크를 시각적으로 각인해 정보 손실을 막는다(Task 4).

- [ ] **Step 2: 타입 체크**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx tsc --noEmit
```

Expected: 에러 없음.

- [ ] **Step 3: Commit**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/src/infrastructure/share/scoreCardShare.ts && git commit -m "feat(action-dog): add score card capture and share orchestration"
```

---

## Task 6: 도전 점수 저장 키 + 딥링크 수신 (App.tsx)

`App.tsx`에서 콜드/웜 딥링크를 수신해 `challengeScore` 상태를 만들고 AsyncStorage에 백업한다. 일반 실행 시 `null`이라 도전 UI가 표시되지 않는다.

**Files:**
- Modify: `apps/action-dog/src/application/storageKeys.ts`
- Modify: `apps/action-dog/App.tsx`

- [ ] **Step 1: 저장 키 추가**

`apps/action-dog/src/application/storageKeys.ts` 끝에 추가:

```typescript
export const ACTION_DOG_CHALLENGE_SCORE_KEY = 'action-dog.challenge-score.v1';
```

- [ ] **Step 2: App.tsx 상단 import 추가**

`apps/action-dog/App.tsx`의 import 블록에 추가:

```typescript
import { Linking } from 'react-native';
import { parseChallengeUrl } from './src/application/challengeLink';
import {
  ACTION_DOG_CHALLENGE_SCORE_KEY,
  ACTION_DOG_GAMES_UNTIL_REWARDED_KEY,
} from './src/application/storageKeys';
```

> `ACTION_DOG_GAMES_UNTIL_REWARDED_KEY`는 기존 import에 이미 있으므로 중복 import가 되지 않도록 기존 라인을 위 형태로 합친다. `Linking`은 기존 `react-native` import(`{ StyleSheet, Text, View }`)에 합쳐도 된다.

- [ ] **Step 3: challengeScore 상태 + 수신 effect 추가**

`export default function App() {` 내부, 기존 `const [started, setStarted] = ...` 근처에 상태 추가:

```typescript
  const [challengeScore, setChallengeScore] = React.useState<number | null>(null);
```

기존 effect들 근처(예: rewarded counter effect 아래)에 딥링크 수신 effect 추가:

```typescript
  React.useEffect(() => {
    let mounted = true;

    const applyUrl = (url: string | null | undefined) => {
      const parsed = parseChallengeUrl(url);
      if (!parsed) {
        return; // 잘못된 링크는 무시 → 일반 메인 화면 유지
      }
      if (mounted) {
        setChallengeScore(parsed.score);
      }
      AsyncStorage.setItem(ACTION_DOG_CHALLENGE_SCORE_KEY, String(parsed.score)).catch(() => undefined);
    };

    // 콜드 스타트: 저장된 도전 점수 복원 후, 초기 URL이 있으면 덮어쓴다.
    AsyncStorage.getItem(ACTION_DOG_CHALLENGE_SCORE_KEY)
      .then((stored) => {
        if (!mounted || stored == null) {
          return;
        }
        const parsed = Number(stored);
        if (Number.isFinite(parsed) && parsed >= 0) {
          setChallengeScore(parsed);
        }
      })
      .catch(() => undefined);

    Linking.getInitialURL()
      .then((url) => applyUrl(url))
      .catch(() => undefined);

    const subscription = Linking.addEventListener('url', ({ url }) => applyUrl(url));

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
```

- [ ] **Step 4: 도전 종료 핸들러 추가**

`startRun`/`handleStart` 근처에 도전 클리어 콜백 추가:

```typescript
  const clearChallenge = React.useCallback(() => {
    setChallengeScore(null);
    AsyncStorage.removeItem(ACTION_DOG_CHALLENGE_SCORE_KEY).catch(() => undefined);
  }, []);
```

- [ ] **Step 5: prop 전달 — StartScreen/GameScreen**

`return (`의 JSX에서 두 화면에 `challengeScore`를 넘긴다.

`ActionDogGameScreen`에 추가:

```tsx
        <ActionDogGameScreen
          key={gameSessionKey}
          challengeScore={challengeScore}
          onGoHome={() => setStarted(false)}
          onRestartRun={handleRestartRun}
          restartLoading={starting}
          onSubmitScore={handleSubmitScore}
          onGameCompleted={handleGameCompleted}
        />
```

`ActionDogStartScreen`에 추가 (`onExitChallenge`는 "도전 그만두기"용):

```tsx
        <ActionDogStartScreen
          onStart={handleStart}
          startLoading={starting || !audioReady || !rewardedCounterReady}
          user={user}
          authLoading={authLoading}
          authErrorMessage={errorMessage}
          onLogin={login}
          onLogout={logout}
          challengeScore={challengeScore}
          onExitChallenge={clearChallenge}
        />
```

- [ ] **Step 6: 타입 체크 (아직 하위 컴포넌트 prop 미정의 → 다음 태스크에서 정의)**

이 태스크만으로는 `tsc`가 prop 불일치를 낼 수 있다. Task 7·8에서 prop을 정의한 뒤 통합 타입 체크한다. 여기서는 App.tsx 자체 문법만 확인:

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx tsc --noEmit 2>&1 | grep -E "App.tsx" || echo "App.tsx 자체 오류 없음 (하위 prop 오류는 다음 태스크에서 해소)"
```

- [ ] **Step 7: Commit**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/App.tsx apps/action-dog/src/application/storageKeys.ts && git commit -m "feat(action-dog): receive challenge deep link and persist score in App"
```

---

## Task 7: StartScreen 도전 배너

도전 모드일 때 시작 화면에 `{점수}점 기록에 도전합니다` 배너와 "도전 그만두기"를 표시한다. 일반 실행 시 배너 없음.

**Files:**
- Modify: `apps/action-dog/src/presentation/screens/ActionDogStartScreen.tsx`

- [ ] **Step 1: props 확장**

`interface ActionDogStartScreenProps`에 추가:

```typescript
  challengeScore?: number | null;
  onExitChallenge?: () => void;
```

함수 시그니처 구조분해에도 추가:

```typescript
export function ActionDogStartScreen({
  onStart,
  startLoading,
  user,
  authLoading,
  authErrorMessage,
  onLogin,
  onLogout,
  challengeScore,
  onExitChallenge,
}: ActionDogStartScreenProps) {
```

- [ ] **Step 2: 배너 렌더**

시작 버튼 위쪽(화면 상단 컨텐츠 영역)에 조건부 배너를 추가한다. 예를 들어 시작 버튼을 감싸는 View 바로 앞에:

```tsx
        {challengeScore != null ? (
          <View style={styles.challengeBanner}>
            <Text style={styles.challengeBannerText}>
              {challengeScore.toLocaleString('ko-KR')}점 기록에 도전합니다
            </Text>
            {onExitChallenge ? (
              <Pressable onPress={onExitChallenge} style={styles.challengeBannerExit}>
                <Text style={styles.challengeBannerExitText}>도전 그만두기</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
```

- [ ] **Step 3: 스타일 추가**

`StyleSheet.create({ ... })`에 추가:

```typescript
  challengeBanner: {
    width: '100%',
    backgroundColor: '#1e2642',
    borderColor: '#f4c64d',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
    alignItems: 'center',
    gap: 6,
  },
  challengeBannerText: {
    color: '#ffd84d',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  challengeBannerExit: {
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  challengeBannerExitText: {
    color: '#8ea0d0',
    fontSize: 12,
    fontWeight: '700',
  },
```

- [ ] **Step 4: 타입 체크**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx tsc --noEmit 2>&1 | grep -E "ActionDogStartScreen" || echo "StartScreen 오류 없음"
```

Expected: StartScreen 관련 오류 없음.

- [ ] **Step 5: Commit**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/src/presentation/screens/ActionDogStartScreen.tsx && git commit -m "feat(action-dog): add challenge banner to start screen"
```

---

## Task 8: GameScreen 스코어 카드/공유 버튼/도전 결과 UI

게임오버 카드에 `결과 공유` 버튼과 도전 결과(`도전 성공`/`조금만 더!`)를 추가하고, 오프스크린 카드 캔버스를 마운트한다.

**Files:**
- Modify: `apps/action-dog/src/presentation/screens/ActionDogGameScreen.tsx`

- [ ] **Step 1: import 추가**

파일 상단 import에 추가:

```typescript
import { ScoreCardCanvas } from '../components/ScoreCardCanvas';
import { shareScoreCard } from '../../infrastructure/share/scoreCardShare';
import { resolveChallengeResult } from '../../application/challengeLink';
```

- [ ] **Step 2: props 확장**

`interface ActionDogGameScreenProps`에 추가:

```typescript
  challengeScore?: number | null;
```

함수 시그니처 구조분해에 `challengeScore` 추가:

```typescript
export function ActionDogGameScreen({
  onGoHome,
  onRestartRun,
  restartLoading = false,
  onSubmitScore,
  onGameCompleted,
  challengeScore,
}: ActionDogGameScreenProps) {
```

- [ ] **Step 3: 카드 ref + 공유 핸들러 + 도전 결과 계산**

컴포넌트 본문(다른 `React.useRef`들 근처)에 추가:

```typescript
  const scoreCardRef = React.useRef<View | null>(null);
  const [sharing, setSharing] = React.useState(false);

  const handleShareResult = React.useCallback(async () => {
    if (sharing) {
      return;
    }
    setSharing(true);
    try {
      const result = await shareScoreCard(scoreCardRef, state.score);
      if (!result.shared && __DEV__) {
        console.warn('[ActionDog] score card share not completed', result.reason);
      }
    } finally {
      setSharing(false);
    }
  }, [sharing, state.score]);

  const challengeResult =
    challengeScore != null ? resolveChallengeResult(state.score, challengeScore) : null;
```

- [ ] **Step 4: 게임오버 카드에 도전 결과 + 공유 버튼 추가**

`ActionDogGameScreen.tsx`의 게임오버 블록(현재 `최종 점수` Text 아래, 버튼 Row 부근)을 아래로 교체한다. 기존:

```tsx
              <Text style={styles.gameOverScore}>최종 점수 {state.score}</Text>
              <Text style={styles.gameOverSub}>{gameOverMessage}</Text>
              <View style={styles.gameOverButtonRow}>
                <Pressable style={[styles.gameOverActionButton, styles.gameOverSecondaryButton]} onPress={onGoHome}>
                  <Text style={styles.secondaryButtonText}>메인화면</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.gameOverActionButton,
                    styles.gameOverRestartButton,
                    restartLoading ? styles.disabledActionButton : null,
                  ]}
                  disabled={restartLoading}
                  onPress={onRestartRun ?? restart}
                >
                  <Text style={styles.primaryButtonText}>{restartLoading ? '준비 중...' : '다시 시작'}</Text>
                </Pressable>
              </View>
```

교체 후:

```tsx
              <Text style={styles.gameOverScore}>최종 점수 {state.score}</Text>
              {challengeResult != null && challengeScore != null ? (
                <Text
                  style={[
                    styles.challengeResultText,
                    challengeResult === 'success' ? styles.challengeSuccess : styles.challengeRetry,
                  ]}
                >
                  {challengeResult === 'success'
                    ? `도전 성공! (${challengeScore.toLocaleString('ko-KR')}점 돌파)`
                    : `조금만 더! (-${(challengeScore - state.score).toLocaleString('ko-KR')}점)`}
                </Text>
              ) : (
                <Text style={styles.gameOverSub}>{gameOverMessage}</Text>
              )}
              <View style={styles.gameOverButtonRow}>
                <Pressable style={[styles.gameOverActionButton, styles.gameOverSecondaryButton]} onPress={onGoHome}>
                  <Text style={styles.secondaryButtonText}>메인화면</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.gameOverActionButton,
                    styles.gameOverRestartButton,
                    restartLoading ? styles.disabledActionButton : null,
                  ]}
                  disabled={restartLoading}
                  onPress={onRestartRun ?? restart}
                >
                  <Text style={styles.primaryButtonText}>
                    {restartLoading ? '준비 중...' : challengeResult != null ? '다시 도전' : '다시 시작'}
                  </Text>
                </Pressable>
              </View>
              <Pressable
                style={[styles.gameOverShareButton, sharing ? styles.disabledActionButton : null]}
                disabled={sharing}
                onPress={handleShareResult}
              >
                <Text style={styles.primaryButtonText}>{sharing ? '준비 중...' : '결과 공유'}</Text>
              </Pressable>
```

- [ ] **Step 5: 오프스크린 카드 캔버스 마운트**

게임오버일 때만 오프스크린 카드를 마운트한다. 게임오버 블록의 바깥 최상위 컨테이너(`</SafeAreaView>` 직전, 최상위 `View` 내부)에 추가:

```tsx
        {state.phase === 'game_over' ? (
          <View style={styles.offscreenCardHost} pointerEvents="none">
            <ScoreCardCanvas ref={scoreCardRef} score={state.score} bestCombo={state.bestCombo} />
          </View>
        ) : null}
```

- [ ] **Step 6: 스타일 추가**

`StyleSheet.create`에 추가:

```typescript
  gameOverShareButton: {
    marginTop: 10,
    minWidth: 160,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f4c64d',
  },
  challengeResultText: {
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
    marginVertical: 4,
  },
  challengeSuccess: {
    color: '#66e0a3',
  },
  challengeRetry: {
    color: '#ffb3b3',
  },
  offscreenCardHost: {
    position: 'absolute',
    left: -9999,
    top: 0,
    width: 1080,
    height: 1080,
    opacity: 0,
  },
```

> `left: -9999`로 화면 밖에 두되 실제 레이아웃/렌더는 되게 한다. `opacity: 0` + `pointerEvents="none"`으로 사용자에게 보이지 않고 터치도 막는다. `collapsable={false}`(카드 컴포넌트)로 네이티브 뷰가 생성되어 `captureRef`가 동작한다.

- [ ] **Step 7: 통합 타입 체크**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx tsc --noEmit
```

Expected: 전체 에러 없음 (App/StartScreen/GameScreen prop 정합).

- [ ] **Step 8: 전체 단위 테스트**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx vitest run
```

Expected: 기존 + 신규 테스트 전부 PASS.

- [ ] **Step 9: Commit**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/src/presentation/screens/ActionDogGameScreen.tsx && git commit -m "feat(action-dog): add share button and challenge result to game over"
```

---

## Task 9: API 36 / Edge-to-edge / Predictive Back / 16KB — prebuild & 검증

**Files:**
- Modify(가능성): `apps/action-dog/app.config.ts`, `apps/action-dog/android/*` (prebuild 산출물)

- [ ] **Step 1: 빌드 환경 준비**

```bash
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
```

JDK 17 필요 시(현재 Java 24) 확인:

```bash
/usr/libexec/java_home -V 2>&1 | grep -E "17" || echo "JDK17 없음 → 설치 필요할 수 있음"
```

JDK 17이 있으면 해당 경로로 `JAVA_HOME` 지정:

```bash
export JAVA_HOME="$(/usr/libexec/java_home -v 17)"
```

- [ ] **Step 2: prebuild (신규 네이티브 의존성 반영)**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx expo prebuild -p android --clean
```

Expected: `android/` 재생성. `AndroidManifest.xml`에 `actiondog` 스킴 intent-filter 유지, `com.google.android.gms.ads` 메타데이터 유지. gradle.properties에 `android.compileSdkVersion=36`, `android.targetSdkVersion=36` 존재 확인:

```bash
grep -E "compileSdkVersion|targetSdkVersion|buildToolsVersion" /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog/android/gradle.properties
```

Expected: 세 값 모두 36 계열.

- [ ] **Step 3: Predictive Back 플래그 확인**

```bash
grep -i "enableOnBackInvokedCallback" /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog/android/app/src/main/AndroidManifest.xml || echo "플래그 없음"
```

없으면 `app.config.ts`에 매니페스트 병합을 추가하거나 prebuild 후 매니페스트에 `<application ... android:enableOnBackInvokedCallback="true">`를 반영한다. (RN 0.79는 기본 대응하나 명시 권장.) 반영 방법: `app.config.ts`의 `android`에 아래를 추가 후 prebuild 재실행 — 필요 시에만.

```typescript
    // app.config.ts android 블록 내
    // (expo-build-properties 미사용 시, 커스텀 config plugin으로 처리하거나 prebuild 산출물 직접 수정)
```

우선 prebuild 산출물에서 값이 없으면 매니페스트를 직접 수정하고 그 사실을 완료 보고에 기록한다.

- [ ] **Step 4: API 36 에뮬레이터 확보 및 부팅**

설치된 시스템 이미지 확인:

```bash
"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --list_installed 2>/dev/null | grep -i "android-36" || ls "$ANDROID_HOME/system-images" 2>/dev/null
```

API 36 AVD가 없으면(가능성 높음) 시스템 이미지 설치 + AVD 생성이 필요하다. 이는 다운로드가 크므로 사용자 확인이 필요할 수 있다 — 없으면 완료 보고에 "직접 확인 필요 항목"으로 기록하고, 사용 가능한 최고 API AVD(예: Pixel_8a)로 대체 실행해 회귀만 확인한다.

offline 상태인 기존 에뮬레이터 정리 후 부팅:

```bash
adb kill-server && adb start-server
adb devices
# 부팅된 AVD가 offline이면:
# emulator -avd Pixel_8a -no-snapshot-load &
```

- [ ] **Step 5: 디버그 빌드 & 설치 실행**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx expo run:android
```

Expected: 앱이 에뮬레이터에 설치·실행. 빌드 실패 시 오류(JDK/AGP/16KB 등)를 로그로 진단해 해결.

- [ ] **Step 6: 16KB 페이지 정렬 점검**

빌드된 APK/AAB의 `.so` 정렬 확인(네이티브 라이브러리: React Native, Hermes, google-mobile-ads):

```bash
APK=$(find /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog/android/app/build/outputs/apk -name "*.apk" | head -1)
unzip -l "$APK" | grep "\.so$"
# 각 .so의 16KB 정렬은 다음으로 확인(Android SDK의 check-elf-alignment 또는 objdump):
# $ANDROID_HOME/build-tools/36.0.0/... 또는 llvm-readelf -l <lib.so> | grep LOAD  (Align 0x4000 이면 16KB)
```

비호환 `.so`가 있으면 라이브러리 이름과 대응(업그레이드 버전 등)을 완료 보고에 기록한다. **임의 제거 금지.**

- [ ] **Step 7: Commit (prebuild 산출물/설정 변경이 있으면)**

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp && git add apps/action-dog/android apps/action-dog/app.config.ts && git commit -m "chore(action-dog): prebuild for API 36 with share/deeplink native deps"
```

---

## Task 10: 에뮬레이터 수동 검증 (스펙 6번 항목)

**Files:** 없음 (검증만)

- [ ] **Step 1: 스코어 카드 생성 & 공유 시트**

게임 → 게임오버 → `결과 공유` 탭. 공유 시트가 뜨고 이미지 썸네일이 보이는지 확인. logcat으로 오류 확인:

```bash
adb logcat -d | grep -iE "ActionDog|view-shot|Sharing|FileProvider" | tail -40
```

Expected: `capture_failed`/`share_error` 경고 없음. 공유 시트 노출.

- [ ] **Step 2: 타 앱에서 이미지 열림**

공유 시트에서 파일/메시지 앱 선택 → 1080×1080 PNG가 열리고 한글(점수·"내 기록을 넘을 수 있을까요?")이 안 깨지는지 확인.

- [ ] **Step 3: 도전 링크 파싱 (정상)**

```bash
adb shell am start -a android.intent.action.VIEW -d "actiondog://challenge?score=12345&v=1"
```

Expected: 시작 화면에 `12,345점 기록에 도전합니다` 배너 표시.

- [ ] **Step 4: 도전 링크 (비정상)**

```bash
adb shell am start -a android.intent.action.VIEW -d "actiondog://challenge?score=-5&v=1"
adb shell am start -a android.intent.action.VIEW -d "actiondog://challenge?score=999999999999&v=1"
adb shell am start -a android.intent.action.VIEW -d "actiondog://challenge?score=abc"
```

Expected: 세 경우 모두 배너 없이 일반 메인 화면.

- [ ] **Step 5: 도전 성공/실패 표시**

도전 배너 상태에서 게임 플레이 → 게임오버. 점수가 도전 점수 이상이면 `도전 성공!`, 미만이면 `조금만 더! (-N점)` + `다시 도전` 버튼 확인.

- [ ] **Step 6: 일반 실행 시 도전 UI 미표시**

```bash
adb shell am force-stop com.giholim.actiondog
adb shell monkey -p com.giholim.actiondog -c android.intent.category.LAUNCHER 1
```

Expected: 배너·도전 결과 없음. 단, 직전 도전이 AsyncStorage에 남아 있으면 복원됨 — "도전 그만두기"로 클리어 후 재실행하면 순수 일반 화면. (설계상 도전은 명시적으로 클리어할 때까지 유지.)

- [ ] **Step 7: Activity 재생성 후 도전 점수 유지**

도전 배너 상태에서 개발자 옵션 "활동 유지 안 함" 또는 프로세스 종료 후 재실행:

```bash
adb shell am kill com.giholim.actiondog
adb shell monkey -p com.giholim.actiondog -c android.intent.category.LAUNCHER 1
```

Expected: 배너가 그대로 복원(AsyncStorage 백업).

- [ ] **Step 8: 시스템 바 영역 UI & 뒤로가기**

- 게임/버튼이 상태바·내비바에 가리지 않는지 육안 확인(edge-to-edge insets).
- 뒤로가기: 게임 중 `adb shell input keyevent 4` → 기존 동작(소비) 유지, 크래시 없음.

- [ ] **Step 9: 기존 회귀**

정상 게임 플레이·점수 증가·랭킹 화면 진입이 기존과 동일한지 확인. 단위 테스트 재실행:

```bash
cd /Users/limgiho/Desktop/Source/MonoRepoApp/apps/action-dog && npx vitest run
```

Expected: 전부 PASS.

---

## Self-Review (작성자 체크 결과)

**1. Spec coverage**
- 프로젝트 분석 → Task 0(스펙 문서에 기록) ✓
- 스코어 카드 공유(캡처·캐시·FileProvider·image/png·URI·캐시 정리) → Task 3/4/5, Task 10 Step1-2 ✓
- 공유 문구 → Task 3 `buildShareText` ✓
- 도전 링크 파싱·검증(숫자만/음수/과대/잘못된 링크→메인/신뢰 안 함) → Task 2, Task 10 Step3-4 ✓
- 도전 상태 유지(회전/백그라운드/재생성) → Task 6(AsyncStorage), Task 10 Step7 ✓
- 도전 UI(도전합니다/성공/조금만 더/다시 도전/결과 공유) → Task 7/8, Task 10 Step5 ✓
- API 36(compile/target 36) → Task 9 Step2 ✓
- Edge-to-edge / 뒤로가기 / 큰 화면 / 16KB / 파일 공유 → Task 9 Step3/6, Task 10 Step8 ✓
- 테스트 12항목 → Task 10 ✓
- 제외 범위 → 계획 전반에서 미포함 ✓

**2. Placeholder scan:** 코드 스텝은 모두 실제 코드 포함. Task 9 Step3의 predictive-back은 "값 없으면 매니페스트 직접 수정 후 보고"로 조건부 실행을 명시(플레이스홀더 아님). 16KB 정렬 확인은 실제 명령 + 판정 기준(Align 0x4000) 제시.

**3. Type consistency:** `parseChallengeUrl`→`ChallengeLink{score}`, `resolveChallengeResult`→`'success'|'retry'`, `shareScoreCard(cardRef, score)`, `SCORE_CARD_SIZE`, `SHARE_CACHE_PREFIX`, `buildShareCacheFileName`, `selectStaleShareFiles(names, keep?)`, prop `challengeScore?: number|null` — 태스크 간 명칭 일치 확인.

**리스크:** JDK 17 부재/ANDROID_HOME/ API 36 시스템 이미지 미설치는 다운로드·설치가 필요할 수 있어 사용자 확인 대상(완료 보고에 명시).
