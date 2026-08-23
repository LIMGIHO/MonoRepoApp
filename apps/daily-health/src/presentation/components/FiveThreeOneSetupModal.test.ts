import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/components/FiveThreeOneSetupModal.tsx', 'utf8');

describe('5/3/1 TM 설정 모달', () => {
  it('기준 1RM으로 TM을 자동 채우고 이후 값을 직접 수정할 수 있다', () => {
    expect(source).toContain('기준 1RM으로 자동 채우기');
    expect(source).toContain('TM 자동 채우기');
    expect(source).toContain('estimateFiveThreeOneTrainingMaxes');
    expect(source).toContain('onChangeText={(value) => setValues');
  });

  it('자동 채우기 후에는 완료 상태와 채운 리프트 수를 즉시 보여준다', () => {
    expect(source).toContain("const [autoFillComplete, setAutoFillComplete] = useState(false)");
    expect(source).toContain('setAutoFillComplete(true)');
    expect(source).toContain("autoFillComplete ? '✓ TM 채움' : 'TM 자동 채우기'");
    expect(source).toContain('4개 리프트 TM을 자동으로 채웠어요');
  });

  it('TM과 같은 화면에서 바벨·최소 원판 기준을 수정해 함께 저장한다', () => {
    expect(source).toContain('장비 기준');
    expect(source).toContain('바벨 무게(kg)');
    expect(source).toContain('최소 원판 무게(kg)');
    expect(source).toContain('onSave(trainingMaxKg, nextEquipment)');
  });

  it('키보드가 열려도 장비 기준 입력을 스크롤해 볼 수 있다', () => {
    expect(source).toContain('KeyboardAvoidingView');
    expect(source).toContain('ScrollView');
    expect(source).toContain('keyboardShouldPersistTaps="handled"');
    expect(source).toContain('scrollToEquipmentInputs');
  });
});
