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
} from 'firebase/firestore';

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

    private async ensureAuth() {
        try {
            const auth = firebase.getFirebaseAuth();
            if (!auth.currentUser) {
                // 익명 인증이 막혀있으면 바로 반환하여 불필요한 경고를 줄임
                await firebase.firebaseSignInAnonymously().catch((err: any) => {
                    if (err?.code === 'auth/admin-restricted-operation') {
                        return;
                    }
                    throw err;
                });
            }
        } catch (error) {
            console.warn('[Community] Failed to ensure Firebase auth', error);
        }
    }

    async getPosts(limit: number, after?: string): Promise<CommunityPost[]> {
        await this.ensureAuth();
        const fetchLimit = Math.max(limit * 2, 50);

        const [workoutSnap, questionSnap, legacySnap] = await Promise.all([
            getDocs(query(this.postsWorkoutRef, orderBy('createdAt', 'desc'), limitDocs(fetchLimit))).catch(() => null),
            getDocs(query(this.postsQuestionRef, orderBy('createdAt', 'desc'), limitDocs(fetchLimit))).catch(() => null),
            getDocs(query(this.legacyPostsRef, orderBy('createdAt', 'desc'), limitDocs(fetchLimit))).catch(() => null),
        ]);

        const workoutPosts =
            workoutSnap?.docs.map((docSnap) => this.mapDoc(this.buildId('workout', docSnap.id), docSnap.data(), 'workout')) ??
            [];
        const questionPosts =
            questionSnap?.docs.map((docSnap) => this.mapDoc(this.buildId('question', docSnap.id), docSnap.data(), 'question')) ??
            [];
        const legacyPosts =
            legacySnap?.docs.map((docSnap) => this.mapDoc(this.buildId('legacy', docSnap.id), docSnap.data())) ?? [];

        const merged = [...workoutPosts, ...questionPosts, ...legacyPosts].sort(
            (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
        );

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
        await updateDoc(doc(collectionRef, parsed.docId), { downloads: increment(1) }).catch(() => { });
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

    private toMillis(value: any) {
        if (!value) return Date.now();
        if (typeof value === 'number') return value;
        if (typeof value.toMillis === 'function') return value.toMillis();
        return Date.now();
    }
}

export const createFirebaseCommunityRepository = (): CommunityRepository => new FirebaseCommunityRepository();
