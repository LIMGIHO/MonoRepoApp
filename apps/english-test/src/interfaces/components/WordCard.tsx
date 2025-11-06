import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Alert,
  ActionSheetIOS,
  Platform,
  useColorScheme,
} from 'react-native';
import Colors from '@shared/constants/Colors';
import { Card } from './Card';
import { WordData } from '@application/api/types';
import { formatDateForDisplay } from '@shared/utils/date';

interface WordCardProps {
  word: WordData;
  showDate?: boolean;
  onRefresh?: () => void;
  isLoading?: boolean;
}

// ✅ 번역 서비스 URL 생성
function getTranslationUrl(text: string, service: 'google' | 'papago'): string {
  const encodedText = encodeURIComponent(text);
  if (service === 'google') {
    return `https://translate.google.com/?sl=en&tl=ko&text=${encodedText}`;
  } else {
    return `https://papago.naver.com/?sk=en&tk=ko&st=${encodedText}`;
  }
}

const POS_LABELS: Record<string, string> = {
  noun: '명사',
  n: '명사',
  verb: '동사',
  v: '동사',
  adjective: '형용사',
  adj: '형용사',
  adverb: '부사',
  adv: '부사',
  pronoun: '대명사',
  preposition: '전치사',
  conjunction: '접속사',
  interjection: '감탄사',
  determiner: '한정사',
  article: '관사',
  idiom: '관용구',
  phrase: '구',
  'phrasal verb': '구동사',
  'phrasal-verb': '구동사',
};

export const WordCard: React.FC<WordCardProps> = ({
  word,
  showDate = false,
  onRefresh,
  isLoading = false,
}) => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const normalizedPos = word.pos?.toLowerCase().replace(/\./g, '').trim() || '';
  const mappedPos = normalizedPos ? POS_LABELS[normalizedPos] : undefined;
  const posLabel = word.pos
    ? mappedPos
      ? `${mappedPos} (${word.pos})`
      : word.pos
    : undefined;

  const handleWordPress = async () => {
    await openTranslation(word.word, 'google');
  };

  // ✅ 발음 듣기 핸들러 (Cambridge Dictionary)
  const handlePronunciationPress = async () => {
    const url = `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(word.word)}`;
    
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        Alert.alert('오류', '발음 페이지를 열 수 없습니다.');
      }
    } catch (error) {
      Alert.alert('오류', '발음 페이지를 여는 중 오류가 발생했습니다.');
    }
  };

  // ✅ 예문 클릭 핸들러
  const handleExamplePress = async (example: string) => {
    if (Platform.OS === 'ios') {
      // iOS: ActionSheet로 선택
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['취소', '구글 번역', '네이버 파파고'],
          cancelButtonIndex: 0,
        },
        async (buttonIndex) => {
          if (buttonIndex === 1) {
            await openTranslation(example, 'google');
          } else if (buttonIndex === 2) {
            await openTranslation(example, 'papago');
          }
        }
      );
    } else {
      // Android: 기본으로 구글 번역 (나중에 설정 추가 가능)
      await openTranslation(example, 'google');
    }
  };

  const openTranslation = async (text: string, service: 'google' | 'papago') => {
    const url = getTranslationUrl(text, service);
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        Alert.alert('오류', '번역 페이지를 열 수 없습니다.');
      }
    } catch (error) {
      Alert.alert('오류', '번역 페이지를 여는 중 오류가 발생했습니다.');
    }
  };

  const handleLinkPress = async () => {
    if (!word.url) {
      Alert.alert('알림', '링크가 제공되지 않습니다.');
      return;
    }

    try {
      const canOpen = await Linking.canOpenURL(word.url);
      if (canOpen) {
        await Linking.openURL(word.url);
      } else {
        Alert.alert('오류', '링크를 열 수 없습니다.');
      }
    } catch (error) {
      Alert.alert('오류', '링크를 여는 중 오류가 발생했습니다.');
    }
  };

  const getSourceLabel = (source?: string) => {
    switch (source) {
      case 'oewn':
        return 'Open English WordNet';
      case 'mw':
        return 'Merriam-Webster';
      case 'britannica':
        return 'Britannica';
      case 'custom':
        return '로컬 추천';
      default:
        return source || '알 수 없음';
    }
  };

  return (
    <Card style={styles.container} padding={24}>
      {/* {showDate && (
        <Text style={[styles.date, { color: colors.textSecondary }]}>
          {formatDateForDisplay(word.date)}
        </Text>
      )} */}

      {word.pos && (
        <Text
          style={[
            styles.posBadge,
            {
              color: colors.tint,
              borderColor: colors.tint,
              backgroundColor: colors.backgroundSecondary,
            },
          ]}
        >
          {posLabel}
        </Text>
      )}

      <View style={styles.wordHeader}>
        <TouchableOpacity onPress={handleWordPress} activeOpacity={0.7}>
          <Text style={[styles.word, { color: colors.text }]}>{word.word}</Text>
        </TouchableOpacity>

        {/* ✅ 발음 기호 표시 (클릭하면 Cambridge Dictionary) */}
        {word.ipa && (
          <TouchableOpacity onPress={handlePronunciationPress} activeOpacity={0.7}>
            <Text style={[styles.ipa, { color: colors.tint, textDecorationColor: colors.tint }]}>
              🔊 /{word.ipa}/
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ✅ 한글 의미 표시 (최대 3개) */}
      {word.meanings && word.meanings.length > 0 && (
        <View style={[styles.meaningsContainer, { backgroundColor: colors.backgroundSecondary }]}>
          {word.meanings.slice(0, 3).map((meaning, index) => (
            <Text key={index} style={[styles.meaning, { color: colors.text }]}>
              {word.meanings!.length > 1 ? `${index + 1}. ` : ''}{meaning}
            </Text>
          ))}
        </View>
      )}

      {/* ✅ 영어 예문 표시 (클릭 가능) */}
      {word.examples && word.examples.length > 0 && (
        <View style={[styles.examplesContainer, { borderLeftColor: colors.tint }]}>
          <Text style={[styles.exampleLabel, { color: colors.tint }]}>
            예문 (탭하여 번역)
          </Text>
          {word.examples.slice(0, 2).map((example, index) => (
            <TouchableOpacity 
              key={index} 
              onPress={() => handleExamplePress(example)}
              activeOpacity={0.7}
            >
              <Text style={[styles.example, { color: colors.textSecondary, textDecorationColor: colors.tint }]}>
                • {example}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {word.glossShort && (
        <Text style={[styles.definition, { color: colors.textSecondary }]}>
          {word.glossShort}
        </Text>
      )}

      {/* <View style={styles.footer}>
        <Text style={[styles.source, { color: colors.textSecondary }]}>
          출처: {getSourceLabel(word.source)}
        </Text>
      </View> */}
    </Card>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  date: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 16,
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  word: {
    fontSize: 32,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  posBadge: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderRadius: 999,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  meaningsContainer: {
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  meaning: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 4,
  },
  examplesContainer: {
    borderLeftWidth: 3,
    paddingLeft: 12,
    marginBottom: 16,
  },
  exampleLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  example: {
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
    marginBottom: 6,
    textDecorationLine: 'underline',
  },
  definition: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 20,
  },
  footer: {
    gap: 16,
  },
  source: {
    fontSize: 12,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  ipa: {
    fontSize: 16,
    textAlign: 'center',
    fontFamily: 'monospace',
    marginLeft: 12,
    marginBottom: 0,
    textDecorationLine: 'underline',
  },
});
