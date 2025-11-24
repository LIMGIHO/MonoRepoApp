import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import type { PublishedProgramDetail } from '../../../../domain/entities/sharedProgram';
import { communityStyles as styles } from '../communityStyles';

type Props = {
    visible: boolean;
    program: PublishedProgramDetail | null;
    onClose: () => void;
    onDownload: (programId: string) => void;
};

export const ProgramDetailModal: React.FC<Props> = ({ visible, program, onClose, onDownload }) => {
    if (!program) return null;

    const difficultyLabel = program.difficulty === 'beginner' ? '초급' : '고급';

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.modalOverlay}>
                <View style={styles.modalCard}>
                    <ScrollView contentContainerStyle={styles.modalScroll}>
                        <Text style={styles.modalTitle}>{program.title}</Text>
                        <Text style={styles.programMeta}>
                            {program.authorName} · {difficultyLabel}
                        </Text>
                        <Text style={styles.programMeta}>
                            {program.tags.map((tag) => `#${tag.label}`).join(' ')}
                        </Text>
                        <Text style={[styles.programTitle, { marginTop: 8 }]}>{program.description}</Text>
                        <Text style={styles.programMeta}>
                            다운로드 {program.downloads} · 게시일 {new Date(program.createdAt).toLocaleDateString()}
                        </Text>
                    </ScrollView>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
                        <Pressable style={[styles.secondaryButton, { flex: 1, marginRight: 8 }]} onPress={onClose}>
                            <Text style={styles.secondaryButtonText}>닫기</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.primaryButton, { flex: 1 }]}
                            onPress={() => {
                                onDownload(program.id);
                                onClose();
                            }}
                        >
                            <Text style={styles.primaryButtonText}>내 보관함에 담기</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
};
