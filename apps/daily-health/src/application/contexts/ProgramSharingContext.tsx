import React, { createContext, useCallback, useContext, useMemo, useState, useEffect } from 'react';
import { Alert } from 'react-native';

import type {
  ProgramDiscoveryFilter,
  ProgramDifficulty,
  ProgramVisibility,
  PublishedProgramDetail,
  PublishedProgramSummary,
} from '../../domain/entities/sharedProgram';
import type { PublishDraftInput, ProgramSharingGateway, ProgramDownloadResult } from '../services/programSharingService';
import { FirebaseProgramSharingGateway } from '../../infrastructure/community/FirebaseProgramSharingGateway';
import { useProgramContext } from './ProgramContext';
import { useAuthContext } from './AuthContext';
import type { ProgramExercise, ProgramSettings, WorkoutProgram } from '../../domain/entities/program';

const sanitizeExercises = (exercises: ProgramExercise[]): ProgramExercise[] =>
  exercises.map((exercise) => {
    const sets = Number.isFinite(exercise.sets) && exercise.sets > 0 ? Math.floor(exercise.sets) : 3;
    const reps = Number.isFinite(exercise.reps) && exercise.reps > 0 ? Math.floor(exercise.reps) : 8;
    const setTargets = Array.from({ length: sets }, (_, idx) => exercise.setTargets?.[idx] ?? reps);
    const baseWeight = Math.max(0, Math.round((exercise.weightKg ?? 0) * 10) / 10);
    const setWeights = Array.from({ length: sets }, (_, idx) => {
      const value = exercise.setWeights?.[idx] ?? baseWeight;
      return Math.max(0, Math.round((value ?? 0) * 10) / 10);
    });
    const metricType = exercise.metricType ?? 'weight';
    return {
      ...exercise,
      sets,
      reps,
      setTargets,
      setWeights,
      metricType,
      weightKg: baseWeight,
      autoIncrementKg: Math.max(0, Math.round((exercise.autoIncrementKg ?? 0) * 10) / 10),
      autoIncrementSeconds: Math.max(0, Math.round(exercise.autoIncrementSeconds ?? 0)),
      restSeconds: Math.max(0, Math.round(exercise.restSeconds ?? 0)),
    };
  });

export const sanitizeProgramForShare = (program: WorkoutProgram): WorkoutProgram => ({
  ...program,
  settings: program.settings as ProgramSettings,
  days: program.days.map((day, idx) => ({
    ...day,
    order: Number.isFinite(day.order) ? day.order : idx,
    title: day.title?.trim() || `Day ${idx + 1}`,
    exercises: sanitizeExercises(day.exercises ?? []),
  })),
});

type ProgramSharingContextValue = {
  featured: PublishedProgramSummary[];
  myPublished: PublishedProgramSummary[];
  loading: boolean;
  discoveryFilter: ProgramDiscoveryFilter;
  setDiscoveryFilter: (updater: (prev: ProgramDiscoveryFilter) => ProgramDiscoveryFilter) => void;
  refresh: () => Promise<void>;
  publishProgram: (payload: PublishDraftInput) => Promise<PublishedProgramDetail | null>;
  downloadProgram: (sharedProgramId: string) => Promise<void>;
  fetchDetail: (sharedProgramId: string) => Promise<PublishedProgramDetail | null>;
  likeProgram: (programId: string) => Promise<void>;
  unlikeProgram: (programId: string) => Promise<void>;
};

const ProgramSharingContext = createContext<ProgramSharingContextValue | undefined>(undefined);

