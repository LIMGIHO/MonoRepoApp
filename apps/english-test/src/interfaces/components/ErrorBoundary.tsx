import React, { Component, ErrorInfo, ReactNode } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '@shared/constants/Colors';
import { Button } from './Button';
import { analyticsService } from '@application/services/analyticsService';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: (error: Error, retry: () => void) => ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

/**
 * React 에러 경계 컴포넌트
 * 하위 컴포넌트에서 발생하는 JavaScript 에러를 포착하고 처리합니다
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    // 에러가 발생했을 때 상태를 업데이트
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // 에러 정보를 상태에 저장
    this.setState({
      error,
      errorInfo,
    });

    // 분석 서비스에 에러 로깅
    analyticsService.logError(error, {
      errorBoundary: true,
      componentStack: errorInfo.componentStack,
      errorBoundaryLocation: 'ErrorBoundary.componentDidCatch',
    });

    // 개발 모드에서는 콘솔에도 출력
    if (__DEV__) {
      console.error('ErrorBoundary caught an error:', error);
      console.error('Component stack:', errorInfo.componentStack);
    }
  }

  handleRetry = (): void => {
    // 에러 상태 초기화
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });

    // 재시도 이벤트 추적
    analyticsService.trackEvent('error_boundary_retry', {
      errorMessage: this.state.error?.message,
    });
  };

  handleReportError = (): void => {
    const { error, errorInfo } = this.state;
    
    if (error) {
      // 사용자가 직접 에러를 신고한 경우 추가 정보와 함께 로깅
      analyticsService.logError(error, {
        userReported: true,
        componentStack: errorInfo?.componentStack,
        timestamp: new Date().toISOString(),
      });

      analyticsService.trackEvent('error_reported_by_user', {
        errorMessage: error.message,
      });
    }
  };

  render(): ReactNode {
    const { hasError, error, errorInfo } = this.state;
    const { children, fallback } = this.props;

    if (hasError && error) {
      // 커스텀 폴백이 제공된 경우 사용
      if (fallback) {
        return fallback(error, this.handleRetry);
      }

      // 기본 에러 화면
      return (
        <SafeAreaView style={styles.container}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.errorContainer}>
              <Text style={styles.errorIcon}>⚠️</Text>
              <Text style={styles.errorTitle}>문제가 발생했습니다</Text>
              <Text style={styles.errorMessage}>
                앱에서 예상치 못한 오류가 발생했습니다.{'\n'}
                잠시 후 다시 시도해주세요.
              </Text>

              {__DEV__ && (
                <View style={styles.debugInfo}>
                  <Text style={styles.debugTitle}>개발자 정보:</Text>
                  <Text style={styles.debugText}>
                    {error.message}
                  </Text>
                  {error.stack && (
                    <Text style={styles.debugStack}>
                      {error.stack}
                    </Text>
                  )}
                  {errorInfo?.componentStack && (
                    <Text style={styles.debugComponent}>
                      Component Stack:{'\n'}
                      {errorInfo.componentStack}
                    </Text>
                  )}
                </View>
              )}

              <View style={styles.buttonContainer}>
                <Button
                  title="다시 시도"
                  onPress={this.handleRetry}
                  size="large"
                />
                
                <Button
                  title="문제 신고"
                  onPress={this.handleReportError}
                  variant="outline"
                  size="medium"
                />
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      );
    }

    return children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  errorContainer: {
    alignItems: 'center',
  },
  errorIcon: {
    fontSize: 64,
    marginBottom: 24,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.light.text,
    textAlign: 'center',
    marginBottom: 16,
  },
  errorMessage: {
    fontSize: 16,
    color: Colors.light.tabIconDefault,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  buttonContainer: {
    width: '100%',
    gap: 12,
  },
  debugInfo: {
    width: '100%',
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 16,
    marginBottom: 24,
  },
  debugTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#666',
    marginBottom: 8,
  },
  debugText: {
    fontSize: 12,
    color: '#e74c3c',
    fontFamily: 'monospace',
    marginBottom: 8,
  },
  debugStack: {
    fontSize: 10,
    color: '#666',
    fontFamily: 'monospace',
    marginBottom: 8,
  },
  debugComponent: {
    fontSize: 10,
    color: '#666',
    fontFamily: 'monospace',
  },
});
