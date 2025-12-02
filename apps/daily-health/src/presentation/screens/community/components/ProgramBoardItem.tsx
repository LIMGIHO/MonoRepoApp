import React from 'react';
import { Pressable, Text, View } from 'react-native';

import type { PublishedProgramSummary } from '../../../../domain/entities/sharedProgram';
import { communityStyles as styles } from '../communityStyles';

type Props = {
    item: PublishedProgramSummary;
    onPress: () => void;
    onLike: () => void;
};

export const ProgramBoardItem: React.FC<Props> = ({ item, onPress, onLike }) => {
    const difficultyLabel = item.difficulty === 'beginner' ? '초급' : '고급';

    return (
        <Pressable style={styles.boardCard} onPress={onPress}>
            <View style={styles.boardCardHeader}>
                <Text style={styles.boardTitle}>{item.title}</Text>
                <View style={styles.boardBadgeRow}>
                    <Text style={styles.boardDifficulty}>{difficultyLabel}</Text>
                </View>
            </View>
            <Text style={styles.boardMeta}>
                {item.authorName} · {item.tags.map((tag) => `#${tag.label}`).join(' ')}
            </Text>
            <View style={styles.boardStatsRow}>
                <Text style={styles.boardStat}>📥 {item.downloads}</Text>
                <Pressable onPress={(e) => { e.stopPropagation(); onLike(); }} hitSlop={8}>
                    <Text style={styles.boardStat}>❤️ {item.likes}</Text>
                </Pressable>
                <Text style={styles.boardStat}>📅 {new Date(item.createdAt).toLocaleDateString()}</Text>
            </View>
        </Pressable>
    );
};
