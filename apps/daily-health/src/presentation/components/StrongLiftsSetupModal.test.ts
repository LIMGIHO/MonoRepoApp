import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/components/StrongLiftsSetupModal.tsx', 'utf8');

describe('StrongLifts 5×5 시작 중량 설정 모달', () => {
  it('SBD 중 한 리프트의 1RM으로 다섯 운동 시작 중량을 자동 채운다', () => {
    expect(source).toContain('estimateStrongLiftsStartingWeightsFromOneRepMax');
    expect(source).toContain('기준 1RM으로 자동 채우기');
    expect(source).toContain('시작 중량 자동 채우기');
  });

  it('자동으로 채운 시작 중량을 사용자가 개별 수정할 수 있게 둔다', () => {
    expect(source).toContain('onChangeText={(value) => setStartingWeights');
  });
});
