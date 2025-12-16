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
  equipment: { barbellWeight: 20, availablePlates: [1.25, 2.5, 5, 10, 15, 20], minPlateWeight: 1.25 },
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

const mockPublishedPrograms: PublishedProgramDetail[] = [
  {
    ...createSummary({
      id: 'shared-1',
      title: '5x5 스트렝스 기초',
      authorName: '헬스초보',
      createdAt: Date.now() - 10000000,
      difficulty: 'beginner',
      visibility: 'public',
      tags: [SAMPLE_TAGS[0], SAMPLE_TAGS[1]],
    }),
    description: '스트렝스 훈련의 정석, 5x5 프로그램입니다. 초보자에게 강력 추천합니다.',
    language: 'ko',
    metadata: {
      focus: '스트렝스',
      durationWeeks: 4,
      preferredLanguages: ['ko'],
      equipment: ['바벨', '랙'],
    },
    previewWorkouts: [
      { dayTitle: 'Day 1 · A 루틴', exercises: ['스쿼트 5x5', '벤치프레스 5x5', '바벨로우 5x5'] },
      { dayTitle: 'Day 2 · B 루틴', exercises: ['스쿼트 5x5', '오버헤드프레스 5x5', '데드리프트 1x5'] },
    ],
  },
  {
    ...createSummary({
      id: 'shared-2',
      title: '3분할 보디빌딩',
      authorName: '근육맨',
      createdAt: Date.now() - 5000000,
      difficulty: 'advanced',
      visibility: 'public',
      tags: [SAMPLE_TAGS[0], SAMPLE_TAGS[3]],
    }),
    description: '가슴/등/하체 3분할로 진행하는 근비대 프로그램입니다.',
    language: 'ko',
    metadata: {
      focus: '근비대',
      durationWeeks: 8,
      preferredLanguages: ['ko'],
      equipment: ['덤벨', '머신'],
    },
    previewWorkouts: [
      { dayTitle: 'Day 1 · 가슴/삼두', exercises: ['벤치프레스', '인클라인 덤벨프레스', '케이블 푸쉬다운'] },
      { dayTitle: 'Day 2 · 등/이두', exercises: ['풀업', '바벨로우', '바벨컬'] },
      { dayTitle: 'Day 3 · 하체/어깨', exercises: ['스쿼트', '레그프레스', '밀리터리프레스'] },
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
  private featured: PublishedProgramDetail[] = [...mockPublishedPrograms];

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
        settings: convertDetailToProgram(detail).settings,
      },
    }));
  }

  likeProgram(programId: string): Promise<void> {
    const program = this.featured.find((p) => p.id === programId) || this.myPrograms.find((p) => p.id === programId);
    if (program) {
      program.likes += 1;
    }
    return Promise.resolve();
  }

  unlikeProgram(programId: string): Promise<void> {
    const program = this.featured.find((p) => p.id === programId) || this.myPrograms.find((p) => p.id === programId);
    if (program) {
      program.likes = Math.max(0, program.likes - 1);
    }
    return Promise.resolve();
  }

  private toSummary(detail: PublishedProgramDetail): PublishedProgramSummary {
    const { description: _description, metadata: _metadata, previewWorkouts: _preview, ...summary } = detail;
    return summary;
  }
}

export const createProgramSharingGateway = (): ProgramSharingGateway => new InMemoryProgramSharingGateway();
