import React, { useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { WorkoutProgram } from '../../../../domain/entities/program';
import { useCommunityFeedContext } from '../../../../application/contexts/CommunityFeedContext';

type Props = {
    onClose: () => void;
    onSuccess: () => void;
    programOptions: { label: string; value: string; program: WorkoutProgram }[];
};

export const CreatePostModal: React.FC<Props> = ({ onClose, onSuccess, programOptions }) => {
    const { createPost } = useCommunityFeedContext();
    const [content, setContent] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [showProgramPicker, setShowProgramPicker] = useState(false);
    const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);

    const handleSubmit = async () => {
        if (!content.trim()) {
            return;
        }
        Keyboard.dismiss();
        setSubmitting(true);
        try {
            const program = programOptions.find((p) => p.value === selectedProgramId);
            await createPost({
                content,
                programId: program?.value,
                programName: program?.label,
                program: program?.program,
            });
            onSuccess();
        } catch (error) {
            // Error handled in context
            setSubmitting(false);
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.title}>새 게시글 작성</Text>
                <Pressable onPress={onClose} hitSlop={10}>
                    <Text style={styles.closeText}>취소</Text>
                </Pressable>
            </View>
            <TextInput
                style={styles.input}
                placeholder="오늘의 운동 경험을 공유해보세요."
                placeholderTextColor="#6B7280"
                multiline
                autoFocus
                value={content}
                onChangeText={setContent}
                textAlignVertical="top"
            />
            <View style={styles.programPicker}>
                <Text style={styles.programLabel}>연결할 프로그램 (선택)</Text>
                <Pressable
                    style={styles.programSelector}
                    onPress={() => setShowProgramPicker((prev) => !prev)}
                >
                    <Text style={styles.programSelectorText}>
                        {selectedProgramId
                            ? programOptions.find((p) => p.value === selectedProgramId)?.label ?? '선택 안 함'
                            : '선택 안 함'}
                    </Text>
                    <Text style={styles.dropdownIcon}>{showProgramPicker ? '▲' : '▼'}</Text>
                </Pressable>
                {showProgramPicker && (
                    <View style={styles.programList}>
                        <Pressable
                            style={[styles.programOption, !selectedProgramId && styles.programOptionActive]}
                            onPress={() => {
                                setSelectedProgramId(null);
                                setShowProgramPicker(false);
                            }}
                        >
                            <Text style={styles.programOptionText}>선택 안 함</Text>
                        </Pressable>
                        {programOptions.map((option) => (
                            <Pressable
                                key={option.value}
                                style={[
                                    styles.programOption,
                                    selectedProgramId === option.value && styles.programOptionActive,
                                ]}
                                onPress={() => {
                                    setSelectedProgramId(option.value);
                                    setShowProgramPicker(false);
                                }}
                            >
                                <Text style={styles.programOptionText}>{option.label}</Text>
                            </Pressable>
                        ))}
                    </View>
                )}
            </View>
            <View style={styles.footer}>
                <Pressable
                    style={[styles.submitButton, (!content.trim() || submitting) && styles.submitButtonDisabled]}
                    onPress={handleSubmit}
                    disabled={!content.trim() || submitting}
                >
                    {submitting ? (
                        <ActivityIndicator color="#FFF" size="small" />
                    ) : (
                        <Text style={styles.submitButtonText}>게시하기</Text>
                    )}
                </Pressable>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 16,
        width: '100%',
        maxHeight: '80%',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        color: '#F9FAFB',
        fontSize: 18,
        fontWeight: '700',
    },
    closeText: {
        color: '#9CA3AF',
        fontSize: 14,
    },
    input: {
        color: '#F9FAFB',
        fontSize: 16,
        minHeight: 120,
        marginBottom: 16,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
    },
    programPicker: {
        marginBottom: 16,
        gap: 8,
    },
    programLabel: {
        color: '#9CA3AF',
        fontSize: 14,
    },
    programSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#374151',
    },
    programSelectorText: {
        color: '#F9FAFB',
        fontSize: 15,
    },
    dropdownIcon: {
        color: '#9CA3AF',
        fontSize: 12,
    },
    programList: {
        backgroundColor: '#0B1221',
        borderWidth: 1,
        borderColor: '#1F2937',
        borderRadius: 10,
        overflow: 'hidden',
    },
    programOption: {
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#111827',
    },
    programOptionActive: {
        backgroundColor: '#111827',
    },
    programOptionText: {
        color: '#E5E7EB',
        fontSize: 14,
    },
    submitButton: {
        backgroundColor: '#3B82F6',
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 80,
    },
    submitButtonDisabled: {
        backgroundColor: '#1F2937',
        opacity: 0.7,
    },
    submitButtonText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
    },
});
