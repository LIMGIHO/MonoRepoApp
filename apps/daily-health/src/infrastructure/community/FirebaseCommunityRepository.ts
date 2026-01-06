import {
    addDoc,
    collection,
    doc,
    getDoc,
    getDocs,
    limit as limitDocs,
    orderBy,
    query,
    serverTimestamp,
    startAfter,
    updateDoc,
    increment,
    runTransaction,
    setDoc,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';

import type { CommunityPost } from '../../domain/entities/community';
import type { CommunityRepository, CreatePostInput } from './communityRepository';
import { firebase } from '@packages/lib';

export class FirebaseCommunityRepository implements CommunityRepository {
    private readonly firestore = firebase.getFirebaseFirestore();
    private readonly legacyPostsRef = collection(this.firestore, 'posts');
    private readonly postsWorkoutRef = collection(this.firestore, 'posts_workout');
    private readonly postsQuestionRef = collection(this.firestore, 'posts_question');

    private buildId(type: CommunityPost['type'], docId: string) {
        return `${type}:${docId}`;
    }

    private parseId(postId: string): { type: CommunityPost['type'] | 'legacy'; docId: string } {
        const [prefix, ...rest] = postId.split(':');
        if (prefix === 'workout' || prefix === 'question') {
            return { type: prefix, docId: rest.join(':') };
        }
        if (prefix === 'legacy') {
            return { type: 'legacy', docId: rest.join(':') || postId };
        }
        return { type: 'legacy', docId: postId };
    }

    private async waitForAuthReady(timeoutMs: number) {
        const auth = firebase.getFirebaseAuth();
        if (auth.currentUser) return auth.currentUser;
        return await new Promise<ReturnType<typeof firebase.getFirebaseAuth>['currentUser']>((resolve) => {
            const timeout = setTimeout(() => {
                unsubscribe();
                resolve(auth.currentUser);
            }, timeoutMs);
            const unsubscribe = onAuthStateChanged(auth, () => {
                clearTimeout(timeout);
                unsubscribe();
                resolve(auth.currentUser);
            });
        });
    }

    private async ensureAuth() {
        try {
            const auth = firebase.getFirebaseAuth();
            if (!auth.currentUser) {
                // 부팅 직후/로그인 직후 currentUser가 아직 반영되지 않은 경우가 있어 잠깐 대기
                await this.waitForAuthReady(1500);
            }
            if (!auth.currentUser) {
                // 커뮤니티 쓰기 작업은 Firebase Auth 기반 권한을 전제로 함
                throw new Error('firebase-auth-missing');
            }
        } catch (error) {
            console.warn('[Community] Failed to ensure Firebase auth', error);
            throw error;
        }
    }

    async getPosts(limit: number, after?: string, sort: 'latest' | 'likes' | 'downloads' = 'latest'): Promise<CommunityPost[]> {
        const fetchLimit = Math.max(limit * 2, 50);

        let orderField = 'createdAt';
        if (sort === 'likes') orderField = 'likes';
        if (sort === 'downloads') orderField = 'downloads';

        // 게시글 "읽기"는 Firebase Auth 없이도 동작할 수 있어야 함 (게스트/로그인 전).
        // 권한이 필요한 경우는 Firestore rules에서 permission-denied로 떨어짐.
        const firebaseUid = (() => {
            try {
                return firebase.getFirebaseAuth().currentUser?.uid ?? null;
            } catch {
                return null;
            }
        })();
        let workoutSnap: Awaited<ReturnType<typeof getDocs>> | null = null;
        let questionSnap: Awaited<ReturnType<typeof getDocs>> | null = null;
        let legacySnap: Awaited<ReturnType<typeof getDocs>> | null = null;
        let workoutErr: any = null;
        let questionErr: any = null;
        let legacyErr: any = null;

        try {
            workoutSnap = await getDocs(query(this.postsWorkoutRef, orderBy(orderField, 'desc'), limitDocs(fetchLimit)));
        } catch (e: any) {
            workoutErr = e;
            console.warn('[Community] getPosts posts_workout failed', { code: e?.code, message: e?.message, firebaseUid });
        }
        try {
            questionSnap = await getDocs(query(this.postsQuestionRef, orderBy(orderField, 'desc'), limitDocs(fetchLimit)));
        } catch (e: any) {
            questionErr = e;
            console.warn('[Community] getPosts posts_question failed', { code: e?.code, message: e?.message, firebaseUid });
        }
        try {
            legacySnap = await getDocs(query(this.legacyPostsRef, orderBy(orderField, 'desc'), limitDocs(fetchLimit)));
        } catch (e: any) {
            legacyErr = e;
            console.warn('[Community] getPosts posts (legacy) failed', { code: e?.code, message: e?.message, firebaseUid });
        }

        const permissionDenied = [workoutErr, questionErr, legacyErr].some((e) => e?.code === 'permission-denied');
        if (permissionDenied) {
            throw new Error(
                `Firebase 권한 문제로 커뮤니티 게시글을 불러올 수 없습니다. (firebaseUid: ${firebaseUid ?? 'null'})\nFirestore rules에서 posts_workout/posts_question/posts 읽기 권한을 확인해주세요.`
            );
        }

        const workoutPosts =
            workoutSnap?.docs.map((docSnap) => this.mapDoc(this.buildId('workout', docSnap.id), docSnap.data(), 'workout')) ??
            [];
        const questionPosts =
            questionSnap?.docs.map((docSnap) => this.mapDoc(this.buildId('question', docSnap.id), docSnap.data(), 'question')) ??
            [];
        const legacyPosts =
            legacySnap?.docs.map((docSnap) => this.mapDoc(this.buildId('legacy', docSnap.id), docSnap.data())) ?? [];

        const merged = [...workoutPosts, ...questionPosts, ...legacyPosts].sort((a, b) => {
            if (sort === 'likes') return (b.likes ?? 0) - (a.likes ?? 0);
            if (sort === 'downloads') return (b.downloads ?? 0) - (a.downloads ?? 0);
            return (b.createdAt ?? 0) - (a.createdAt ?? 0);
        });

        if (after) {
            const index = merged.findIndex((post) => post.id === after);
            if (index >= 0) {
                return merged.slice(index + 1, index + 1 + limit);
            }
        }
        return merged.slice(0, limit);
    }

    async createPost(input: CreatePostInput): Promise<CommunityPost> {
        await this.ensureAuth();
        const createdAt = serverTimestamp();
        const author = {
            id: input.author.id,
            name: input.author.name,
            // Firestore는 undefined 값을 허용하지 않으므로 존재할 때만 추가
            ...(input.author.avatarUrl ? { avatarUrl: input.author.avatarUrl } : {}),
        };

        const payload: Record<string, any> = {
            type: input.type,
            title: input.title,
            content: input.content,
            author,
            createdAt,
            likes: 0,
            commentCount: 0,
            downloads: 0,
            ...(input.images ? { images: input.images } : {}),
            ...(input.workoutSessionId ? { workoutSessionId: input.workoutSessionId } : {}),
        };

        if (input.type === 'workout') {
            payload.difficulty = input.difficulty ?? null;
            payload.programId = input.programId;
            payload.programName = input.programName;
            payload.program = JSON.parse(JSON.stringify(input.program));
        }

        const targetRef = input.type === 'workout' ? this.postsWorkoutRef : this.postsQuestionRef;
        const docRef = await addDoc(targetRef, payload);
        const saved = await getDoc(docRef);
        return this.mapDoc(this.buildId(input.type, docRef.id), saved.data() ?? input, input.type);
    }

    private mapDoc(id: string, data: any, typeHint?: CommunityPost['type']): CommunityPost {
        const type = (data?.type ?? typeHint ?? 'question') as CommunityPost['type'];
        return {
            id,
            type,
            title: data?.title ?? data?.programName ?? '게시글',
            author: {
                id: data?.author?.id ?? 'unknown',
                name: data?.author?.name ?? '사용자',
                avatarUrl: data?.author?.avatarUrl,
            },
            content: data?.content ?? '',
            createdAt: this.toMillis(data?.createdAt),
            difficulty: data?.difficulty ?? null,
            likes: data?.likes ?? 0,
            commentCount: data?.commentCount ?? 0,
            downloads: data?.downloads ?? 0,
            images: data?.images ?? [],
            workoutSessionId: data?.workoutSessionId,
            programId: data?.programId,
            programName: data?.programName,
            program: data?.program,
        };
    }

    async incrementDownloads(postId: string): Promise<void> {
        await this.ensureAuth();
        const parsed = this.parseId(postId);
        const collectionRef =
            parsed.type === 'workout'
                ? this.postsWorkoutRef
                : parsed.type === 'question'
                    ? this.postsQuestionRef
                    : this.legacyPostsRef;
        try {
            await updateDoc(doc(collectionRef, parsed.docId), { downloads: increment(1) });
        } catch (error: any) {
            // permission-denied면 Firestore rules 문제일 가능성이 높음 (posts_* 업데이트 권한 필요)
            const code = error?.code;
            const firebaseUid = firebase.getFirebaseAuth().currentUser?.uid ?? null;
            const message =
                code === 'permission-denied'
                    ? `Firebase 권한 문제로 다운로드 수 업데이트가 거부되었습니다. (postId: ${postId}, type: ${parsed.type}, firebaseUid: ${firebaseUid ?? 'null'})\nFirestore rules에서 posts_workout/posts_question 문서의 downloads 업데이트를 허용해야 합니다.`
                    : `다운로드 수 업데이트에 실패했습니다. (code: ${code ?? 'unknown'}, postId: ${postId}, firebaseUid: ${firebaseUid ?? 'null'})\n${error?.message ?? ''}`.trim();
            const wrapped = new Error(message);
            (wrapped as any).cause = error;
            throw wrapped;
        }
    }

    async likePost(postId: string, userId: string): Promise<boolean> {
        await this.ensureAuth();
        const parsed = this.parseId(postId);
        const collectionRef =
            parsed.type === 'workout'
                ? this.postsWorkoutRef
                : parsed.type === 'question'
                    ? this.postsQuestionRef
                    : this.legacyPostsRef;
        const postRef = doc(collectionRef, parsed.docId);
        const userLikeRef = doc(this.firestore, 'users', userId, 'liked_posts', postId);

        let isLiked = false;

        try {
            await runTransaction(this.firestore, async (transaction) => {
                const likeDoc = await transaction.get(userLikeRef);
                if (likeDoc.exists()) {
                    // Unlike
                    transaction.delete(userLikeRef);
                    transaction.update(postRef, { likes: increment(-1) });
                    isLiked = false;
                } else {
                    // Like
                    transaction.set(userLikeRef, {
                        likedAt: serverTimestamp(),
                        postType: parsed.type,
                        realPostId: parsed.docId
                    });
                    transaction.update(postRef, { likes: increment(1) });
                    isLiked = true;
                }
            });
        } catch (e) {
            console.error('Like transaction failed', e);
            throw e;
        }

        return isLiked;
    }

    async getLikedPostIds(userId: string): Promise<string[]> {
        await this.ensureAuth();
        const userLikesRef = collection(this.firestore, 'users', userId, 'liked_posts');
        const snapshot = await getDocs(userLikesRef);
        return snapshot.docs.map((doc) => doc.id);
    }

    async reportPost(postId: string, reporterId: string, reason: string, additionalReason?: string): Promise<void> {
        await this.ensureAuth();

        const parsed = this.parseId(postId);
        const collectionRef =
            parsed.type === 'workout'
                ? this.postsWorkoutRef
                : parsed.type === 'question'
                    ? this.postsQuestionRef
                    : this.legacyPostsRef;
        const postRef = doc(collectionRef, parsed.docId);

        // 1. Save report record (Use specific ID to match security rules for spam prevention)
        const reportId = `${reporterId}_${postId}`;
        const reportRef = doc(this.firestore, 'reports', reportId);

        try {
            await setDoc(reportRef, {
                postId,
                reporterId,
                reason,
                additionalReason: additionalReason || null,
                createdAt: serverTimestamp(),
                status: 'pending' // pending -> reviewed -> processed
            });
        } catch (e) {
            console.error('[Community] setDoc on reports failed', e);
            throw e;
        }

        // 2. Increment reportCount on the post (hidden filter can use this)
        try {
            await updateDoc(postRef, { reportCount: increment(1) });
        } catch (e) {
            console.warn('[Community] updateDoc on post failed (might be expected if rule is strict)', e);
            // We don't throw here to ensure the report record remains even if count increment fails
        }
    }

    private toMillis(value: any) {
        if (!value) return Date.now();
        if (typeof value === 'number') return value;
        if (typeof value.toMillis === 'function') return value.toMillis();
        return Date.now();
    }
}

export const createFirebaseCommunityRepository = (): CommunityRepository => new FirebaseCommunityRepository();
