# Services Layer

서비스 레이어는 비즈니스 로직을 담당하며, 각 서비스는 **단일 책임 원칙(Single Responsibility Principle)**을 따릅니다.

## 📁 파일 구조

### 인증 & 사용자
- **authService.ts**: 사용자 인증 (Google SSO)
- **initService.ts**: 앱 초기화 로직

### 학습 & 데이터
- **dailyRecommendationService.ts**: 일일 단어 추천 생성
- **learningService.ts**: 학습 완료, 퀴즈, 점수 관리
- **syncService.ts**: 클라우드 동기화 (향후 구현)

### 보상 & 광고
- **adService.ts**: 광고 표시 및 가용성 관리
- **rewardService.ts**: 보상 지급 및 잠금 해제 로직

### 분석
- **analyticsService.ts**: 사용자 행동 추적 (향후 구현)

---

## 🎯 단일 책임 원칙 (SRP)

각 서비스는 하나의 책임만 가집니다:

### ✅ 좋은 예
```typescript
// adService: 광고만 담당
export async function showRewardedAd(): Promise<AdReward> { ... }

// rewardService: 보상 지급만 담당
export async function unlockPastDateWithAd(dateStr: string): Promise<boolean> {
  const reward = await showRewardedAd();  // 광고는 adService에 위임
  const words = await generateWordsForDate(...);  // 단어 생성은 dailyRecommendationService에 위임
  await saveDailyRecommendation(...);  // DB 저장은 userDb에 위임
}
```

### ❌ 나쁜 예
```typescript
// rewardService에 광고 로직까지 포함 (SRP 위반)
export async function unlockPastDateWithAd(dateStr: string) {
  // 광고 SDK 직접 호출
  const ad = RewardedAd.createForAdRequest('...');
  await ad.load();
  await ad.show();
  
  // 단어 생성 로직도 직접 구현
  const words = await db.getAllAsync('SELECT ...');
  
  // ... (너무 많은 책임)
}
```

---

## 🔄 서비스 간 의존성

```
HomeScreen
    ↓
rewardService.unlockPastDateWithAd()
    ↓ (위임)
    ├─→ adService.showRewardedAd()
    ├─→ dailyRecommendationService.generateWordsForDate()
    └─→ userDb.saveDailyRecommendation()
```

---

## 🚀 향후 확장

### 광고 SDK 통합
**adService.ts**에서 실제 광고 SDK만 교체:
```typescript
import { RewardedAd } from 'react-native-google-mobile-ads';

export async function showRewardedAd(): Promise<AdReward> {
  const ad = RewardedAd.createForAdRequest('ca-app-pub-xxx');
  await ad.load();
  await ad.show();
  return { type: 'unlock_date', amount: 1 };
}
```

### 클라우드 동기화
**syncService.ts**에서 서버 API 호출:
```typescript
export async function syncToCloud(): Promise<void> {
  const profile = await getUserProfile();
  await apiClient.post('/sync', profile);
}
```

---

## 📋 테스트

각 서비스는 독립적으로 테스트 가능:
```typescript
// adService.test.ts
describe('adService', () => {
  it('should return ad reward', async () => {
    const reward = await showRewardedAd();
    expect(reward.type).toBe('unlock_date');
  });
});

// rewardService.test.ts (adService 모킹)
jest.mock('./adService');
describe('rewardService', () => {
  it('should unlock date after ad', async () => {
    mockShowRewardedAd.mockResolvedValue({ type: 'unlock_date', amount: 1 });
    const result = await unlockPastDateWithAd('2025-10-05');
    expect(result).toBe(true);
  });
});
```

