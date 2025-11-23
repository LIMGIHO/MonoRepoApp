import React from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import type { ProgramDifficulty, PublishedProgramSummary } from '../../../../domain/entities/sharedProgram';
import { communityStyles as styles } from '../communityStyles';

const difficultyOptions: Array<{ label: string; value: ProgramDifficulty }> = [
  { label: '초급', value: 'beginner' },
  { label: '중급', value: 'intermediate' },
  { label: '고급', value: 'advanced' },
];

type Props = {
  featured: PublishedProgramSummary[];
  loading: boolean;
  query: string;
  difficulty?: ProgramDifficulty;
  onChangeQuery: (value: string) => void;
  onToggleDifficulty: (value: ProgramDifficulty) => void;
  onRefresh: () => void;
  onDownload: (programId: string) => void;
};

export const ProgramDiscoverySection: React.FC<Props> = ({
  featured,
  loading,
  query,
  difficulty,
  onChangeQuery,
  onToggleDifficulty,
  onRefresh,
  onDownload,
}) => (
  <View style={styles.boardContainer}>
    <View style={styles.boardHeaderRow}>
      <View>
        <Text style={styles.sectionEyebrow}>탐색 & 다운로드</Text>
        <Text style={styles.sectionTitle}>커뮤니티 게시판</Text>
      </View>
      <Pressable style={styles.refreshButton} onPress={onRefresh}>
        <Text style={styles.refreshButtonText}>새로고침</Text>
      </Pressable>
    </View>
    <View style={styles.boardFilters}>
      <TextInput
        style={[styles.input, styles.boardSearch]}
        placeholder="제목, 코치명으로 검색"
        placeholderTextColor="#6B7280"
        value={query}
        onChangeText={onChangeQuery}
      />
      <View style={styles.filterRow}>
        {difficultyOptions.map((option) => (
          <Pressable
            key={option.value}
            style={[styles.filterChip, difficulty === option.value && styles.filterChipActive]}
            onPress={() => onToggleDifficulty(option.value)}
          >
            <Text
              style={[styles.filterChipLabel, difficulty === option.value && styles.filterChipLabelActive]}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
    {loading ? (
      <ActivityIndicator color="#FCD34D" style={{ marginTop: 20 }} />
    ) : featured.length === 0 ? (
      <Text style={styles.emptyHint}>조건에 맞는 게시물이 없습니다.</Text>
    ) : (
      featured.map((program) => (
        <View key={program.id} style={styles.boardCard}>
          <View style={styles.boardCardHeader}>
            <Text style={styles.boardTitle}>{program.title}</Text>
            <View style={styles.boardBadgeRow}>
              <Text style={styles.boardDifficulty}>{difficultyOptions.find((d) => d.value === program.difficulty)?.label ?? '난이도'}</Text>
              <Text style={styles.boardVisibility}>{program.visibility === 'public' ? '전체 공개' : '링크 공유'}</Text>
            </View>
          </View>
          <Text style={styles.boardMeta}>
            {program.authorName} · {program.tags.slice(0, 3).map((tag) => `#${tag.label}`).join(' ')}
          </Text>
          <View style={styles.boardStatsRow}>
            <Text style={styles.boardStat}>{program.downloads} 다운로드</Text>
            <Text style={styles.boardStat}>{program.likes} 좋아요</Text>
            <Text style={styles.boardStat}>{program.previewDays}일 루틴</Text>
          </View>
          <Pressable style={styles.boardButton} onPress={() => onDownload(program.id)}>
            <Text style={styles.boardButtonText}>내 루틴에 추가</Text>
          </Pressable>
        </View>
      ))
    )}
  </View>
);
