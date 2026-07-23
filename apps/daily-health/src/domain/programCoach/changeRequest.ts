import { getCoachExerciseCatalog } from '../constants/coachExerciseCatalog';
import type { ProgramTemplateId } from './templateSelection';

export type CoachChangeRequest =
  | { type: 'template'; templateId: ProgramTemplateId; summary: string }
  | { type: 'replace'; fromPresetId: string; toPresetId: string; summary: string };

const templates: ProgramTemplateId[] = ['stronglifts-5x5-v1', 'upper-lower-hypertrophy-v1', 'ppl-hypertrophy-v1', 'five-three-one-strength-v1'];

export const parseCoachChangeRequest = (raw: string): CoachChangeRequest => {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error('AI 응답이 올바른 JSON이 아닙니다.'); }
  if (!value || typeof value !== 'object') throw new Error('AI 응답 형식이 올바르지 않습니다.');
  const request = value as Record<string, unknown>;
  const summary = typeof request.summary === 'string' ? request.summary.trim() : '';
  if (!summary) throw new Error('변경 요약이 없습니다.');
  if (request.type === 'template' && typeof request.templateId === 'string' && templates.includes(request.templateId as ProgramTemplateId)) return { type: 'template', templateId: request.templateId as ProgramTemplateId, summary };
  if (request.type === 'replace' && typeof request.fromPresetId === 'string' && typeof request.toPresetId === 'string') {
    const ids = new Set(getCoachExerciseCatalog().map((exercise) => exercise.presetId));
    if (ids.has(request.fromPresetId) && ids.has(request.toPresetId)) return { type: 'replace', fromPresetId: request.fromPresetId, toPresetId: request.toPresetId, summary };
  }
  throw new Error('허용되지 않은 프로그램 변경 요청입니다.');
};
