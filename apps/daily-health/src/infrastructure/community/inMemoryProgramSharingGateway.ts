import { createId } from '../../utils/id';
import type { ProgramDay, ProgramExercise, ProgramSettings, WorkoutProgram } from '../../domain/entities/program';
import type {
  ProgramDiscoveryFilter,
  ProgramDownloadResult,
  ProgramDifficulty,
  ProgramVisibility,
  PublishProgramRequest,
  PublishedProgramDetail,
  PublishedProgramSummary,
  SharedProgramMetadata,
  SharedProgramTag,
} from '../../domain/entities/sharedProgram';
import type {
  ProgramShareUpdatePayload,
  ProgramSharingGateway,
} from '../../application/services/programSharingService';

const defaultSettings: ProgramSettings = {
  feedback: { voiceCues: true, haptics: true, hapticIntensity: 'medium' },
  rest: { autoStart: true, defaultSeconds: 90, backgroundNotifications: true, extensionSeconds: [30, 60, 120] },
  oneHand: { enabled: true, primaryHand: 'right' },
  autoProgressionEnabled: true,
};

const SAMPLE_TAGS: SharedProgramTag[] = [
  { id: 'goal-hypertrophy', label: '근비대', category: 'goal' },
  { id: 'goal-strength', label: '근력', category: 'goal' },
  { id: 'equip-minimal', label: '최소 장비', category: 'equipment' },
  { id: 'style-upper-lower', label: '상하체 분할', category: 'style' },
  { id: 'duration-6w', label: '6주 과정', category: 'duration' },
];

const createSummary = (
  input: Omit<PublishedProgramSummary, 'downloads' | 'likes' | 'previewDays'> &
    Partial<Pick<PublishedProgramSummary, 'downloads' | 'likes' | 'previewDays'>>
): PublishedProgramSummary => ({
  downloads: input.downloads ?? Math.floor(Math.random() * 300 + 50),
  likes: input.likes ?? Math.floor(Math.random() * 120 + 20),
  previewDays: input.previewDays ?? 3,
  ...input,
});

const SAMPLE_PROGRAMS: PublishedProgramDetail[] = [
  {
    ...createSummary({
      id: 'shared-strong-beginner',
      title: 'Strong Beginner 6주 구성',
      authorName: '윤지훈 트레이너',
      authorAvatarUrl: null,
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 6,
      difficulty: 'beginner',
      visibility: 'public',
      tags: [SAMPLE_TAGS[0], SAMPLE_TAGS[4]],
    }),
    description: '기초 근비대를 빠르게 만들기 위한 6주 템플릿입니다.',
    language: 'ko',
    metadata: {
      focus: '전체적인 근비대 + 컨디셔닝',
      durationWeeks: 6,
      preferredLanguages: ['ko', 'en'],
      equipment: ['바벨', '덤벨', '벤치'],
    },
    previewWorkouts: [
      { dayTitle: 'Day 1 · 전신', exercises: ['스쿼트 5x5', '벤치프레스 4x8', '랫풀다운 4x10', '플랭크 3x45s'] },
      { dayTitle: 'Day 2 · 상체', exercises: ['풀업 5세트', '덤벨 벤치 4세트', '페이스풀 3세트'] },
      { dayTitle: 'Day 3 · 하체', exercises: ['데드리프트 5x3', '런지 4x10', '레그레이즈 3x15'] },
    ],
  },
  {
    ...createSummary({
      id: 'shared-upper-lower',
      title: 'Upper/Lower Minimal Plan',
      authorName: 'Daily Health Lab',
      authorAvatarUrl: null,
      createdAt: Date.now() - 1000 * 60 * 60 * 24 * 12,
      difficulty: 'intermediate',
      visibility: 'public',
      tags: [SAMPLE_TAGS[1], SAMPLE_TAGS[2], SAMPLE_TAGS[3]],
    }),
    description: '상하체 4일 분할로 구성된 심플 루틴입니다.',
    language: 'en',
    metadata: {
      focus: '근력 + 근지구력',
      durationWeeks: 8,
      preferredLanguages: ['en'],
      equipment: ['바벨', '덤벨'],
    },
    previewWorkouts: [
      { dayTitle: 'Day 1 · Upper A', exercises: ['벤치프레스', '바벨로우', '오버헤드프레스', '친업'] },
      { dayTitle: 'Day 2 · Lower A', exercises: ['백 스쿼트', '루마니안 데드리프트', '행잉레그레이즈'] },
      { dayTitle: 'Day 3 · Upper B', exercises: ['인클라인 덤벨프레스', '시팅 케이블로우', '페이스풀'] },
    ],
  },
];

