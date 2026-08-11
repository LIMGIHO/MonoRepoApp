import type { WorkoutProgram } from './entities/program';
import { STRENGTH_CYCLE_PROGRAM_NAME } from './programTemplates/strengthCycle';

/**
 * 앱이 스스로 만들어 주는 기본 프로그램 이름의 단일 출처.
 *
 * 이 목록이 모듈마다 복제되어 있던 탓에 1.4.3에서 한쪽만 갱신되었고,
 * `StrongLifts 5x5` 중복이 화면에 그대로 드러났다. 새 이름을 추가할 때는
 * 반드시 여기에만 추가한다.
 */
export const DEFAULT_PROGRAM_NAMES: readonly string[] = [
  'StrongLifts 5x5',
  '5x5 베이식 프로그램',
  STRENGTH_CYCLE_PROGRAM_NAME,
];

export const isDefaultProgramName = (name: string | undefined | null): boolean =>
  typeof name === 'string' && DEFAULT_PROGRAM_NAMES.includes(name);

/**
 * 앱이 스스로 만들어 넣은 기본 프로그램인지 판정한다.
 *
 * 이름만으로 판정하면 사용자가 같은 이름으로 만든 프로그램까지 정리 대상이 되어
 * 사용자 데이터가 사라진다. 그래서 `isDefault === false`로 명시된 것은 이름이
 * 같아도 사용자 것으로 본다. 표시가 아예 없는 옛 데이터는 시딩으로 생긴 것이므로
 * 이름 기준으로 판정한다.
 */
export const isAppGeneratedDefault = (program: WorkoutProgram): boolean =>
  program.isDefault !== false && isDefaultProgramName(program.name);

export type DefaultProgramCleanupPlan = {
  /** 화면과 저장소에 남길 프로그램. 중복은 첫 번째 사본의 자리에 합친다. */
  keep: WorkoutProgram[];
  /** 저장소에서 지울 중복 기본 프로그램의 id. */
  deleteIds: string[];
};

/**
 * 같은 이름의 기본 프로그램이 여러 개면 가장 최근에 수정된 하나만 남긴다.
 * 사용자가 만든 프로그램은 이름이 겹쳐도 절대 지우지 않는다.
 */
export const planDefaultProgramCleanup = (programs: WorkoutProgram[]): DefaultProgramCleanupPlan => {
  const survivorByName = new Map<string, WorkoutProgram>();

  programs.forEach((program) => {
    if (!isAppGeneratedDefault(program)) return;
    const existing = survivorByName.get(program.name);
    if (!existing || (program.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
      survivorByName.set(program.name, program);
    }
  });

  const keep: WorkoutProgram[] = [];
  const deleteIds: string[] = [];
  const placed = new Set<string>();

  programs.forEach((program) => {
    if (!isAppGeneratedDefault(program)) {
      keep.push(program);
      return;
    }
    const survivor = survivorByName.get(program.name);
    if (survivor && !placed.has(program.name)) {
      placed.add(program.name);
      keep.push(survivor);
    }
    if (survivor?.id !== program.id) {
      deleteIds.push(program.id);
    }
  });

  return { keep, deleteIds };
};
