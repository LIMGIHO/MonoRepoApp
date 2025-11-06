import { CareMetricKey, CareQuickNoteId } from '../../domain/entities/DiaryEntry';

export type CareMetricOption = {
  id: string;
  emoji: string;
  label: string;
  note: string;
  scoreWeight: number; // 0.0 ~ 1.0
};

export type CareMetricConfig = {
  key: CareMetricKey;
  label: string;
  options: CareMetricOption[];
};

export type CareQuickNoteOption = {
  id: CareQuickNoteId;
  emoji: string;
  label: string;
  note: string;
};

export const CARE_METRIC_PRESETS: CareMetricConfig[] = [
  {
    key: 'energy',
    label: '활력',
    options: [
      {
        id: 'energy_resting',
        emoji: '😴',
        label: '지쳐 있어요',
        note: '오늘은 많이 지쳐 보여서 휴식이 필요해 보여요.',
        scoreWeight: 0,
      },
      {
        id: 'energy_calm',
        emoji: '🙂',
        label: '차분해요',
        note: '평소보다 차분했지만 안정적으로 하루를 보냈어요.',
        scoreWeight: 0.6,
      },
      {
        id: 'energy_active',
        emoji: '🐾',
        label: '활발해요',
        note: '산책도 잘하고 활력이 넘쳤어요.',
        scoreWeight: 1,
      },
    ],
  },
  {
    key: 'appetite',
    label: '식사량',
    options: [
      {
        id: 'appetite_low',
        emoji: '🍽️',
        label: '덜 먹었어요',
        note: '식사량이 줄어서 추가 관찰이 필요해요.',
        scoreWeight: 0,
      },
      {
        id: 'appetite_normal',
        emoji: '🍗',
        label: '평소와 같아요',
        note: '평소와 같은 양을 잘 먹었어요.',
        scoreWeight: 0.6,
      },
      {
        id: 'appetite_high',
        emoji: '🦴',
        label: '많이 먹었어요',
        note: '입맛이 좋아 보여요.',
        scoreWeight: 1,
      },
    ],
  },
  {
    key: 'digestion',
    label: '소화/방귀/트름',
    options: [
      {
        id: 'digestion_issue',
        emoji: '🤢',
        label: '이상했어요',
        note: '방귀나 트름이 잦았고 속이 불편해 보였어요.',
        scoreWeight: 0,
      },
      {
        id: 'digestion_ok',
        emoji: '😌',
        label: '괜찮았어요',
        note: '소화가 잘 되는 듯 안정적인 모습이었어요.',
        scoreWeight: 0.6,
      },
      {
        id: 'digestion_good',
        emoji: '🌿',
        label: '매우 좋아요',
        note: '속이 편한지 편안하게 쉬었어요.',
        scoreWeight: 1,
      },
    ],
  },
  {
    key: 'mood',
    label: '기분',
    options: [
      {
        id: 'mood_anxious',
        emoji: '😟',
        label: '예민했어요',
        note: '걱정이 많아 보였고 달래주는 시간이 필요했어요.',
        scoreWeight: 0,
      },
      {
        id: 'mood_neutral',
        emoji: '😊',
        label: '편안했어요',
        note: '안심하고 편안한 하루를 보냈어요.',
        scoreWeight: 0.6,
      },
      {
        id: 'mood_playful',
        emoji: '🤩',
        label: '신났어요',
        note: '장난도 치고 애교도 부리며 즐거워했어요.',
        scoreWeight: 1,
      },
    ],
  },
];

export const CARE_QUICK_NOTE_PRESETS: CareQuickNoteOption[] = [
  { id: 'note_medicine', emoji: '💊', label: '약 복용', note: '정해진 시간에 약을 꼬박꼬박 챙겨 먹었어요.' },
  { id: 'note_walk', emoji: '🚶‍♀️', label: '산책', note: '산책을 다녀왔고 컨디션을 체크했어요.' },
  { id: 'note_hydration', emoji: '💧', label: '수분 섭취', note: '물을 자주 마시도록 도와줬어요.' },
  { id: 'note_cuddle', emoji: '🫶', label: '스킨십', note: '많이 안아주고 스킨십으로 안정을 도왔어요.' },
];

export const CARE_METRIC_OPTION_MAP = CARE_METRIC_PRESETS.reduce<Record<string, CareMetricOption>>((acc, metric) => {
  metric.options.forEach((option) => {
    acc[option.id] = option;
  });
  return acc;
}, {});

export const CARE_QUICK_NOTE_MAP = CARE_QUICK_NOTE_PRESETS.reduce<Record<CareQuickNoteId, CareQuickNoteOption>>(
  (acc, note) => {
    acc[note.id] = note;
    return acc;
  },
  {} as Record<CareQuickNoteId, CareQuickNoteOption>
);
