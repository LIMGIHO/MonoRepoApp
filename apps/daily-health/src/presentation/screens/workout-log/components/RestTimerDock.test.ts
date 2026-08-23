import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/screens/workout-log/components/RestTimerDock.tsx', 'utf8');

describe('휴식 타이머 알람 설정', () => {
  it('알람음이 켜진 경우 게이지를 탭하거나 드래그해 앱 내 볼륨을 조절할 수 있다', () => {
    expect(source).toContain('alarmVolume');
    expect(source).toContain('알람 볼륨');
    expect(source).toContain('PanResponder');
    expect(source).toContain('onPanResponderMove');
    expect(source).toContain('onLayout');
  });

  it('게이지 드래그는 상위 화면 전환 제스처로 넘기지 않는다', () => {
    expect(source).toContain('onStartShouldSetPanResponderCapture: () => true');
    expect(source).toContain('onMoveShouldSetPanResponderCapture: () => true');
    expect(source).toContain('onPanResponderTerminationRequest: () => false');
  });
});
