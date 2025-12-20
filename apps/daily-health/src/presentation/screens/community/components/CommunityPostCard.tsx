import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import type { CommunityPost } from '../../../../domain/entities/community';
import { useProgramContext } from '../../../../application/contexts/ProgramContext';
import { useCommunityFeedContext } from '../../../../application/contexts/CommunityFeedContext';
import { Ionicons } from '@expo/vector-icons';
import { usePremiumContext } from '../../../../application/contexts/PremiumContext';
import { useNonPremiumRewarded } from '../../../../infrastructure/ads/useNonPremiumRewarded';
import { communityImportedProgramId } from '../../../../utils/communityImport';

const formatDisplayDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
};

type Props = {
    post: CommunityPost;
    onPress?: () => void;
    hideActions?: boolean;
};

export const CommunityPostCard: React.FC<Props> = ({ post, onPress, hideActions }) => {
    const { createProgram, programs } = useProgramContext();
    const { incrementDownloads, likePost } = useCommunityFeedContext();
    const { isActivePremium, loadingPremium } = usePremiumContext();
    const { showIfEligible: showRewarded } = useNonPremiumRewarded();
    const [importing, setImporting] = useState(false);
    const typeLabel = post.type === 'workout' ? '운동 게시' : '질문/요청';
    const difficultyLabel =
        post.difficulty === 'advanced' ? '고급' : post.difficulty === 'intermediate' ? '중급' : '초급';
    const showDifficulty = post.type === 'workout';
    const importedProgramId = useMemo(() => communityImportedProgramId(post.id), [post.id]);
    const alreadyImportedProgram = useMemo(() => programs.some((p) => p.id === importedProgramId), [importedProgramId, programs]);
    const shouldShowAd = post.type === 'workout' && !loadingPremium && !isActivePremium;

    const handleImportProgram = async () => {
        if (importing || alreadyImportedProgram) return;
        if (!post.program) return;
        setImporting(true);
        try {
            if (shouldShowAd) {
                const result = await showRewarded();
                if (!result.shown) {
                    throw new Error('광고를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
                }
                if (!result.earned) {
                    Alert.alert('가져오기 취소', '광고를 끝까지 시청해야 운동 프로그램을 가져올 수 있어요.');
                    return;
                }
            }
            createProgram({
                id: importedProgramId,
                name: `${post.program.name} by ${post.author.name}`,
                splitCount: post.program.splitCount,
                days: post.program.days,
                settings: post.program.settings,
            });
            incrementDownloads(post.id).catch((e) => console.warn('[CommunityPostCard] incrementDownloads failed', e));
            Alert.alert('프로그램 저장됨', '내 프로그램 목록에 추가되었습니다.');
        } catch (error) {
            const message = error instanceof Error ? error.message : '가져오기에 실패했습니다.';
            Alert.alert('가져오기 실패', message);
        } finally {
            setImporting(false);
        }
    };

    const body = (
        <View style={styles.container}>
            <View style={styles.header}>
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{post.author.name.slice(0, 1)}</Text>
                </View>
                <View style={styles.headerContent}>
                    <View style={styles.headerText}>
                        <Text style={styles.authorName} numberOfLines={1} ellipsizeMode="tail">
                            {post.author.name}
                        </Text>
                        <Text style={styles.date}>{formatDisplayDate(new Date(post.createdAt))}</Text>
                    </View>
                    <View
                        style={[
                            styles.typeBadge,
                            post.type === 'workout' ? styles.typeBadgeWorkout : styles.typeBadgeQuestion,
                        ]}
                    >
                        <Text
                            style={[
                                styles.typeBadgeText,
                                post.type === 'question' && styles.typeBadgeTextQuestion,
                            ]}
                        >
                            {typeLabel}
                        </Text>
                    </View>
                    {showDifficulty ? (
                        <View style={styles.difficultyBadge}>
                            <Text style={styles.difficultyBadgeText}>{difficultyLabel}</Text>
                        </View>
                    ) : null}
                </View>
            </View>
            <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
                {post.title}
            </Text>
            <Text style={styles.content} numberOfLines={2} ellipsizeMode="tail">
                {post.content}
            </Text>
            {hideActions ? null : (
                <View style={styles.footer}>
                    {post.programName && post.type === 'workout' ? (
                        <Pressable
                            style={[styles.programButton, (importing || alreadyImportedProgram) && { opacity: 0.6 }]}
                            onPress={handleImportProgram}
                            disabled={importing || alreadyImportedProgram}
                        >
                            <Text style={styles.programTag}>{post.programName}</Text>
                            <Text style={styles.programDownload}>
                                {alreadyImportedProgram ? '가져온 운동' : importing ? '가져오는 중...' : '가져오기'}
                            </Text>
                        </Pressable>
                    ) : null}
                    <Pressable
                        style={styles.likeButton}
                        onPress={() => likePost(post.id)}
                        hitSlop={8}
                    >
                        <Ionicons
                            name={post.isLikedByCurrentUser ? "heart" : "heart-outline"}
                            size={18}
                            color={post.isLikedByCurrentUser ? "#EF4444" : "#9CA3AF"}
                        />
                        <Text style={[styles.footerText, post.isLikedByCurrentUser && styles.likedText]}>
                            {post.likes}
                        </Text>
                    </Pressable>
                    <Text style={styles.footerText}>댓글 {post.commentCount}</Text>
                </View>
            )}
        </View>
    );

    if (onPress) {
        return (
            <Pressable onPress={onPress} style={{ marginBottom: 12 }}>
                {body}
            </Pressable>
        );
    }
    return body;
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#0F172A',
        borderRadius: 12,
        padding: 12,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    avatarText: {
        color: '#F9FAFB',
        fontSize: 14,
        fontWeight: '600',
    },
    headerText: {
        flex: 1,
    },
    headerContent: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    authorName: {
        color: '#F9FAFB',
        fontSize: 13,
        fontWeight: '600',
    },
    date: {
        color: '#9CA3AF',
        fontSize: 12,
        marginTop: 2,
    },
    title: {
        color: '#F9FAFB',
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 4,
    },
    content: {
        color: '#E5E7EB',
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 8,
    },
    footer: {
        flexDirection: 'row',
        gap: 12,
        flexWrap: 'wrap',
        alignItems: 'center',
    },
    footerText: {
        color: '#9CA3AF',
        fontSize: 13,
    },
    programButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#0F172A',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: '#1D4ED8',
    },
    programTag: {
        color: '#BFDBFE',
        fontSize: 12,
        fontWeight: '700',
    },
    programDownload: {
        color: '#93C5FD',
        fontSize: 12,
        fontWeight: '600',
    },
    typeBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
    },
    typeBadgeWorkout: {
        backgroundColor: 'rgba(59,130,246,0.12)',
        borderColor: '#2563EB',
    },
    typeBadgeQuestion: {
        backgroundColor: 'rgba(234,179,8,0.12)',
        borderColor: '#F59E0B',
    },
    typeBadgeText: {
        color: '#BFDBFE',
        fontSize: 12,
        fontWeight: '700',
    },
    typeBadgeTextQuestion: {
        color: '#FDE68A',
    },
    difficultyBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: '#374151',
    },
    difficultyBadgeText: {
        color: '#E5E7EB',
        fontSize: 12,
        fontWeight: '600',
    },
    likeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    likedText: {
        color: '#EF4444',
        fontWeight: '600',
    },
});
