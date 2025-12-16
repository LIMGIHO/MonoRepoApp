import type { ProgramDraft, WorkoutProgram } from '../../domain/entities/program';
import type {
  ProgramDiscoveryFilter,
  ProgramDownloadResult,
  ProgramVisibility,
  ProgramDifficulty,
  PublishProgramRequest,
  PublishedProgramDetail,
  PublishedProgramSummary,
} from '../../domain/entities/sharedProgram';

export type PublishProgramPayload = Omit<PublishProgramRequest, 'program'> & {
  program: WorkoutProgram;
};

export type ProgramShareUpdatePayload = Partial<Omit<PublishProgramPayload, 'program'>> & {
  id: string;
};

export interface ProgramSharingGateway {
  listFeaturedPrograms(filter?: ProgramDiscoveryFilter): Promise<PublishedProgramSummary[]>;
  listMyPrograms(): Promise<PublishedProgramSummary[]>;
  getProgramDetail(programId: string): Promise<PublishedProgramDetail>;
  publishProgram(payload: PublishProgramPayload): Promise<PublishedProgramDetail>;
  updatePublishedProgram(payload: ProgramShareUpdatePayload): Promise<PublishedProgramDetail>;
  downloadProgram(programId: string): Promise<ProgramDownloadResult>;
  likeProgram(programId: string): Promise<void>;
  unlikeProgram(programId: string): Promise<void>;
}

export type PublishDraftInput = {
  programId: string;
  title: string;
  description: string;
  tags: string[];
  difficulty: ProgramDifficulty;
  visibility: ProgramVisibility;
  language: string;
};

export type DownloadedProgram = {
  program: ProgramDraft;
  detail: PublishedProgramDetail;
};

// Re-export for convenience
export type { ProgramDownloadResult };
