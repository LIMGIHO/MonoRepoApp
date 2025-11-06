// hooks/useKstMidnightWatcher.ts
import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus, Alert } from 'react-native';
import { getKstDateString } from '@shared/utils/date';
import { getTodayWords } from '@application/services/Word/dailyRecommendationService';
import { getDailyRecommendation } from '@infrastructure/db/userDb';

type Options = {
  /** 현재 화면에서 사용 중인 날짜 문자열 (YYYY-MM-DD, KST 기준) */
  currentDateKst: string;
  /** 확인 시 호출: 오늘(KST)로 바꿀 때 실행할 콜백 */
  onConfirmChange: (todayKst: string) => void | Promise<void>;
  /** 이미 오늘로 바뀐 뒤 재팝업 방지 (기본 true) */
  suppressAfterConfirm?: boolean;
  /** 체크 주기(ms). 기본 30초 */
  intervalMs?: number;
};

export function useKstMidnightWatcher({
  currentDateKst,
  onConfirmChange,
  suppressAfterConfirm = true,
  intervalMs = 300_000,
}: Options) {
  const appState = useRef<AppStateStatus>(AppState.currentState);
  const promptedRef = useRef(false);

  // 현재 날짜와 KST 오늘이 다른지 확인
  const checkAndPrompt = async () => {
    const todayKst = getKstDateString();
    const cached = await getDailyRecommendation(todayKst);
    console.log('📅 [useKstMidnightWatcher] cached:', cached);
    if (!cached) {
      if (suppressAfterConfirm && promptedRef.current) return;
      promptedRef.current = true;

      Alert.alert(
        '날짜 변경',
        '한국시간으로 날짜가 바뀌었습니다. 오늘 날짜로 화면을 업데이트할까요?',
        [
          { text: '나중에', onPress: () => { /* 다시 체크 주기 후 재시도 */ } },
          {
            text: '업데이트',
            style: 'default',
            onPress: async () => {
              try {
                await onConfirmChange(todayKst);
              } finally {
                // 업데이트 후에는 다시 팝업 안 뜨게(옵션)
                if (suppressAfterConfirm) promptedRef.current = true;
              }
            },
          },
        ],
        { cancelable: true }
      );
    }
  };

  // 주기적으로 체크
  useEffect(() => {
    const id = setInterval(checkAndPrompt, intervalMs);
    return () => clearInterval(id);
  }, [currentDateKst, intervalMs]);

  // 포그라운드 복귀 시 즉시 한 번 체크
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const prev = appState.current;
      appState.current = next;
      if (prev.match(/inactive|background/) && next === 'active') {
        checkAndPrompt();
      }
    });
    return () => sub.remove();
  }, [currentDateKst]);

  // currentDateKst가 외부에서 갱신되면 팝업 가능 상태 초기화
  useEffect(() => {
    promptedRef.current = false;
  }, [currentDateKst]);
}
