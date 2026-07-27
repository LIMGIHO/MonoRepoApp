import { getCoachExerciseCatalog } from '../constants/coachExerciseCatalog';
import type { ProgramTemplateId } from './templateSelection';

export type CoachChangeRequest =
  | { type: 'template'; templateId: ProgramTemplateId; summary: string }
  | { type: 'replace'; fromPresetId: string; toPresetId: string; summary: string }
  | { type: 'partial'; presetId: string; sets: number; reps: number; restSeconds: number; autoIncrementKg: number; summary: string }
  | { type: 'question'; question: string };

const templates: ProgramTemplateId[] = ['stronglifts-5x5-v1', 'upper-lower-hypertrophy-v1', 'ppl-hypertrophy-v1', 'five-three-one-strength-v1'];

const unwrapJsonCodeFence = (raw: string): string => {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match?.[1] ?? trimmed;
};

export const parseCoachChangeRequest = (raw: string): CoachChangeRequest => {
  let value: unknown;
  try { value = JSON.parse(unwrapJsonCodeFence(raw)); } catch { throw new Error('AI 응답이 올바른 JSON이 아닙니다.'); }
  if (!value || typeof value !== 'object') throw new Error('AI 응답 형식이 올바르지 않습니다.');
  const request = value as Record<string, unknown>;
  if (request.type === 'question' && typeof request.question === 'string' && request.question.trim()) return { type: 'question', question: request.question.trim() };
  const summary = typeof request.summary === 'string' ? request.summary.trim() : '';
  if (!summary) throw new Error('변경 요약이 없습니다.');
  if (request.type === 'template' && typeof request.templateId === 'string' && templates.includes(request.templateId as ProgramTemplateId)) return { type: 'template', templateId: request.templateId as ProgramTemplateId, summary };
  if (request.type === 'replace' && typeof request.fromPresetId === 'string' && typeof request.toPresetId === 'string') {
    const ids = new Set(getCoachExerciseCatalog().map((exercise) => exercise.presetId));
    if (ids.has(request.fromPresetId) && ids.has(request.toPresetId)) return { type: 'replace', fromPresetId: request.fromPresetId, toPresetId: request.toPresetId, summary };
  }
  if (request.type === 'partial' && typeof request.presetId === 'string') {
    const ids = new Set(getCoachExerciseCatalog().map((exercise) => exercise.presetId));
    const values = ['sets', 'reps', 'restSeconds', 'autoIncrementKg'].map((key) => request[key]);
    if (ids.has(request.presetId) && values.every((item) => typeof item === 'number' && Number.isFinite(item) && item >= 0) && (request.sets as number) > 0 && (request.reps as number) > 0) return { type: 'partial', presetId: request.presetId, sets: Math.floor(request.sets as number), reps: Math.floor(request.reps as number), restSeconds: Math.floor(request.restSeconds as number), autoIncrementKg: request.autoIncrementKg as number, summary };
  }
  throw new Error('허용되지 않은 프로그램 변경 요청입니다.');
};
