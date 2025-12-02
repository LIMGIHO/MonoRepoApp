import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import type { CommunityPost } from '../../../../domain/entities/community';
import { useProgramContext } from '../../../../application/contexts/ProgramContext';

const formatDisplayDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

type Props = {
    post: CommunityPost;
};

export const CommunityPostCard: React.FC<Props> = ({ post }) => {
    const { createProgram } = useProgramContext();

    const handleImportProgram = () => {
        if (!post.program) return;
        // 새 ID로 저장해 로컬 프로그램을 생성한다.
        createProgram({
            id: undefined,
            name: post.program.name,
            splitCount: post.program.splitCount,
            days: post.program.days,
            settings: post.program.settings,
        });
        Alert.alert('프로그램 저장됨', '내 프로그램 목록에 추가되었습니다.');
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{post.author.name.slice(0, 1)}</Text>
                </View>
                <View style={styles.headerText}>
                    <Text style={styles.authorName}>{post.author.name}</Text>
                    <Text style={styles.date}>{formatDisplayDate(new Date(post.createdAt))}</Text>
                </View>
            </View>
            <Text style={styles.content}>{post.content}</Text>
            <View style={styles.footer}>
                {post.programName ? (
                    <Pressable style={styles.programButton} onPress={handleImportProgram}>
                        <Text style={styles.programTag}>{post.programName}</Text>
                        <Text style={styles.programDownload}>가져오기</Text>
                    </Pressable>
                ) : null}
                <Text style={styles.footerText}>좋아요 {post.likes}</Text>
                <Text style={styles.footerText}>댓글 {post.commentCount}</Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#0F172A',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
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
    authorName: {
        color: '#F9FAFB',
        fontSize: 14,
        fontWeight: '600',
    },
    date: {
        color: '#9CA3AF',
        fontSize: 12,
        marginTop: 2,
    },
    content: {
        color: '#E5E7EB',
        fontSize: 15,
        lineHeight: 22,
        marginBottom: 12,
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
});
