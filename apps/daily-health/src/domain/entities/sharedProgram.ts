import type { WorkoutProgram, ProgramDay, ProgramExercise, ProgramSettings } from './program';

export type ProgramVisibility = 'public' | 'link';

export type ProgramDifficulty = 'beginner' | 'advanced';

export type SharedProgramTag = {
  id: string;
  label: string;
  category: 'goal' | 'equipment' | 'duration' | 'style';
};

export type SharedProgramMetadata = {
  focus: string;
  durationWeeks: number;
  preferredLanguages: string[];
  equipment: string[];
};

export interface PublishedProgramSummary {
  id: string;
  title: string;
  authorName: string;
  authorAvatarUrl?: string | null;
  createdAt: number;
  difficulty: ProgramDifficulty;
  visibility: ProgramVisibility;
  tags: SharedProgramTag[];
  downloads: number;
  likes: number;
  previewDays: number;
};

export type PublishedProgramDetail = PublishedProgramSummary & {
  description: string;
  language: string;
  metadata: SharedProgramMetadata;
  previewWorkouts: Array<{
    dayTitle: string;
    exercises: string[];
  }>;
};

export type ProgramDiscoveryFilter = {
  query?: string;
  tags?: string[];
  difficulty?: ProgramDifficulty | 'all';
  language?: string;
};

export type PublishProgramRequest = {
  program: WorkoutProgram;
  title: string;
  description: string;
  tags: string[];
  difficulty: ProgramDifficulty;
  visibility: ProgramVisibility;
  language: string;
};

export type ProgramDownloadResult = {
  detail: PublishedProgramDetail;
  draft: {
    name: string;
    splitCount: number;
    days: ProgramDay[];
    settings: ProgramSettings;
  };
};

export const createPreviewFromProgram = (program: WorkoutProgram): PublishedProgramDetail['previewWorkouts'] =>
  program.days.map((day) => ({
    dayTitle: day.title,
    exercises: day.exercises.slice(0, 4).map((exercise: ProgramExercise) => exercise.name),
  }));
