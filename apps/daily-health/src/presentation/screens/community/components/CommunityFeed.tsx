import React, { useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import type { CommunityPost } from '../../../../domain/entities/community';
import { useCommunityFeedContext } from '../../../../application/contexts/CommunityFeedContext';
import { CommunityPostCard } from './CommunityPostCard';

type Props = {
    searchQuery?: string;
    category?: CommunityPost['type'];
    difficulty?: 'all' | CommunityPost['difficulty'];
    onSelectPost?: (postId: string) => void;
};

export const CommunityFeed: React.FC<Props> = ({ searchQuery, onSelectPost, category, difficulty = 'all' }) => {
    const { posts, loading, refreshing, refresh, loadMore, sortOption } = useCommunityFeedContext();
    const blacklistNames = useMemo(() => ['5x5 베이식 프로그램', 'StrongLifts 5x5'], []);
    const filtered = useMemo(() => {
        const q = (searchQuery ?? '').trim().toLowerCase();
        const source = posts.filter(
            (p) => !(p.program?.isDefault ?? false) && !blacklistNames.includes(p.programName ?? '')
        );
        const byCategory = category ? source.filter((p) => p.type === category) : source;
        const byDifficulty =
            difficulty === 'all'
                ? byCategory
                : byCategory.filter((p) =>
                    p.type !== 'workout' ? true : (p.difficulty ?? 'beginner') === difficulty
                );

        const final = (() => {
            if (!q) return byDifficulty;
            return byDifficulty.filter(
                (p) =>
                    p.title.toLowerCase().includes(q) ||
                    p.content.toLowerCase().includes(q) ||
                    p.author.name.toLowerCase().includes(q)
            );
        })();

        if (sortOption === 'likes' || sortOption === 'downloads') {
            return final.slice(0, 5);
        }
        return final;
    }, [blacklistNames, category, difficulty, posts, searchQuery, sortOption]);

    if (loading && posts.length === 0) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator color="#3B82F6" />
            </View>
        );
    }

    return (
        <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
                <CommunityPostCard
                    post={item}
                    onPress={() => onSelectPost?.(item.id)}
                    hideActions
                />
            )}
            contentContainerStyle={styles.listContent}
            onRefresh={refresh}
            refreshing={refreshing}
            onEndReached={sortOption === 'latest' ? loadMore : undefined}
            onEndReachedThreshold={0.5}
            ListEmptyComponent={
                <View style={styles.emptyContainer}>
                    <Text style={styles.emptyText}>아직 게시글이 없어요.</Text>
                </View>
            }
        />
    );
};

const styles = StyleSheet.create({
    loadingContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    listContent: {
        padding: 16,
        paddingBottom: 100, // Space for FAB
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
    },
    emptyText: {
        color: '#9CA3AF',
        fontSize: 14,
    },
});
