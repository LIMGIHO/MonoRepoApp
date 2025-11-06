import { storage } from '@shared/utils/storage';

// 원본 console.error 함수 저장 (무한 루프 방지)
const originalConsoleError = console.error;

export interface AnalyticsEvent {
  id: string;
  name: string;
  properties: Record<string, any>;
  timestamp: string;
  userId?: string;
  sessionId: string;
}

export interface ErrorLog {
  id: string;
  message: string;
  stack?: string;
  context: Record<string, any>;
  timestamp: string;
  userId?: string;
  sessionId: string;
  level: 'error' | 'warn' | 'info';
}

/**
 * 분석 및 로깅 서비스
 * 사용자 행동 추적과 에러 로깅을 담당합니다
 */
export class AnalyticsService {
  private static instance: AnalyticsService;
  private sessionId: string;
  private userId?: string;
  private eventQueue: AnalyticsEvent[] = [];
  private errorQueue: ErrorLog[] = [];
  private isEnabled: boolean = true;

  private constructor() {
    this.sessionId = this.generateSessionId();
    this.loadSettings();
  }

  static getInstance(): AnalyticsService {
    if (!AnalyticsService.instance) {
      AnalyticsService.instance = new AnalyticsService();
    }
    return AnalyticsService.instance;
  }

