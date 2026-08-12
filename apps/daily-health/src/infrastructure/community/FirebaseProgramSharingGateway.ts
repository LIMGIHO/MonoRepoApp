import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

import { firebase } from '@packages/lib';

import type { AuthUser } from '../../application/contexts/AuthContext';
import type { ProgramSharingGateway, ProgramShareUpdatePayload } from '../../application/services/programSharingService';
import type { ProgramDiscoveryFilter, ProgramDownloadResult, PublishedProgramDetail, PublishedProgramSummary, PublishProgramRequest } from '../../domain/entities/sharedProgram';
import { createPreviewFromProgram } from '../../domain/entities/sharedProgram';
import type { WorkoutProgram } from '../../domain/entities/program';

type ProgramDoc = PublishProgramRequest & {
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string | null;
  createdAt: number | { toMillis: () => number };
  likes?: number;
  downloads?: number;
};

export class FirebaseProgramSharingGateway implements ProgramSharingGateway {
  private readonly firestore = firebase.getFirebaseFirestore();

  constructor(private readonly getUser: () => AuthUser | null) {}

  /**
   * Firebase 사용자가 준비됐는지 알려준다. 익명 인증이 콘솔에서 막혀 있으면
   * 인증 없이 남는데, 그 상태로 Firestore를 부르면 규칙에 막혀 반드시
   * permission-denied가 난다. 읽기 자체를 건너뛰도록 결과를 돌려준다.
   */
  private async ensureAuth(): Promise<boolean> {
    try {
      const auth = firebase.getFirebaseAuth();
      if (!auth.currentUser) {
        await firebase.firebaseSignInAnonymously().catch((err: any) => {
          if (err?.code === 'auth/admin-restricted-operation') {
            return;
          }
          throw err;
        });
      }
      return Boolean(firebase.getFirebaseAuth().currentUser);
    } catch (error) {
      console.warn('[ProgramSharing] Failed to ensure Firebase auth', error);
      return false;
    }
  }

  /**
   * 목록 조회는 앱이 켜지자마자 화면과 무관하게 돌기 때문에, 보안 규칙에 막히면
   * 사용자에게 오류를 띄우는 대신 빈 목록으로 접는다. 발행·좋아요처럼 사용자가
   * 직접 누른 동작은 그대로 오류를 올려 보낸다.
   */
  private isPermissionDenied(error: unknown): boolean {
    return (error as { code?: string } | null)?.code === 'permission-denied';
  }

  async listFeaturedPrograms(filter?: ProgramDiscoveryFilter): Promise<PublishedProgramSummary[]> {
    if (!(await this.ensureAuth())) return [];
    const snapshot = await getDocs(query(collection(this.firestore, 'programs'), orderBy('createdAt', 'desc'), limit(50)))
      .catch((error) => {
        if (this.isPermissionDenied(error)) {
          console.warn('[ProgramSharing] 공유 프로그램 목록 읽기가 보안 규칙에 막혔습니다. 빈 목록으로 표시합니다.');
          return null;
        }
        throw error;
      });
    if (!snapshot) return [];
    const programs = snapshot.docs
      .map((docSnap) => this.mapDocToSummary(docSnap.id, docSnap.data() as ProgramDoc))
      .filter((p): p is PublishedProgramSummary => Boolean(p));

    return this.applyFilter(programs, filter);
  }

  async listMyPrograms(): Promise<PublishedProgramSummary[]> {
    if (!(await this.ensureAuth())) return [];
    const user = this.getUser();
    if (!user) return [];

    const snapshot = await getDocs(
      query(collection(this.firestore, 'programs'), orderBy('createdAt', 'desc'), limit(50))
    ).catch((error) => {
      if (this.isPermissionDenied(error)) {
        console.warn('[ProgramSharing] 내 발행 목록 읽기가 보안 규칙에 막혔습니다. 빈 목록으로 표시합니다.');
        return null;
      }
      throw error;
    });
    if (!snapshot) return [];

    return snapshot.docs
      .filter((docSnap) => {
        const data = docSnap.data() as ProgramDoc;
        return data.authorId === user.id;
      })
      .map((docSnap) => this.mapDocToSummary(docSnap.id, docSnap.data() as ProgramDoc))
      .filter((p): p is PublishedProgramSummary => Boolean(p));
  }

  async getProgramDetail(programId: string): Promise<PublishedProgramDetail> {
    await this.ensureAuth();
    const programRef = doc(this.firestore, 'programs', programId);
    const programSnap = await getDoc(programRef);
    if (!programSnap.exists()) {
      throw new Error('프로그램을 찾을 수 없어요.');
    }

    const { detail } = this.mapDocToDetail(programId, programSnap.data() as ProgramDoc);
    return detail;
  }

  async publishProgram(payload: PublishProgramRequest): Promise<PublishedProgramDetail> {
    await this.ensureAuth();
    const user = this.ensureUser();

    const programRef = doc(collection(this.firestore, 'programs'));
    const now = Date.now();
    const data: ProgramDoc & { program: WorkoutProgram } = {
      ...payload,
      authorId: user.id,
      authorName: user.name ?? '사용자',
      authorAvatarUrl: user.avatar ?? null,
      createdAt: now,
      likes: 0,
      downloads: 0,
      program: payload.program,
    };

    await setDoc(programRef, {
      ...data,
      createdAt: serverTimestamp(),
    });

    const { detail } = this.mapDocToDetail(programRef.id, data);
    return detail;
  }

