import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import type { CommunityPost } from '../../../../domain/entities/community';
import { useProgramContext } from '../../../../application/contexts/ProgramContext';
import { useCommunityFeedContext } from '../../../../application/contexts/CommunityFeedContext';
import { Ionicons } from '@expo/vector-icons';
import { usePremiumContext } from '../../../../application/contexts/PremiumContext';
import { useNonPremiumRewarded } from '../../../../infrastructure/ads/useNonPremiumRewarded';
import { communityImportedProgramId } from '../../../../utils/communityImport';
import { useAuthContext } from '../../../../application/contexts/AuthContext';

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
    const { incrementDownloads, likePost, blockedUserIds, reportedPostIds, blockUser, unblockUser, reportPost, removeReportedPostLocally } = useCommunityFeedContext();
    const { user } = useAuthContext();
    const { isActivePremium, loadingPremium } = usePremiumContext();
    const { showIfEligible: showRewarded } = useNonPremiumRewarded();

    const [importing, setImporting] = useState(false);
    const [revealBlinded, setRevealBlinded] = useState(false);

    const typeLabel = post.type === 'workout' ? '운동 게시' : '질문/요청';
    const difficultyLabel =
        post.difficulty === 'advanced' ? '고급' : post.difficulty === 'intermediate' ? '중급' : '초급';
    const showDifficulty = post.type === 'workout';
    const importedProgramId = useMemo(() => communityImportedProgramId(post.id), [post.id]);
    const alreadyImportedProgram = useMemo(() => programs.some((p) => p.id === importedProgramId), [importedProgramId, programs]);
    const shouldShowAd = post.type === 'workout' && !loadingPremium && !isActivePremium;

    const displayDownloads = post.downloads ?? 0;
    const displayLikes = post.likes ?? 0;
    const isPostAuthorMe = user?.id === post.author.id;
    const isUserBlocked = blockedUserIds.has(post.author.id);
    const isPostReported = reportedPostIds.has(post.id);
    const isBlinded = isUserBlocked || isPostReported;

    // 신고/차단 상태가 변경되면 '내용 보기' 상태를 초기화
    useEffect(() => {
        if (isBlinded) {
            setRevealBlinded(false);
        }
    }, [isBlinded]);

    const handleMorePress = () => {
        if (isPostAuthorMe) return;

        const options = [
            { text: '취소', style: 'cancel' as const },
        ];

        if (isPostReported) {
            options.push({
                text: '신고 취소 (로컬에서 보임)',
                onPress: () => removeReportedPostLocally(post.id)
            } as any);
        } else {
            options.push({
                text: '신고하기',
                onPress: () => {
                    Alert.alert(
                        '신고 사유 선택',
                        '신고하시는 사유를 선택해주세요.',
                        [
                            { text: '스팸/홍보', onPress: () => reportPost(post.id, post.author.id, 'spam', undefined, post.author.name) },
                            { text: '부적절한 콘텐츠', onPress: () => reportPost(post.id, post.author.id, 'inappropriate', undefined, post.author.name) },
                            { text: '욕설/비하', onPress: () => reportPost(post.id, post.author.id, 'abuse', undefined, post.author.name) },
                            {
                                text: '기타', onPress: () => {
                                    Alert.prompt('신고 사유', '상세 사유를 입력해주세요.', (text) => {
                                        if (text) reportPost(post.id, post.author.id, 'other', text, post.author.name);
                                    });
                                }
                            },
                            { text: '취소', style: 'cancel' }
                        ]
                    );
                }
            } as any);
        }

        if (isUserBlocked) {
            options.push({
                text: '이 사용자 차단 해제',
                onPress: () => unblockUser(post.author.id)
            } as any);
        } else {
            options.push({
                text: '이 사용자 차단하기',
                style: 'destructive' as const,
                onPress: () => {
                    Alert.alert(
                        '사용자 차단',
                        `'${post.author.name}' 사용자를 차단하시겠습니까? 이후 이 사용자의 모든 게시글이 블라인드 처리됩니다.`,
                        [
                            { text: '취소', style: 'cancel' },
                            { text: '차단', style: 'destructive', onPress: () => blockUser(post.author.id, post.author.name) }
                        ]
                    );
                }
            } as any);
        }

        Alert.alert('게시글 관리', '이 게시글이나 사용자에 대해 조치를 취하시겠습니까?', options as any);
    };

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
                    console.warn('[Ads] Community import rewarded not earned', result);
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
            {isBlinded && !revealBlinded ? (
                <View style={styles.blindedContainer}>
                    <Ionicons name="eye-off-outline" size={24} color="#9CA3AF" style={{ marginBottom: 8 }} />
                    <Text style={styles.blindedText}>
                        {isUserBlocked ? '차단한 사용자의 게시글입니다.' : '신고한 게시글입니다.'}
                    </Text>
                    <View style={styles.blindedActions}>
                        <Pressable style={styles.blindedButton} onPress={() => setRevealBlinded(true)}>
                            <Text style={styles.blindedButtonText}>내용 보기</Text>
                        </Pressable>
                        {!isPostAuthorMe && (
                            <Pressable style={[styles.blindedButton, { borderLeftWidth: 1, borderLeftColor: '#334155' }]} onPress={handleMorePress}>
                                <Text style={styles.blindedButtonText}>신고/차단 관리</Text>
                            </Pressable>
                        )}
                    </View>
                </View>
            ) : (
                <>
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
                            {!isPostAuthorMe && (
                                <Pressable onPress={handleMorePress} style={styles.moreButton} hitSlop={12}>
                                    <Ionicons name="flag-outline" size={18} color="#9CA3AF" />
                                </Pressable>
                            )}
                        </View>
                    </View>
                    <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
                        {post.title}
                    </Text>
                    <Text style={styles.content} numberOfLines={revealBlinded ? undefined : 2} ellipsizeMode="tail">
                        {post.content}
                    </Text>
                    {hideActions ? (
                        <View style={styles.statsRow}>
                            <View style={styles.statsItem}>
                                <Ionicons
                                    name={post.isLikedByCurrentUser ? 'heart' : 'heart-outline'}
                                    size={16}
                                    color={post.isLikedByCurrentUser ? '#EF4444' : '#9CA3AF'}
                                />
                                <Text style={[styles.statsText, post.isLikedByCurrentUser && { color: '#EF4444' }]}>
                                    {displayLikes}
                                </Text>
                            </View>
                            {post.type === 'workout' && (
                                <View style={styles.statsItem}>
                                    <Ionicons name="download-outline" size={16} color="#9CA3AF" />
                                    <Text style={styles.statsText}>{displayDownloads}</Text>
                                </View>
                            )}
                            <View style={styles.statsItem}>
                                <Ionicons name="chatbubble-outline" size={15} color="#9CA3AF" />
                                <Text style={styles.statsText}>{post.commentCount}</Text>
                            </View>
                        </View>
                    ) : (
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
                            <Pressable style={styles.likeButton} onPress={() => likePost(post.id)} hitSlop={8}>
                                <Ionicons
                                    name={post.isLikedByCurrentUser ? 'heart' : 'heart-outline'}
                                    size={18}
                                    color={post.isLikedByCurrentUser ? '#EF4444' : '#9CA3AF'}
                                />
                                <Text style={[styles.footerText, post.isLikedByCurrentUser && styles.likedText]}>
                                    {displayLikes}
                                </Text>
                            </Pressable>
                            {post.type === 'workout' && (
                                <View style={styles.likeButton}>
                                    <Ionicons name="download-outline" size={18} color="#9CA3AF" />
                                    <Text style={styles.footerText}>{displayDownloads}</Text>
                                </View>
                            )}
                            <Text style={styles.footerText}>댓글 {post.commentCount}</Text>
                        </View>
                    )}
                </>
            )}
        </View>
    );

    if (onPress) {
        return (
            <Pressable onPress={isBlinded && !revealBlinded ? undefined : onPress} style={{ marginBottom: 12 }}>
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
    statsRow: {
        flexDirection: 'row',
        gap: 14,
        alignItems: 'center',
        marginTop: 2,
    },
    statsItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    statsText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '600',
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
    moreButton: {
        padding: 4,
    },
    blindedContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        backgroundColor: '#1E293B',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#334155',
        borderStyle: 'dashed',
    },
    blindedText: {
        color: '#9CA3AF',
        fontSize: 13,
        marginBottom: 12,
        fontWeight: '500',
    },
    blindedActions: {
        flexDirection: 'row',
        borderTopWidth: 1,
        borderTopColor: '#334155',
        width: '100%',
    },
    blindedButton: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    blindedButtonText: {
        color: '#3B82F6',
        fontSize: 13,
        fontWeight: '600',
    },
});
