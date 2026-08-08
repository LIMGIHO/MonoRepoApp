import { getCoachExerciseCatalog } from '../constants/coachExerciseCatalog';
import type { ProgramTemplateId } from './templateSelection';

export type CoachChoice = {
  id: string;
  label: string;
};

export type CoachChangeRequest =
  | { type: 'template'; templateId: ProgramTemplateId; summary: string }
  | { type: 'replace'; fromPresetId: string; toPresetId: string; summary: string }
  | { type: 'add'; dayTitle: string; presetId: string; sets: number; reps: number; restSeconds?: number; summary: string }
  // 휴식·증량은 사용자가 언급하지 않으면 모델이 정할 근거가 없다. 생략되면 기존 설정을 유지한다.
  | { type: 'partial'; presetId: string; sets: number; reps: number; restSeconds?: number; autoIncrementKg?: number; summary: string }
  | { type: 'question'; question: string; options?: CoachChoice[] };

const templates: ProgramTemplateId[] = ['stronglifts-5x5-v1', 'upper-lower-hypertrophy-v1', 'ppl-hypertrophy-v1', 'five-three-one-strength-v1'];

const unwrapJsonCodeFence = (raw: string): string => {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match?.[1] ?? trimmed;
};

const isChoice = (value: unknown): value is CoachChoice => {
  if (!value || typeof value !== 'object') return false;
  const choice = value as Record<string, unknown>;
  return typeof choice.id === 'string' && choice.id.trim().length > 0 && typeof choice.label === 'string' && choice.label.trim().length > 0;
};

export const parseCoachChangeRequest = (raw: string): CoachChangeRequest => {
  let value: unknown;
  try { value = JSON.parse(unwrapJsonCodeFence(raw)); } catch { throw new Error('AI 응답이 올바른 JSON이 아닙니다.'); }
  if (!value || typeof value !== 'object') throw new Error('AI 응답 형식이 올바르지 않습니다.');
  const request = value as Record<string, unknown>;
  if (request.type === 'question' && typeof request.question === 'string' && request.question.trim()) {
    if (request.options === undefined) return { type: 'question', question: request.question.trim() };
    if (!Array.isArray(request.options) || request.options.length < 2 || request.options.length > 4 || !request.options.every(isChoice)) {
      throw new Error('AI 질문의 선택지 형식이 올바르지 않습니다.');
    }
    return {
      type: 'question',
      question: request.question.trim(),
      options: request.options.map((option) => ({ id: option.id.trim(), label: option.label.trim() })),
    };
  }
  const summary = typeof request.summary === 'string' ? request.summary.trim() : '';
  if (!summary) throw new Error('변경 요약이 없습니다.');
  if (request.type === 'template' && typeof request.templateId === 'string' && templates.includes(request.templateId as ProgramTemplateId)) return { type: 'template', templateId: request.templateId as ProgramTemplateId, summary };
  if (request.type === 'replace' && typeof request.fromPresetId === 'string' && typeof request.toPresetId === 'string') {
    const ids = new Set(getCoachExerciseCatalog().map((exercise) => exercise.presetId));
    if (ids.has(request.fromPresetId) && ids.has(request.toPresetId)) return { type: 'replace', fromPresetId: request.fromPresetId, toPresetId: request.toPresetId, summary };
  }
  if (request.type === 'add' && typeof request.dayTitle === 'string' && request.dayTitle.trim() && typeof request.presetId === 'string') {
    const ids = new Set(getCoachExerciseCatalog().map((exercise) => exercise.presetId));
    const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
    const isOmittedOrValid = (value: unknown): boolean =>
      value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
    if (ids.has(request.presetId) && isPositive(request.sets) && isPositive(request.reps) && isOmittedOrValid(request.restSeconds)) {
      return {
        type: 'add',
        dayTitle: request.dayTitle.trim(),
        presetId: request.presetId,
        sets: Math.floor(request.sets),
        reps: Math.floor(request.reps),
        restSeconds: request.restSeconds === undefined ? undefined : Math.floor(request.restSeconds as number),
        summary,
      };
    }
  }
  if (request.type === 'partial' && typeof request.presetId === 'string') {
    const ids = new Set(getCoachExerciseCatalog().map((exercise) => exercise.presetId));
    const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
    // 생략은 "그대로 두라"는 뜻이므로 허용하고, 값이 왔다면 형식만 검사한다.
    const isOmittedOrValid = (value: unknown): boolean =>
      value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);

    if (
      ids.has(request.presetId) &&
      isPositive(request.sets) &&
      isPositive(request.reps) &&
      isOmittedOrValid(request.restSeconds) &&
      isOmittedOrValid(request.autoIncrementKg)
    ) {
      return {
        type: 'partial',
        presetId: request.presetId,
        sets: Math.floor(request.sets),
        reps: Math.floor(request.reps),
        restSeconds: request.restSeconds === undefined ? undefined : Math.floor(request.restSeconds as number),
        autoIncrementKg: request.autoIncrementKg as number | undefined,
        summary,
      };
    }
  }
  throw new Error('허용되지 않은 프로그램 변경 요청입니다.');
};