const convertDetailToProgram = (detail: PublishedProgramDetail): WorkoutProgram => {
  const days: ProgramDay[] = detail.previewWorkouts.map((preview, order) => ({
    id: createId('day'),
    order,
    title: preview.dayTitle,
    exercises: preview.exercises.map<ProgramExercise>((exerciseName) => ({
      id: createId('exercise'),
      name: exerciseName,
      sets: 4,
      reps: 8,
      restSeconds: 90,
      weightKg: 0,
      referenceResources: [],
      notes: null,
      offlineNotes: null,
    })),
  }));

  return {
    id: detail.id,
    name: detail.title,
    splitCount: days.length,
    days,
    settings: defaultSettings,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
};

export class InMemoryProgramSharingGateway implements ProgramSharingGateway {
  private featured: PublishedProgramDetail[] = [...SAMPLE_PROGRAMS];

  private myPrograms: PublishedProgramDetail[] = [];

  listFeaturedPrograms(filter?: ProgramDiscoveryFilter): Promise<PublishedProgramSummary[]> {
    const normalized = filter ?? {};
    const filtered = this.featured.filter((program) => {
      const matchesQuery = normalized.query
        ? program.title.toLowerCase().includes(normalized.query.toLowerCase())
        : true;
      const matchesDifficulty =
        !normalized.difficulty || normalized.difficulty === 'all' || program.difficulty === normalized.difficulty;
      const matchesLanguage = normalized.language ? program.language === normalized.language : true;
      const matchesTags =
        normalized.tags && normalized.tags.length > 0
          ? normalized.tags.every((tagId) => program.tags.some((tag) => tag.id === tagId))
          : true;
      return matchesQuery && matchesDifficulty && matchesLanguage && matchesTags;
    });
    return Promise.resolve(filtered.map((detail) => this.toSummary(detail)));
  }

  listMyPrograms(): Promise<PublishedProgramSummary[]> {
    return Promise.resolve(this.myPrograms.map((program) => this.toSummary(program)));
  }

  getProgramDetail(programId: string): Promise<PublishedProgramDetail> {
    const target =
      this.featured.find((program) => program.id === programId) ??
      this.myPrograms.find((program) => program.id === programId);
    if (!target) {
      return Promise.reject(new Error('not-found'));
    }
    return Promise.resolve(target);
  }

  publishProgram(payload: PublishProgramRequest): Promise<PublishedProgramDetail> {
    const id = createId('shared');
    const detail: PublishedProgramDetail = {
      ...createSummary({
        id,
        title: payload.title,
        authorName: '나의 루틴',
        authorAvatarUrl: null,
        createdAt: Date.now(),
        difficulty: payload.difficulty,
        visibility: payload.visibility,
        tags: payload.tags.map((value, index) => ({
          id: `${value}-${index}`,
          label: value,
          category: 'goal',
        })),
      }),
      description: payload.description,
      language: payload.language,
      metadata: {
        focus: '사용자 정의',
        durationWeeks: Math.max(4, payload.program.days.length * 2),
        preferredLanguages: [payload.language],
        equipment: ['사용자 입력'],
      },
      previewWorkouts: payload.program.days.slice(0, 4).map((day) => ({
        dayTitle: day.title,
        exercises: day.exercises.slice(0, 4).map((exercise) => exercise.name),
      })),
    };
    this.myPrograms.unshift(detail);
    this.featured = [detail, ...this.featured.filter((program) => program.id !== detail.id)];
    return Promise.resolve(detail);
  }

  updatePublishedProgram(payload: ProgramShareUpdatePayload): Promise<PublishedProgramDetail> {
    const existingIndex = this.myPrograms.findIndex((program) => program.id === payload.id);
    if (existingIndex === -1) {
      return Promise.reject(new Error('not-found'));
    }
    const updated: PublishedProgramDetail = {
      ...this.myPrograms[existingIndex],
      title: payload.title ?? this.myPrograms[existingIndex].title,
      description: payload.description ?? this.myPrograms[existingIndex].description,
      difficulty: payload.difficulty ?? this.myPrograms[existingIndex].difficulty,
      visibility: payload.visibility ?? this.myPrograms[existingIndex].visibility,
    };
    this.myPrograms[existingIndex] = updated;
    this.featured = this.featured.map((program) => (program.id === updated.id ? updated : program));
    return Promise.resolve(updated);
  }

  downloadProgram(programId: string): Promise<ProgramDownloadResult> {
    return this.getProgramDetail(programId).then((detail) => ({
      detail,
      draft: {
        name: `${detail.title} · 복제`,
        splitCount: detail.previewWorkouts.length,
        days: convertDetailToProgram(detail).days,
      },
    }));
  }

  private toSummary(detail: PublishedProgramDetail): PublishedProgramSummary {
    const { description: _description, metadata: _metadata, previewWorkouts: _preview, ...summary } = detail;
    return summary;
  }
}

export const createProgramSharingGateway = (): ProgramSharingGateway => new InMemoryProgramSharingGateway();