export const ProgramSharingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthContext();
  class NoopProgramSharingGateway implements ProgramSharingGateway {
    async listFeaturedPrograms(): Promise<PublishedProgramSummary[]> {
      return [];
    }
    async listMyPrograms(): Promise<PublishedProgramSummary[]> {
      return [];
    }
    async getProgramDetail(): Promise<PublishedProgramDetail> {
      throw new Error('로그인 후 이용해주세요.');
    }
    async publishProgram(): Promise<PublishedProgramDetail> {
      throw new Error('로그인 후 이용해주세요.');
    }
    async updatePublishedProgram(): Promise<PublishedProgramDetail> {
      throw new Error('로그인 후 이용해주세요.');
    }
    async downloadProgram(): Promise<ProgramDownloadResult> {
      throw new Error('로그인 후 이용해주세요.');
    }
    async likeProgram(): Promise<void> {
      throw new Error('로그인 후 이용해주세요.');
    }
    async unlikeProgram(): Promise<void> {
      throw new Error('로그인 후 이용해주세요.');
    }
  }

  const gateway = useMemo(() => {
    if (user && user.provider !== 'guest') {
      return new FirebaseProgramSharingGateway(() => user);
    }
    return new NoopProgramSharingGateway();
  }, [user?.id, user?.name, user?.avatar, user?.provider]);
  const { programs, createProgram } = useProgramContext();
  const [featured, setFeatured] = useState<PublishedProgramSummary[]>([]);
  const [myPublished, setMyPublished] = useState<PublishedProgramSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [discoveryFilter, setDiscoveryFilterState] = useState<ProgramDiscoveryFilter>({});

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [featuredPrograms, myPrograms] = await Promise.all([
        gateway.listFeaturedPrograms(discoveryFilter),
        gateway.listMyPrograms(),
      ]);
      setFeatured(featuredPrograms);
      setMyPublished(myPrograms);
    } finally {
      setLoading(false);
    }
  }, [discoveryFilter, gateway]);

  useEffect(() => {
    refresh().catch(console.error);
  }, [refresh]);

  const publishProgram = useCallback(
    async (payload: PublishDraftInput) => {
      if (!user) {
        Alert.alert('로그인이 필요해요', '프로그램을 게시하려면 로그인해 주세요.');
        return null;
      }

      const targetProgram = programs.find((program) => program.id === payload.programId);
      if (!targetProgram) {
        Alert.alert('프로그램을 찾을 수 없어요', '게시하려는 프로그램을 다시 선택해 주세요.');
        return null;
      }
      try {
        const detail = await gateway.publishProgram({
          ...payload,
          program: sanitizeProgramForShare(targetProgram),
        });
        await refresh();
        Alert.alert('게시 완료', '프로그램이 공유 목록에 추가되었어요.');
        return detail;
      } catch (error) {
        Alert.alert('게시 실패', error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.');
        return null;
      }
    },
    [gateway, programs, refresh, user]
  );

  const downloadProgram = useCallback(
    async (sharedProgramId: string) => {
      try {
        const result = await gateway.downloadProgram(sharedProgramId);
        const cleanTitle = result.detail.title.replace(/\s*\(복제[^\)]*\)\s*$/i, '').trim();
        const author = result.detail.authorName ?? 'Unknown';
        createProgram({
          name: `${cleanTitle} by ${author}`,
          splitCount: result.draft.splitCount,
          days: result.draft.days,
          settings: result.draft.settings,
        });
        Alert.alert('다운로드 완료', `${result.detail.title}이(가) 내 프로그램 목록에 추가되었습니다.`);
      } catch (error) {
        Alert.alert('다운로드 실패', error instanceof Error ? error.message : '프로그램을 가져오지 못했어요.');
      }
    },
    [createProgram, gateway]
  );

  const fetchDetail = useCallback(
    async (sharedProgramId: string) => {
      try {
        return await gateway.getProgramDetail(sharedProgramId);
      } catch (error) {
        Alert.alert('프로그램 불러오기 실패', error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.');
        return null;
      }
    },
    [gateway]
  );

  const setDiscoveryFilter = useCallback(
    (updater: (prev: ProgramDiscoveryFilter) => ProgramDiscoveryFilter) => {
      setDiscoveryFilterState((prev) => updater(prev));
    },
    []
  );

  const likeProgram = useCallback(
    async (programId: string) => {
      if (!user) {
        Alert.alert('로그인이 필요해요', '좋아요는 로그인 후 이용해 주세요.');
        return;
      }

      try {
        await gateway.likeProgram(programId);
        // Optimistic update for featured list
        setFeatured((prev) =>
          prev.map((p) => (p.id === programId ? { ...p, likes: p.likes + 1 } : p))
        );
      } catch (error) {
        console.error(error);
        Alert.alert('오류', '좋아요를 반영하지 못했어요.');
      }
    },
    [gateway, user]
  );

  const unlikeProgram = useCallback(
    async (programId: string) => {
      if (!user) {
        Alert.alert('로그인이 필요해요', '좋아요는 로그인 후 이용해 주세요.');
        return;
      }

      try {
        await gateway.unlikeProgram(programId);
        // Optimistic update for featured list
        setFeatured((prev) =>
          prev.map((p) => (p.id === programId ? { ...p, likes: Math.max(0, p.likes - 1) } : p))
        );
      } catch (error) {
        console.error(error);
        Alert.alert('오류', '좋아요 취소를 반영하지 못했어요.');
      }
    },
    [gateway, user]
  );

  const value = useMemo<ProgramSharingContextValue>(
    () => ({
      featured,
      myPublished,
      loading,
      discoveryFilter,
      setDiscoveryFilter,
      refresh,
      publishProgram,
      downloadProgram,
      fetchDetail,
      likeProgram,
      unlikeProgram,
    }),
    [
      featured,
      myPublished,
      loading,
      discoveryFilter,
      setDiscoveryFilter,
      refresh,
      publishProgram,
      downloadProgram,
      fetchDetail,
      likeProgram,
      unlikeProgram,
    ]
  );

  return <ProgramSharingContext.Provider value={value}>{children}</ProgramSharingContext.Provider>;
};

export const useProgramSharingContext = (): ProgramSharingContextValue => {
  const value = useContext(ProgramSharingContext);
  if (!value) {
    throw new Error('useProgramSharingContext must be used within ProgramSharingProvider');
  }
  return value;
};
