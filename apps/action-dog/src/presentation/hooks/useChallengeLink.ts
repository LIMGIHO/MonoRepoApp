import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

import { parseChallengeUrl, parseStoredChallenge, serializeChallengeState } from '../../application/challengeLink';
import { ACTION_DOG_CHALLENGE_SCORE_KEY } from '../../application/storageKeys';

export interface UseChallengeLinkResult {
  challengeScore: number | null;
  clearChallenge: () => void;
}

// 커스텀 스킴 도전 링크(actiondog://challenge?score=...&v=1)를 받아 도전 점수를 들고 있는다.
// 여기서 얻은 점수는 도전 화면 표시와 결과 비교에만 쓰고, 랭킹/최고점수로는 절대 신뢰하지 않는다.
export const useChallengeLink = (): UseChallengeLinkResult => {
  const [challengeScore, setChallengeScore] = useState<number | null>(null);
  // 복원된(구) 도전 점수가 방금 도착한 새 링크를 덮어쓰지 않도록 하는 가드.
  // applyChallengeLink는 유효한 링크를 파싱하는 즉시(await 이전에) 이 값을 true로 설정하므로,
  // 복원 프로미스가 나중에 풀리더라도 그 시점에 이 값을 확인하면 새 링크 도착 여부를 알 수 있다.
  const challengeLinkAppliedRef = useRef(false);

  const applyChallengeLink = useCallback((url: string | null | undefined) => {
    const parsed = parseChallengeUrl(url);
    if (!parsed) {
      return; // 잘못된 링크는 무시 → 일반 메인 화면 유지
    }

    challengeLinkAppliedRef.current = true;
    setChallengeScore(parsed.score);
    AsyncStorage.setItem(ACTION_DOG_CHALLENGE_SCORE_KEY, serializeChallengeState(parsed.score, Date.now())).catch(
      (error) => {
        if (__DEV__) {
          console.warn('[ChallengeLink] challenge score save failed', error);
        }
      },
    );
  }, []);

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(ACTION_DOG_CHALLENGE_SCORE_KEY)
      .then((stored) => {
        if (!mounted || challengeLinkAppliedRef.current) {
          return;
        }

        // TTL이 지났거나 손상된 값이면 null → 도전 없이 일반 화면으로 시작한다.
        const restored = parseStoredChallenge(stored, Date.now());
        if (!restored) {
          if (stored != null) {
            AsyncStorage.removeItem(ACTION_DOG_CHALLENGE_SCORE_KEY).catch(() => undefined);
          }
          return;
        }

        setChallengeScore(restored.score);
      })
      .catch((error) => {
        if (__DEV__) {
          console.warn('[ChallengeLink] challenge score restore failed', error);
        }
      });

    Linking.getInitialURL()
      .then((url) => {
        if (!mounted) {
          return;
        }
        applyChallengeLink(url);
      })
      .catch((error) => {
        if (__DEV__) {
          console.warn('[ChallengeLink] initial challenge link read failed', error);
        }
      });

    // mounted 체크가 없어도 되는 이유: cleanup의 subscription.remove()는 동기적으로
    // 콜백을 떼어내므로, 언마운트 이후에 이 리스너가 실행될 여지가 없다.
    const subscription = Linking.addEventListener('url', (event) => {
      applyChallengeLink(event.url);
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [applyChallengeLink]);

  const clearChallenge = useCallback(() => {
    challengeLinkAppliedRef.current = false;
    setChallengeScore(null);
    AsyncStorage.removeItem(ACTION_DOG_CHALLENGE_SCORE_KEY).catch((error) => {
      if (__DEV__) {
        console.warn('[ChallengeLink] challenge score clear failed', error);
      }
    });
  }, []);

  return { challengeScore, clearChallenge };
};
