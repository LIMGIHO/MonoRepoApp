import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/screens/workout-log/WorkoutLogScreen.tsx', 'utf8');

describe('5/3/1 시작 흐름', () => {
  it('TM이 비어 있으면 확인창 대신 TM 설정 화면으로 바로 이동한다', () => {
    const tmGuard = source.slice(
      source.indexOf('if (requiresFiveThreeOneTrainingMax(selectedProgram))'),
      source.indexOf('const executeStart', source.indexOf('if (requiresFiveThreeOneTrainingMax(selectedProgram))')),
    );

    expect(tmGuard).toContain("navigation.navigate('ProgramEditor', { programId: selectedProgram.id })");
    expect(tmGuard).not.toContain("Alert.alert('TM 설정 필요'");
  });
});

describe('StrongLifts 5×5 시작 흐름', () => {
  it('시작 중량 설정 전에는 프로그램 편집 화면으로 이동한다', () => {
    expect(source).toContain('requiresStrongLiftsStartingWeights(selectedProgram)');
  });
});

describe('세션 완료 흐름', () => {
  it('강도 선택으로 완료할 때 세션 저장이 끝날 때까지 기다린다', () => {
    const completion = source.slice(
      source.indexOf('const performCompletion'),
      source.indexOf('const handleComplete', source.indexOf('const performCompletion')),
    );

    expect(completion).toContain('await completeSession(sessionId, timestamp)');
  });

  it('이전 운동을 완료한 뒤 다음 분할로 이동할 때도 저장을 기다린다', () => {
    const pendingCompletion = source.slice(
      source.indexOf("label: '이전 운동 완료 처리하고 다음 분할로 이동'"),
      source.indexOf("label: '이전 운동 이어서 하기'", source.indexOf("label: '이전 운동 완료 처리하고 다음 분할로 이동'")),
    );

    expect(pendingCompletion).toContain('await completeSession(pendingPastSession.id)');
  });

  it('세션 완료 전 휴식 알람과 PiP 타이머를 즉시 중지한다', () => {
    const clearNotifications = source.slice(
      source.indexOf('const clearRestNotifications'),
      source.indexOf('const resolveDefaultWeightIncrement', source.indexOf('const clearRestNotifications')),
    );

    expect(clearNotifications).toContain('PipAndroid.setSessionActive(false)');
    expect(clearNotifications).toContain("PipAndroid.updatePipState('', null, false, null)");
  });

  it('5/3/1 메인 세트 최소 반복 실패 시 재시도·TM 하향·진행 선택지를 보여준다', () => {
    expect(source).toContain('getFiveThreeOneMainLiftFailure');
    expect(source).toContain('같은 주차·같은 리프트 재시도');
    expect(source).toContain('TM 낮추고 재시도');
    expect(source).toContain('이번만 다음 주차로 진행');
    expect(source).toContain('minimumRepFailure: true');
  });
});
