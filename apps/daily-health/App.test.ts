import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const appSource = readFileSync('App.tsx', 'utf8');
const loginSource = readFileSync('src/presentation/screens/LoginScreen.tsx', 'utf8');
const programListSource = readFileSync('src/presentation/screens/program-list/ProgramListScreen.tsx', 'utf8');
const navigationTypesSource = readFileSync('src/presentation/navigation/types.ts', 'utf8');
const appConfig = JSON.parse(readFileSync('app.json', 'utf8')) as {
  expo: {
    version: string;
    ios: { buildNumber: string };
    android: { versionCode: number };
    extra: { buildAuthor?: string; buildDate?: string };
  };
};
const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
  dependencies: Record<string, string>;
};

describe('헬스독 빌드 뱃지', () => {
  it('모든 화면 위에 공용 BuildSeal을 현재 앱 버전과 빌드 정보로 표시한다', () => {
    expect(appSource).toContain("import { BuildSeal } from '@packages/ui/native';");
    expect(appSource).toContain('<BuildSeal');
    expect(appSource).toContain('version={currentVersion}');
    expect(appSource).toContain('author={buildAuthor}');
    expect(appSource).toContain('buildDate={buildDate}');
    expect(loginSource).not.toContain('versionBadge');
  });

  it('배포 버전과 네이티브 빌드 번호를 1.5.3으로 올린다', () => {
    expect(appConfig.expo.version).toBe('1.5.3');
    expect(appConfig.expo.ios.buildNumber).toBe('3');
    expect(appConfig.expo.android.versionCode).toBe(20);
    expect(appConfig.expo.extra).toMatchObject({ buildAuthor: 'Giho', buildDate: '2026-08-24' });
    expect(packageJson.dependencies['@packages/ui']).toBe('workspace:*');
  });
});

describe('모래시계 진입 기반', () => {
  it('공개 모래시계 라우트와 필요한 Expo 모듈을 등록한다', () => {
    expect(navigationTypesSource).toContain('StartMode');
    expect(navigationTypesSource).toContain('Hourglass');
    expect(packageJson.dependencies['expo-notifications']).toBeDefined();
    expect(packageJson.dependencies['expo-sensors']).toBeDefined();
    expect(packageJson.dependencies['expo-secure-store']).toBeDefined();
  });

  it('Google 토큰은 일반 환경설정 대신 SecureStore로 다룬다', () => {
    expect(loginSource).toContain("from 'expo-secure-store'");
    expect(loginSource).toContain('SecureStore.getItemAsync');
    expect(loginSource).toContain('SecureStore.setItemAsync');
  });

  it('게스트·로그인 상태 모두에서 즉시 모래시계와 운동 홈으로 전환할 수 있다', () => {
    expect(loginSource).toContain("navigation.replace('Hourglass')");
    expect(loginSource).toContain("navigation.replace('MainTabs')");
    expect(loginSource).toContain("enterGuest('게스트')");
    expect(programListSource).toContain("navigation.navigate('Hourglass')");
    expect(appSource).toContain('name="Hourglass"');
    expect(appSource).toContain('name="MainTabs"');
    expect(appSource).not.toContain("mode === 'timer' ? (");
  });
});

describe('로그아웃 내비게이션', () => {
  it('인증 상태가 바뀌면 인증 화면 그룹을 교체한다', () => {
    expect(appSource).toMatch(
      /<Stack\.Group navigationKey=\{user \? 'authenticated' : 'anonymous'\}>[\s\S]*\{user \? \([\s\S]*name="MainTabs"/,
    );
  });
});
