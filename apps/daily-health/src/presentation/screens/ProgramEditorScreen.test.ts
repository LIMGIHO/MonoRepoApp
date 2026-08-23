import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/screens/ProgramEditorScreen.tsx', 'utf8');

describe('5/3/1 보조운동 설정', () => {
  it('TM 비관리 중량 운동의 0kg 상태를 시작 중량 설정 필요로 안내한다', () => {
    expect(source).toContain("'보조운동 시작 중량 설정 필요'");
  });

  it('TM 저장 시 보조운동 시작 중량도 함께 저장한다', () => {
    expect(source).toContain('applyFiveThreeOneAssistancePrescriptions');
  });

  it('TM을 저장한 직후 일반 저장해도 최신 프로토콜을 덮어쓰지 않는다', () => {
    const saveProgram = source.slice(
      source.indexOf('const handleSaveProgram'),
      source.indexOf('if (isNewProgram && !loadingPremium', source.indexOf('const handleSaveProgram'))
    );

    expect(saveProgram).toContain('updateProgram(existingProgram.id, (program) => ({');
    expect(saveProgram).toContain('...program,');
  });

  it('이미 진행 중인 5/3/1에서 TM을 수정해도 시작 시각과 보조운동 증량 정책을 보존한다', () => {
    const saveTrainingMax = source.slice(
      source.indexOf('const saveFiveThreeOneTrainingMax'),
      source.indexOf('const saveStrongLiftsStartingWeights', source.indexOf('const saveFiveThreeOneTrainingMax'))
    );

    expect(saveTrainingMax).toContain("program.protocol?.kind === 'five-three-one' ? program.protocol.configuredAt : Date.now()");
    expect(saveTrainingMax).toContain('assistanceProgressionByExerciseId:');
  });

  it('바벨 무게는 최소 원판 무게와 독립된 0.5kg 단위로 조정한다', () => {
    expect(source).toContain('step={BARBELL_WEIGHT_STEP_KG}');
    expect(source).toContain('roundToStep(value, BARBELL_WEIGHT_STEP_KG)');

    const plateWeightEditor = source.slice(
      source.indexOf('label="최소 원판 무게(kg)"'),
      source.indexOf('<View style={styles.presetDropdownRow}>', source.indexOf('label="최소 원판 무게(kg)"'))
    );
    expect(plateWeightEditor).not.toContain('barbellWeight: roundToStep');
  });
});

describe('StrongLifts 5×5 시작 중량 설정', () => {
  it('1RM 기반 시작 중량이 없으면 설정 모달을 자동으로 연다', () => {
    expect(source).toContain('requiresStrongLiftsStartingWeights(existingProgram)');
    expect(source).toContain('<StrongLiftsSetupModal');
  });

  it('저장한 시작 중량을 StrongLifts 프로토콜로 보존한다', () => {
    expect(source).toContain('applyStrongLiftsStartingWeightsToProgram(existingProgram, startingWeightsKg)');
  });

  it('설정이 저장된 뒤에도 1RM·시작 중량 설정을 다시 열 수 있다', () => {
    expect(source).toContain('5×5 1RM·시작 중량 설정');
    expect(source).toContain('onPress={() => setStrongLiftsSetupVisible(true)}');
  });

  it('기존 20kg 기본 카드만 남은 저장 데이터는 시작 중량으로 한 번 보정한다', () => {
    expect(source).toContain('hasOnlyLegacyStrongLiftsDefaultWeights');
    expect(source).toContain('applyStrongLiftsStartingWeightsToProgram(existingProgram, strongLiftsProtocol.startingWeightsKg)');
  });

  it('시작 중량 저장과 기존 데이터 보정 뒤 편집 화면의 운동 카드도 즉시 새 중량을 표시한다', () => {
    expect(source).toContain('setDays(updatedProgram.days)');
  });
});

describe('AI 코치 임시 비노출', () => {
  it('프로그램 편집 화면에서 AI 코치 진입 버튼과 패널을 렌더링하지 않는다', () => {
    expect(source).not.toContain('<ProgramCoachPanel');
    expect(source).not.toContain('AI 코치');
  });
});
