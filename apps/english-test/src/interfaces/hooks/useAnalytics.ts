import { useEffect, useRef } from 'react';
import { analyticsService } from '@application/services/analyticsService';
import { useAuthStore } from '@application/store';

/**
 * 분석 서비스를 사용하기 위한 커스텀 훅
 */
export const useAnalytics = () => {
  const { user, isAuthenticated } = useAuthStore();
  const hasInitialized = useRef(false);

  // 사용자 ID 설정
  useEffect(() => {
    if (isAuthenticated && user?.id) {
      analyticsService.setUserId(user.id);
    } else {
      analyticsService.clearUserId();
    }
  }, [isAuthenticated, user?.id]);

  // 세션 시작 추적
  useEffect(() => {
    if (!hasInitialized.current) {
      hasInitialized.current = true;
      analyticsService.trackEvent('session_start', {
        user_authenticated: isAuthenticated,
        user_provider: user?.provider,
      });
    }
  }, [isAuthenticated, user?.provider]);

  return {
    /**
     * 이벤트를 추적합니다
     */
    trackEvent: (name: string, properties?: Record<string, any>) => {
      analyticsService.trackEvent(name, properties);
    },

    /**
     * 화면 조회를 추적합니다
     */
    trackScreenView: (screenName: string, properties?: Record<string, any>) => {
      analyticsService.trackScreenView(screenName, properties);
    },

    /**
     * 에러를 로깅합니다
     */
    logError: (
      error: Error | string,
      context?: Record<string, any>,
      level?: 'error' | 'warn' | 'info'
    ) => {
      analyticsService.logError(error, context, level);
    },

    /**
     * 분석 서비스 활성화/비활성화
     */
    setAnalyticsEnabled: (enabled: boolean) => {
      analyticsService.setEnabled(enabled);
    },

    /**
     * 세션 통계 조회
     */
    getSessionStats: () => {
      return analyticsService.getSessionStats();
    },

    /**
     * 저장된 분석 데이터 조회
     */
    getStoredEvents: (limit?: number) => {
      return analyticsService.getStoredEvents(limit);
    },

    /**
     * 저장된 에러 로그 조회
     */
    getStoredErrors: (limit?: number) => {
      return analyticsService.getStoredErrors(limit);
    },

    /**
     * 분석 데이터 삭제
     */
    clearAnalyticsData: () => {
      analyticsService.clearAnalyticsData();
    },
  };
};

/**
 * 화면별 분석 추적을 위한 커스텀 훅
 */
export const useScreenAnalytics = (screenName: string, properties?: Record<string, any>) => {
  const { trackScreenView } = useAnalytics();

  useEffect(() => {
    trackScreenView(screenName, properties);
  }, [screenName, trackScreenView]);
};

/**
 * 사용자 행동 추적을 위한 커스텀 훅
 */
export const useUserAction = () => {
  const { trackEvent } = useAnalytics();

  return {
    /**
     * 버튼 클릭 추적
     */
    trackButtonClick: (buttonName: string, context?: Record<string, any>) => {
      trackEvent('button_click', {
        button_name: buttonName,
        ...context,
      });
    },

    /**
     * 기능 사용 추적
     */
    trackFeatureUse: (featureName: string, context?: Record<string, any>) => {
      trackEvent('feature_use', {
        feature_name: featureName,
        ...context,
      });
    },

    /**
     * 검색 추적
     */
    trackSearch: (query: string, results?: number) => {
      trackEvent('search', {
        query,
        results_count: results,
      });
    },

    /**
     * 콘텐츠 상호작용 추적
     */
    trackContentInteraction: (
      contentType: string,
      action: string,
      contentId?: string
    ) => {
      trackEvent('content_interaction', {
        content_type: contentType,
        action,
        content_id: contentId,
      });
    },

    /**
     * 퀴즈 관련 추적
     */
    trackQuizEvent: (
      action: 'start' | 'complete' | 'abandon',
      context?: Record<string, any>
    ) => {
      trackEvent('quiz_' + action, context);
    },

    /**
     * 체크인 추적
     */
    trackCheckin: (success: boolean, streak?: number) => {
      trackEvent('checkin', {
        success,
        streak,
      });
    },

    /**
     * 보상 관련 추적
     */
    trackReward: (
      action: 'claim' | 'use' | 'expire',
      context?: Record<string, any>
    ) => {
      trackEvent('reward_' + action, context);
    },
  };
};