  /**
   * 세션 ID를 생성합니다
   */
  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 이벤트 ID를 생성합니다
   */
  private generateEventId(): string {
    return `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 설정을 로드합니다
   */
  private async loadSettings(): Promise<void> {
    try {
      const settings = await storage.get<{ analyticsEnabled: boolean }>('analyticsSettings');
      this.isEnabled = settings?.analyticsEnabled ?? true;
    } catch (error) {
      console.warn('Failed to load analytics settings:', error);
    }
  }

  /**
   * 사용자 ID를 설정합니다
   */
  setUserId(userId: string): void {
    this.userId = userId;
  }

  /**
   * 사용자 ID를 제거합니다
   */
  clearUserId(): void {
    this.userId = undefined;
  }

  /**
   * 분석 기능을 활성화/비활성화합니다
   */
  async setEnabled(enabled: boolean): Promise<void> {
    this.isEnabled = enabled;
    try {
      await storage.set('analyticsSettings', { analyticsEnabled: enabled });
    } catch (error) {
      console.warn('Failed to save analytics settings:', error);
    }
  }

  /**
   * 이벤트를 추적합니다
   */
  trackEvent(name: string, properties: Record<string, any> = {}): void {
    if (!this.isEnabled) {
      return;
    }

    const event: AnalyticsEvent = {
      id: this.generateEventId(),
      name,
      properties: {
        ...properties,
        platform: 'react-native',
        appVersion: '1.0.0', // 실제 앱에서는 package.json에서 가져오기
      },
      timestamp: new Date().toISOString(),
      userId: this.userId,
      sessionId: this.sessionId,
    };

    this.eventQueue.push(event);
    this.processEventQueue();

    console.log('📊 Analytics Event:', name, properties);
  }

  /**
   * 화면 조회를 추적합니다
   */
  trackScreenView(screenName: string, properties: Record<string, any> = {}): void {
    this.trackEvent('screen_view', {
      screen_name: screenName,
      ...properties,
    });
  }

  /**
   * 에러를 로깅합니다
   */
  logError(
    error: Error | string,
    context: Record<string, any> = {},
    level: 'error' | 'warn' | 'info' = 'error'
  ): void {
    const message = error instanceof Error ? error.message : error;
    const stack = error instanceof Error ? error.stack : undefined;

    const errorLog: ErrorLog = {
      id: this.generateEventId(),
      message,
      stack,
      context: {
        ...context,
        platform: 'react-native',
        appVersion: '1.0.0',
        timestamp_local: new Date().toLocaleString(),
      },
      timestamp: new Date().toISOString(),
      userId: this.userId,
      sessionId: this.sessionId,
      level,
    };

    this.errorQueue.push(errorLog);
    this.processErrorQueue();

    // 콘솔에도 출력 (원본 console 함수 사용하여 무한 루프 방지)
    const logFunction = level === 'error' ? originalConsoleError : 
                      level === 'warn' ? console.warn : console.log;
    logFunction('🚨 Error Log:', message, context);
  }

  /**
   * 이벤트 큐를 처리합니다
   */
  private async processEventQueue(): Promise<void> {
    if (this.eventQueue.length === 0) {
      return;
    }

    try {
      // 로컬 저장소에 저장
      const existingEvents = await storage.get<AnalyticsEvent[]>('analyticsEvents') || [];
      const allEvents = [...existingEvents, ...this.eventQueue];
      
      // 최대 1000개까지만 저장 (메모리 관리)
      const recentEvents = allEvents.slice(-1000);
      await storage.set('analyticsEvents', recentEvents);

      // TODO: 실제 분석 서비스로 전송
      // await this.sendEventsToServer(this.eventQueue);

      this.eventQueue = [];
    } catch (error) {
      console.warn('Failed to process event queue:', error);
    }
  }

  /**
   * 에러 큐를 처리합니다
   */
  private async processErrorQueue(): Promise<void> {
    if (this.errorQueue.length === 0) {
      return;
    }

    try {
      // 로컬 저장소에 저장
      const existingErrors = await storage.get<ErrorLog[]>('errorLogs') || [];
      const allErrors = [...existingErrors, ...this.errorQueue];
      
      // 최대 500개까지만 저장 (메모리 관리)
      const recentErrors = allErrors.slice(-500);
      await storage.set('errorLogs', recentErrors);

      // TODO: 실제 에러 리포팅 서비스로 전송
      // await this.sendErrorsToServer(this.errorQueue);

      this.errorQueue = [];
    } catch (error) {
      console.warn('Failed to process error queue:', error);
    }
  }

  /**
   * 저장된 이벤트를 가져옵니다
   */
  async getStoredEvents(limit: number = 100): Promise<AnalyticsEvent[]> {
    try {
      const events = await storage.get<AnalyticsEvent[]>('analyticsEvents') || [];
      return events.slice(-limit);
    } catch (error) {
      console.warn('Failed to get stored events:', error);
      return [];
    }
  }

  /**
   * 저장된 에러 로그를 가져옵니다
   */
  async getStoredErrors(limit: number = 50): Promise<ErrorLog[]> {
    try {
      const errors = await storage.get<ErrorLog[]>('errorLogs') || [];
      return errors.slice(-limit);
    } catch (error) {
      console.warn('Failed to get stored errors:', error);
      return [];
    }
  }

  /**
   * 분석 데이터를 정리합니다
   */
  async clearAnalyticsData(): Promise<void> {
    try {
      await storage.remove('analyticsEvents');
      await storage.remove('errorLogs');
      this.eventQueue = [];
      this.errorQueue = [];
    } catch (error) {
      console.warn('Failed to clear analytics data:', error);
    }
  }

  /**
   * 세션 통계를 가져옵니다
   */
  async getSessionStats(): Promise<{
    eventsCount: number;
    errorsCount: number;
    sessionDuration: number;
    lastActivity: string;
  }> {
    const events = await this.getStoredEvents();
    const errors = await this.getStoredErrors();
    
    const sessionEvents = events.filter(e => e.sessionId === this.sessionId);
    const sessionErrors = errors.filter(e => e.sessionId === this.sessionId);
    
    const sessionStart = sessionEvents.length > 0 ? 
      new Date(sessionEvents[0].timestamp).getTime() : Date.now();
    const sessionDuration = Date.now() - sessionStart;
    
    const lastActivity = sessionEvents.length > 0 ? 
      sessionEvents[sessionEvents.length - 1].timestamp : new Date().toISOString();

    return {
      eventsCount: sessionEvents.length,
      errorsCount: sessionErrors.length,
      sessionDuration,
      lastActivity,
    };
  }
}

// 싱글톤 인스턴스 export
export const analyticsService = AnalyticsService.getInstance();

// 전역 에러 핸들러 설정
console.error = (...args) => {
  // 원본 console.error 호출
  originalConsoleError(...args);
  
  // 무한 루프 방지: 이미 로깅 중인 에러는 다시 로깅하지 않음
  const errorMessage = args.map(arg => 
    typeof arg === 'string' ? arg : JSON.stringify(arg)
  ).join(' ');
  
  if (!errorMessage.includes('🚨 Error Log:')) {
    analyticsService.logError(errorMessage, {
      source: 'console.error',
      args: args.slice(1),
    });
  }
};
