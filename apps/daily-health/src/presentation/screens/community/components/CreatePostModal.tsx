import React, { useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { CommunityPostType } from '../../../../domain/entities/community';
import type { WorkoutProgram } from '../../../../domain/entities/program';
import { useCommunityFeedContext, type CreatePostPayload } from '../../../../application/contexts/CommunityFeedContext';
import { usePremiumContext } from '../../../../application/contexts/PremiumContext';
import { useNonPremiumInterstitial } from '../../../../infrastructure/ads/useNonPremiumInterstitial';

type Props = {
    onClose: () => void;
    onSuccess: () => void;
    programOptions: { label: string; value: string; program: WorkoutProgram }[];
    initialType?: CommunityPostType;
    initialProgramId?: string;
};

export const CreatePostModal: React.FC<Props> = ({ onClose, onSuccess, programOptions, initialType = 'workout', initialProgramId }) => {
    const { createPost } = useCommunityFeedContext();
    const { isActivePremium, loadingPremium } = usePremiumContext();
    const { showIfEligible: showInterstitial } = useNonPremiumInterstitial();
    const [postType, setPostType] = useState<CommunityPostType>(initialType);
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
    const [submitting, setSubmitting] = useState(false);
    const [programPickerVisible, setProgramPickerVisible] = useState(false);
    const [selectedProgramId, setSelectedProgramId] = useState<string | null>(initialProgramId ?? null);
    const [error, setError] = useState<string | null>(null);

    const isWorkoutPost = postType === 'workout';
    const selectedProgram = programOptions.find((p) => p.value === selectedProgramId) ?? null;

    const submitPayload = async (payload: CreatePostPayload) => {
        setError(null);
        Keyboard.dismiss();
        setSubmitting(true);
        try {
            if (payload.type === 'question' && !loadingPremium && !isActivePremium) {
                await showInterstitial();
            }
            await createPost(payload);
            onSuccess();
        } catch (error) {
            setError('게시에 실패했어요. 잠시 후 다시 시도해주세요.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmit = async () => {
        const trimmedTitle = title.trim();
        const trimmedContent = content.trim();

        if (!trimmedTitle || !trimmedContent) {
            setError('제목과 내용을 모두 입력해주세요.');
            return;
        }
        if (isWorkoutPost && !selectedProgram) {
            setError('운동 게시글에는 프로그램을 첨부해야 합니다.');
            return;
        }
        const payload: CreatePostPayload =
            isWorkoutPost && selectedProgram
                ? {
                    type: 'workout',
                    title: trimmedTitle,
                    content: trimmedContent,
                    difficulty,
                    programId: selectedProgram.value,
                    programName: selectedProgram.label,
                    program: selectedProgram.program,
                }
                : {
                    type: 'question',
                    title: trimmedTitle,
                    content: trimmedContent,
                };

        if (payload.type === 'question') {
            const needsAd = !loadingPremium && !isActivePremium;
            Alert.alert(
                '게시 확인',
                needsAd ? '무료 사용자는 게시 전에 광고가 표시됩니다. 계속할까요?' : '게시할까요?',
                [
                    { text: '취소', style: 'cancel' },
                    {
                        text: '확인',
                        onPress: () => {
                            void submitPayload(payload);
                        },
                    },
                ]
            );
            return;
        }

        await submitPayload(payload);
    };

    const canSubmit =
        Boolean(title.trim() && content.trim() && (!isWorkoutPost || selectedProgram) && !submitting);
    const titlePlaceholder = isWorkoutPost ? '운동 게시글 제목 (필수)' : '무엇을 궁금해하시나요?';
    const contentPlaceholder = isWorkoutPost
        ? '운동 경험과 공유하고 싶은 내용을 작성해주세요.'
        : '궁금한 점이나 필요한 도움을 자세히 적어주세요.';

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.title}>새 게시글 작성</Text>
                <Pressable onPress={onClose} hitSlop={10}>
                    <Text style={styles.closeText}>취소</Text>
                </Pressable>
            </View>
            <ScrollView
                style={styles.body}
                contentContainerStyle={styles.bodyContent}
                keyboardShouldPersistTaps="handled"
            >
                <View style={styles.typeToggle}>
                    <Pressable
                        style={[styles.typeOption, postType === 'workout' && styles.typeOptionActive]}
                        onPress={() => {
                            setPostType('workout');
                            setError(null);
                        }}
                    >
                        <Text style={[styles.typeOptionText, postType === 'workout' && styles.typeOptionTextActive]}>
                            운동 게시
                        </Text>
                    </Pressable>
                    <Pressable
                        style={[styles.typeOption, postType === 'question' && styles.typeOptionActive]}
                        onPress={() => {
                            setPostType('question');
                            setSelectedProgramId(null);
                            setProgramPickerVisible(false);
                            setError(null);
                        }}
                    >
                        <Text style={[styles.typeOptionText, postType === 'question' && styles.typeOptionTextActive]}>
                            질문/요청
                        </Text>
                    </Pressable>
                </View>
                <TextInput
                    style={styles.input}
                    placeholder={titlePlaceholder}
                    placeholderTextColor="#6B7280"
                    value={title}
                    onChangeText={setTitle}
                    autoCorrect={false}
                    autoCapitalize="none"
                    returnKeyType="next"
                    autoFocus
                />
                <TextInput
                    style={[styles.input, styles.textarea]}
                    placeholder={contentPlaceholder}
                    placeholderTextColor="#6B7280"
                    multiline
                    value={content}
                    onChangeText={setContent}
                    textAlignVertical="top"
                />
                {isWorkoutPost ? (
                    <View style={styles.difficultyRow}>
                        {(['beginner', 'intermediate', 'advanced'] as const).map((level) => {
                            const label = level === 'beginner' ? '초급' : level === 'intermediate' ? '중급' : '고급';
                            const active = difficulty === level;
                            return (
                                <Pressable
                                    key={level}
                                    style={[styles.difficultyChip, active && styles.difficultyChipActive]}
                                    onPress={() => setDifficulty(level)}
                                >
                                    <Text style={[styles.difficultyChipText, active && styles.difficultyChipTextActive]}>
                                        {label}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                ) : null}
                {isWorkoutPost ? (
                    <View style={styles.programPicker}>
                        <Text style={styles.programLabel}>연결할 프로그램 (필수)</Text>
                        <Pressable
                            style={styles.programSelector}
                            onPress={() => setProgramPickerVisible(true)}
                        >
                            <Text style={styles.programSelectorText}>
                                {selectedProgram ? selectedProgram.label : '선택 안 함'}
                            </Text>
                            <Text style={styles.dropdownIcon}>▼</Text>
                        </Pressable>
                    </View>
                ) : null}
                {error ? <Text style={styles.errorText}>{error}</Text> : null}
            </ScrollView>
            <View style={styles.footer}>
                <Pressable
                    style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
                    onPress={handleSubmit}
                    disabled={!canSubmit}
                >
                    {submitting ? (
                        <ActivityIndicator color="#FFF" size="small" />
                    ) : (
                        <Text style={styles.submitButtonText}>게시하기</Text>
                    )}
                </Pressable>
            </View>

            <Modal
                visible={programPickerVisible && isWorkoutPost}
                transparent
                animationType="fade"
                onRequestClose={() => setProgramPickerVisible(false)}
            >
                <View style={styles.pickerOverlay}>
                    <Pressable style={styles.pickerBackdrop} onPress={() => setProgramPickerVisible(false)} />
                    <View style={styles.pickerCard}>
                        <Text style={styles.pickerTitle}>프로그램 선택</Text>
                        <ScrollView style={styles.pickerList} keyboardShouldPersistTaps="handled">
                            <Pressable
                                style={[styles.programOption, !selectedProgramId && styles.programOptionActive]}
                                onPress={() => {
                                    setSelectedProgramId(null);
                                    setProgramPickerVisible(false);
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
                                        setProgramPickerVisible(false);
                                    }}
                                >
                                    <Text style={styles.programOptionText}>{option.label}</Text>
                                </Pressable>
                            ))}
                        </ScrollView>
                        <Pressable style={styles.pickerClose} onPress={() => setProgramPickerVisible(false)}>
                            <Text style={styles.pickerCloseText}>닫기</Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 16,
        width: '100%',
        maxHeight: '98%',
    },
    body: {
        marginBottom: 12,
    },
    bodyContent: {
        paddingBottom: 8,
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
    typeToggle: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 12,
    },
    typeOption: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#1F2937',
        backgroundColor: '#0B1221',
        alignItems: 'center',
    },
    typeOptionActive: {
        backgroundColor: 'rgba(59,130,246,0.1)',
        borderColor: '#3B82F6',
    },
    typeOptionText: {
        color: '#9CA3AF',
        fontSize: 14,
        fontWeight: '600',
    },
    typeOptionTextActive: {
        color: '#BFDBFE',
    },
    difficultyRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    difficultyChip: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#1F2937',
        alignItems: 'center',
        backgroundColor: '#0B1221',
    },
    difficultyChipActive: {
        borderColor: '#3B82F6',
        backgroundColor: 'rgba(59,130,246,0.12)',
    },
    difficultyChipText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '600',
    },
    difficultyChipTextActive: {
        color: '#BFDBFE',
    },
    input: {
        color: '#F9FAFB',
        fontSize: 16,
        marginBottom: 12,
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderRadius: 10,
        backgroundColor: '#0B1221',
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    textarea: {
        minHeight: 120,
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
    pickerOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    pickerBackdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    pickerCard: {
        width: '100%',
        maxWidth: 420,
        maxHeight: '80%',
        backgroundColor: '#0B1220',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        padding: 16,
    },
    pickerTitle: {
        color: '#F9FAFB',
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 12,
    },
    pickerList: {
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#1F2937',
        backgroundColor: '#0B1221',
        overflow: 'hidden',
        marginBottom: 12,
    },
    pickerClose: {
        alignSelf: 'flex-end',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#1F2937',
        backgroundColor: '#111827',
    },
    pickerCloseText: {
        color: '#E5E7EB',
        fontSize: 13,
        fontWeight: '700',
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
    errorText: {
        color: '#FCA5A5',
        marginBottom: 8,
        fontSize: 13,
    },
});