  async updatePublishedProgram(payload: ProgramShareUpdatePayload): Promise<PublishedProgramDetail> {
    await this.ensureAuth();
    const user = this.ensureUser();
    const programRef = doc(this.firestore, 'programs', payload.id);
    const programSnap = await getDoc(programRef);
    if (!programSnap.exists()) throw new Error('프로그램을 찾을 수 없어요.');

    const existing = programSnap.data() as ProgramDoc;
    if (existing.authorId !== user.id) {
      throw new Error('본인이 작성한 프로그램만 수정할 수 있어요.');
    }

    const updates: Partial<ProgramDoc> = {};
    if (payload.title) updates.title = payload.title;
    if (payload.description) updates.description = payload.description;
    if (payload.difficulty) updates.difficulty = payload.difficulty;
    if (payload.visibility) updates.visibility = payload.visibility;
    if (payload.tags) updates.tags = payload.tags;
    if (payload.language) updates.language = payload.language;

    await updateDoc(programRef, { ...updates });

    const { detail } = this.mapDocToDetail(programRef.id, { ...existing, ...updates });
    return detail;
  }

  async downloadProgram(programId: string): Promise<ProgramDownloadResult> {
    await this.ensureAuth();
    const programRef = doc(this.firestore, 'programs', programId);
    const snap = await getDoc(programRef);
    if (!snap.exists()) {
      throw new Error('프로그램을 찾을 수 없어요.');
    }

    const { detail, program } = this.mapDocToDetail(programId, snap.data() as ProgramDoc);

    // Bump download count, but don't fail the flow if it errors.
    updateDoc(programRef, { downloads: increment(1) }).catch(() => {});

    return {
      detail,
      draft: {
        name: program.name,
        splitCount: program.splitCount,
        days: program.days,
        settings: program.settings,
      },
    };
  }

  async likeProgram(programId: string): Promise<void> {
    await this.ensureAuth();
    const user = this.ensureUser();
    const programRef = doc(this.firestore, 'programs', programId);
    const likeRef = doc(collection(programRef, 'likes'), user.id);

    await runTransaction(this.firestore, async (tx) => {
      const likeSnap = await tx.get(likeRef);
      if (likeSnap.exists()) {
        return;
      }
      tx.set(likeRef, { createdAt: serverTimestamp() });
      tx.update(programRef, { likes: increment(1) });
    });
  }

  async unlikeProgram(programId: string): Promise<void> {
    await this.ensureAuth();
    const user = this.ensureUser();
    const programRef = doc(this.firestore, 'programs', programId);
    const likeRef = doc(collection(programRef, 'likes'), user.id);

    await runTransaction(this.firestore, async (tx) => {
      const likeSnap = await tx.get(likeRef);
      if (!likeSnap.exists()) {
        return;
      }
      tx.delete(likeRef);
      tx.update(programRef, { likes: increment(-1) });
    });
  }

  private ensureUser(): AuthUser {
    const user = this.getUser();
    if (!user) {
      throw new Error('로그인이 필요합니다.');
    }
    return user;
  }

  private applyFilter(programs: PublishedProgramSummary[], filter?: ProgramDiscoveryFilter) {
    if (!filter) return programs;

    let result = [...programs];
    if (filter.difficulty && filter.difficulty !== 'all') {
      result = result.filter((p) => p.difficulty === filter.difficulty);
    }
    if (filter.tags && filter.tags.length > 0) {
      result = result.filter((p) => p.tags.some((tag) => filter.tags?.includes(tag.id)));
    }
    if (filter.query) {
      const lowered = filter.query.toLowerCase();
      result = result.filter((p) => p.title.toLowerCase().includes(lowered));
    }
    return result;
  }

  private mapDocToSummary(id: string, data: ProgramDoc): PublishedProgramSummary | null {
    if (!data || !data.title) return null;

    const program = (data as any).program as WorkoutProgram | undefined;
    const previewDays = program?.days ? Math.min(program.days.length, 3) : 0;

    return {
      id,
      title: data.title,
      authorName: data.authorName ?? '사용자',
      authorAvatarUrl: data.authorAvatarUrl ?? null,
      createdAt: this.toMillis(data.createdAt),
      difficulty: data.difficulty ?? 'beginner',
      visibility: data.visibility ?? 'public',
      tags: this.mapTags(data.tags),
      downloads: data.downloads ?? 0,
      likes: data.likes ?? 0,
      previewDays,
    };
  }

  private mapDocToDetail(id: string, data: ProgramDoc): { detail: PublishedProgramDetail; program: WorkoutProgram } {
    const program = (data as any).program as WorkoutProgram;
    const summary = this.mapDocToSummary(id, data);
    if (!summary || !program) {
      throw new Error('프로그램 데이터가 올바르지 않습니다.');
    }

    return {
      detail: {
        ...summary,
        description: data.description ?? '',
        language: data.language ?? 'ko',
        metadata: {
          focus: 'General',
          durationWeeks: 4,
          preferredLanguages: ['ko'],
          equipment: [],
        },
        previewWorkouts: createPreviewFromProgram(program).slice(0, 3),
      },
      program,
    };
  }

  private mapTags(tags: string[] = []) {
    return tags.map((tag) => ({
      id: tag,
      label: tag,
      category: 'style' as const,
    }));
  }

  private toMillis(value: number | { toMillis?: () => number } | undefined) {
    if (!value) return Date.now();
    if (typeof value === 'number') return value;
    if (typeof value.toMillis === 'function') return value.toMillis();
    return Date.now();
  }
}
