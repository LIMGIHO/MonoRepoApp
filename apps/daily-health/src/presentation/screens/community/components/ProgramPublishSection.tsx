import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import type { ProgramDifficulty, ProgramVisibility } from '../../../../domain/entities/sharedProgram';
import { usePublishProgramForm } from '../hooks/usePublishProgramForm';
import { communityStyles as styles } from '../communityStyles';

const difficultyOptions: Array<{ label: string; value: ProgramDifficulty }> = [
  { label: '초급', value: 'beginner' },
  { label: '중급', value: 'intermediate' },
  { label: '고급', value: 'advanced' },
];

const visibilityOptions: Array<{ label: string; value: ProgramVisibility }> = [
  { label: '전체 공개', value: 'public' },
  { label: '링크 공유', value: 'link' },
];

type Props = {
  programOptions: Array<{ label: string; value: string }>;
  variant?: 'inline' | 'modal';
  onClose?: () => void;
  onPublish: (payload: {
    programId: string;
    title: string;
    description: string;
    tags: string[];
    difficulty: ProgramDifficulty;
    visibility: ProgramVisibility;
    language: string;
  }) => Promise<void>;
};

export const ProgramPublishSection: React.FC<Props> = ({ programOptions, variant = 'inline', onClose, onPublish }) => {
  const { form, setForm, publishing, setPublishing, selectedProgramName } = usePublishProgramForm(programOptions, {
    difficulty: difficultyOptions[0]?.value ?? 'beginner',
    visibility: visibilityOptions[0]?.value ?? 'public',
  });
  const [pickerVisible, setPickerVisible] = useState(false);

  const handleSubmit = async () => {
    if (!form.programId || publishing) {
      return;
    }
    setPublishing(true);
    const tags = form.tagsInput
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);
    await onPublish({
      programId: form.programId,
      title: form.title || '게시 프로그램',
      description: form.description || '설명을 곧 입력할 예정입니다.',
      tags,
      difficulty: form.difficulty,
      visibility: form.visibility,
      language: form.language,
    });
    setPublishing(false);
  };

  const containerStyle = variant === 'modal' ? styles.sectionCardModal : styles.sectionCard;

  if (programOptions.length === 0) {
    return (
      <View style={containerStyle}>
        <Text style={styles.sectionEyebrow}>내 프로그램 게시</Text>
        <Text style={styles.sectionTitle}>커뮤니티에 루틴을 공유하세요</Text>
        <Text style={styles.emptyHint}>먼저 홈 탭에서 프로그램을 하나 이상 만들어 주세요.</Text>
        {onClose ? (
          <Pressable style={styles.modalClose} onPress={onClose}>
            <Text style={styles.modalCloseLabel}>닫기</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={containerStyle}>
      {onClose ? (
        <Pressable style={styles.modalCloseCorner} onPress={onClose}>
          <Text style={styles.modalCloseCornerLabel}>✕</Text>
        </Pressable>
      ) : null}
      <Text style={styles.sectionEyebrow}>내 프로그램 게시</Text>
      <Text style={styles.sectionTitle}>커뮤니티에 루틴을 공유하세요</Text>
      <View style={styles.formRow}>
        <Text style={styles.formLabel}>게시할 프로그램</Text>
        <Pressable style={styles.selectorButton} onPress={() => setPickerVisible(true)}>
          <Text style={styles.selectorButtonLabel}>{selectedProgramName}</Text>
          <Text style={styles.selectorButtonHint}>전체 보기</Text>
        </Pressable>
      </View>
      <Text style={styles.formLabel}>제목</Text>
      <TextInput
        style={styles.input}
        placeholder="예) 4주 상체 하체 루틴"
        placeholderTextColor="#6B7280"
        value={form.title}
        onChangeText={(text) => setForm((prev) => ({ ...prev, title: text }))}
      />
      <Text style={styles.formLabel}>설명</Text>
      <TextInput
        style={[styles.input, styles.multilineInput]}
        placeholder="프로그램 컨셉·주의사항 등을 적어주세요."
        placeholderTextColor="#6B7280"
        value={form.description}
        onChangeText={(text) => setForm((prev) => ({ ...prev, description: text }))}
        multiline
      />
      <Text style={styles.formLabel}>태그 (쉼표로 구분)</Text>
      <TextInput
        style={styles.input}
        placeholder="근비대, 4분할, 덤벨"
        placeholderTextColor="#6B7280"
        value={form.tagsInput}
        onChangeText={(text) => setForm((prev) => ({ ...prev, tagsInput: text }))}
      />
      <View style={styles.formRow}>
        <Text style={styles.formLabel}>난이도</Text>
        <View style={styles.optionRow}>
          {difficultyOptions.map((option) => (
            <Pressable
              key={option.value}
              style={[styles.optionChip, form.difficulty === option.value && styles.optionChipActive]}
              onPress={() => setForm((prev) => ({ ...prev, difficulty: option.value }))}
            >
              <Text
                style={[styles.optionChipLabel, form.difficulty === option.value && styles.optionChipLabelActive]}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.formRow}>
        <Text style={styles.formLabel}>공개 범위</Text>
        <View style={styles.optionRow}>
          {visibilityOptions.map((option) => (
            <Pressable
              key={option.value}
              style={[styles.optionChip, form.visibility === option.value && styles.optionChipActive]}
              onPress={() => setForm((prev) => ({ ...prev, visibility: option.value }))}
            >
              <Text
                style={[styles.optionChipLabel, form.visibility === option.value && styles.optionChipLabelActive]}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Pressable
        style={[styles.primaryButton, publishing && styles.primaryButtonDisabled]}
        disabled={publishing || !form.programId}
        onPress={handleSubmit}
      >
        <Text style={styles.primaryButtonText}>{publishing ? '게시 중...' : '프로그램 게시'}</Text>
      </Pressable>

      <Modal visible={pickerVisible} transparent animationType="fade" onRequestClose={() => setPickerVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>프로그램 선택</Text>
            <ScrollView style={styles.modalScroll}>
              {programOptions.map((option) => (
                <Pressable
                  key={option.value}
                  style={[styles.modalOption, form.programId === option.value && styles.modalOptionActive]}
                  onPress={() => {
                    setForm((prev) => ({ ...prev, programId: option.value }));
                    setPickerVisible(false);
                  }}
                >
                  <Text
                    style={[styles.modalOptionLabel, form.programId === option.value && styles.modalOptionLabelActive]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable style={styles.modalClose} onPress={() => setPickerVisible(false)}>
              <Text style={styles.modalCloseLabel}>닫기</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
};
