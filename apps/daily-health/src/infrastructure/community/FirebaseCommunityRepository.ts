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
} from 'firebase/firestore';

import type { CommunityPost } from '../../domain/entities/community';
import type { CommunityRepository, CreatePostInput } from './communityRepository';
import { firebase } from '@packages/lib';

export class FirebaseCommunityRepository implements CommunityRepository {
    private readonly firestore = firebase.getFirebaseFirestore();
    private readonly postsRef = collection(this.firestore, 'posts');

    async getPosts(limit: number, after?: string): Promise<CommunityPost[]> {
        let q = query(this.postsRef, orderBy('createdAt', 'desc'), limitDocs(limit));

        if (after) {
            const cursorSnap = await getDoc(doc(this.postsRef, after));
            if (cursorSnap.exists()) {
                q = query(this.postsRef, orderBy('createdAt', 'desc'), startAfter(cursorSnap), limitDocs(limit));
            }
        }

        const snapshot = await getDocs(q);
        return snapshot.docs.map((docSnap) => this.mapDoc(docSnap.id, docSnap.data()));
    }

    async createPost(input: CreatePostInput): Promise<CommunityPost> {
        const createdAt = serverTimestamp();
        const author = {
            id: input.author.id,
            name: input.author.name,
            // Firestore는 undefined 값을 허용하지 않으므로 존재할 때만 추가
            ...(input.author.avatarUrl ? { avatarUrl: input.author.avatarUrl } : {}),
        };

        const program = input.program ? JSON.parse(JSON.stringify(input.program)) : undefined;

        const docRef = await addDoc(this.postsRef, {
            ...input,
            author,
            program,
            createdAt,
            likes: 0,
            commentCount: 0,
        });

        const saved = await getDoc(docRef);
        return this.mapDoc(docRef.id, saved.data() ?? input);
    }

    private mapDoc(id: string, data: any): CommunityPost {
        return {
            id,
            author: {
                id: data?.author?.id ?? 'unknown',
                name: data?.author?.name ?? '사용자',
                avatarUrl: data?.author?.avatarUrl,
            },
            content: data?.content ?? '',
            createdAt: this.toMillis(data?.createdAt),
            likes: data?.likes ?? 0,
            commentCount: data?.commentCount ?? 0,
            images: data?.images ?? [],
            workoutSessionId: data?.workoutSessionId,
            programId: data?.programId,
            programName: data?.programName,
            program: data?.program,
        };
    }

    private toMillis(value: any) {
        if (!value) return Date.now();
        if (typeof value === 'number') return value;
        if (typeof value.toMillis === 'function') return value.toMillis();
        return Date.now();
    }
}

export const createFirebaseCommunityRepository = (): CommunityRepository => new FirebaseCommunityRepository();
