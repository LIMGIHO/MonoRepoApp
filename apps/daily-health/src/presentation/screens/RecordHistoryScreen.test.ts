import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/screens/RecordHistoryScreen.tsx', 'utf8');

describe('캘린더 프리미엄 배너 상단 여백', () => {
  it('배너 내부에 상태바 인셋 여백을 넣지 않는다', () => {
    expect(source).not.toContain('useSafeAreaInsets');
    expect(source).not.toContain('insets.top');
    expect(source).not.toMatch(/premiumBanner[^\n]*paddingTop/);
    expect(source).toContain("from 'react-native-safe-area-context'");
    expect(source).toContain("<SafeAreaView edges={['left', 'right']} style={styles.container}>");
  });
});
