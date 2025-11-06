import React from 'react';
import { useAuthStore } from '@application/store';
import { LoginScreen } from '@interfaces/screens/LoginScreen';
import { LoadingSpinner } from './LoadingSpinner';

interface AuthGuardProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/**
 * 인증이 필요한 컴포넌트를 감싸는 가드 컴포넌트
 * 로그인하지 않은 사용자에게는 로그인 화면을 표시합니다
 */
export const AuthGuard: React.FC<AuthGuardProps> = ({
  children,
  fallback,
}) => {
  const { isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return <LoadingSpinner text="로딩 중..." overlay />;
  }

  if (!isAuthenticated) {
    return fallback ? <>{fallback}</> : <LoginScreen />;
  }

  return <>{children}</>;
};
