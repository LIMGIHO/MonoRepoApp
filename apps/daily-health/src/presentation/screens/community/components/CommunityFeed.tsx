import React, { useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { useCommunityFeedContext } from '../../../../application/contexts/CommunityFeedContext';
import { CommunityPostCard } from './CommunityPostCard';

type Props = {
    searchQuery?: string;
};

export const CommunityFeed: React.FC<Props> = ({ searchQuery }) => {
    const { posts, loading, refreshing, refresh, loadMore } = useCommunityFeedContext();
    const filtered = useMemo(() => {
        const q = (searchQuery ?? '').trim().toLowerCase();
        if (!q) return posts;
        return posts.filter((p) => p.content.toLowerCase().includes(q) || p.author.name.toLowerCase().includes(q));
    }, [posts, searchQuery]);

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
            renderItem={({ item }) => <CommunityPostCard post={item} />}
            contentContainerStyle={styles.listContent}
            onRefresh={refresh}
            refreshing={refreshing}
            onEndReached={loadMore}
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
