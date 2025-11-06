// 모든 스토어를 중앙에서 관리하고 export
export { useAuthStore } from './authStore';
export { useWordStore } from './wordStore';
export { useCheckinStore } from './checkinStore';
export { useDailyProgressStore } from './dailyProgressStore';
export { useRewardStore } from './rewardStore';
export { useAppStore } from './appStore';
export { useQuizStore } from './quizStore';

// 타입들도 re-export
export * from './types';

// 스토어 초기화 함수 (앱 시작시 호출)
export const initializeStores = async () => {
  // 필요한 경우 스토어들의 초기화 작업을 여기서 수행
  // 예: 캐시 정리, 만료된 토큰 제거 등
  console.log('Stores initialized');
};

// 모든 스토어 리셋 함수 (로그아웃시 사용)
export const resetAllStores = async () => {
  // 각 스토어의 리셋 메서드를 호출하거나
  // AsyncStorage를 직접 정리할 수 있습니다
  console.log('All stores reset');
};
