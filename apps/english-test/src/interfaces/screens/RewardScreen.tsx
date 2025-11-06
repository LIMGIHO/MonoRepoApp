import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '@shared/constants/Colors';
import { Button, Card, EmptyState, ErrorToast, LoadingSpinner, RewardModal } from '@interfaces/components';
import { useRewardStore } from '@application/store';
import { api } from '@application/api';
import { WordData } from '@application/api/types';
import { getKstDateString, addDays } from '@shared/utils/date';

export const RewardScreen: React.FC = () => {
  const { 
    token, 
    quota, 
    expiresAt, 
    isTokenValid, 
    getRemainingQuota, 
    useQuota,
  } = useRewardStore();

  const [showRewardModal, setShowRewardModal] = useState(false);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [words, setWords] = useState<WordData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxSelectableDates = isTokenValid() ? Math.min(50, getRemainingQuota()) : 5;
  const remainingQuota = getRemainingQuota();

  // 최근 30일 날짜 생성
  const availableDates = React.useMemo(() => {
    const dates = [];
    const today = getKstDateString();
    
    for (let i = 0; i < 30; i++) {
      dates.push(addDays(today, -i));
    }
    
    return dates;
  }, []);

  const handleDateToggle = (date: string) => {
    setSelectedDates(prev => {
      const isSelected = prev.includes(date);
      
      if (isSelected) {
        return prev.filter(d => d !== date);
      } else {
        if (prev.length >= maxSelectableDates) {
          Alert.alert(
            '선택 제한',
            `최대 ${maxSelectableDates}개까지 선택할 수 있습니다.`,
            [{ text: '확인' }]
          );
          return prev;
        }
        return [...prev, date].sort();
      }
    });
  };

  const handleBulkQuery = async () => {
    if (selectedDates.length === 0) {
      Alert.alert('알림', '조회할 날짜를 선택해주세요.');
      return;
    }

    // 보상 토큰이 있는 경우 쿼터 사용
    if (isTokenValid() && selectedDates.length > 5) {
      const success = useQuota(selectedDates.length - 5);
      if (!success) {
        Alert.alert('쿼터 부족', '보상 토큰의 쿼터가 부족합니다.');
        return;
      }
    }

    setIsLoading(true);
    setError(null);

    try {
      const data = await api.getWordsBulk({
        dates: selectedDates,
        rewardToken: isTokenValid() ? token! : undefined,
      });

      setWords(data);
    } catch (err) {
      setError('단어를 불러오는 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRewardClaimed = (newToken: string, newQuota: number) => {
    setShowRewardModal(false);
    setError(`🎉 보상을 받았습니다! ${newQuota}개 단어를 추가로 조회할 수 있습니다.`);
  };

  const formatExpiryTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMinutes = Math.floor((timestamp - now.getTime()) / (1000 * 60));
    
    if (diffMinutes <= 0) {
      return '만료됨';
    } else if (diffMinutes < 60) {
      return `${diffMinutes}분 남음`;
    } else {
      const hours = Math.floor(diffMinutes / 60);
      const minutes = diffMinutes % 60;
      return `${hours}시간 ${minutes}분 남음`;
    }
  };

  const renderDateItem = ({ item: date }: { item: string }) => {
    const isSelected = selectedDates.includes(date);
    const dateObj = new Date(date + 'T00:00:00+09:00');
    const dayName = dateObj.toLocaleDateString('ko-KR', { weekday: 'short' });
    const dayNumber = dateObj.getDate();

    return (
      <TouchableOpacity
        style={[
          styles.dateItem,
          isSelected && styles.selectedDateItem,
        ]}
        onPress={() => handleDateToggle(date)}
      >
        <Text style={[
          styles.dayName,
          isSelected && styles.selectedDayName,
        ]}>
          {dayName}
        </Text>
        <Text style={[
          styles.dayNumber,
          isSelected && styles.selectedDayNumber,
        ]}>
          {dayNumber}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderWordItem = ({ item: word }: { item: WordData }) => (
    <Card style={styles.wordItem} padding={16}>
      <View style={styles.wordHeader}>
        <Text style={styles.wordText}>{word.word}</Text>
        {word.pos && (
          <Text style={styles.wordPos}>{word.pos}</Text>
        )}
      </View>
      {word.glossShort && (
        <Text style={styles.wordDefinition}>{word.glossShort}</Text>
      )}
      <Text style={styles.wordDate}>{word.date}</Text>
    </Card>
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <Text style={styles.title}>보상 단어 조회</Text>
          <Text style={styles.subtitle}>
            여러 날짜의 단어를 한번에 조회해보세요
          </Text>
        </View>

        {/* 보상 토큰 상태 */}
        <Card style={styles.tokenCard} padding={20}>
          {isTokenValid() ? (
            <View>
              <Text style={styles.tokenTitle}>🎁 보상 토큰 활성</Text>
              <Text style={styles.tokenQuota}>
                남은 쿼터: {remainingQuota}개
              </Text>
              <Text style={styles.tokenExpiry}>
                {expiresAt ? formatExpiryTime(expiresAt) : ''}
              </Text>
            </View>
          ) : (
            <View>
              <Text style={styles.tokenTitle}>기본 조회 모드</Text>
              <Text style={styles.tokenDescription}>
                최대 5개까지 조회 가능합니다.{'\n'}
                더 많은 단어를 조회하려면 보상을 받아보세요.
              </Text>
              <Button
                title="보상 받기"
                onPress={() => setShowRewardModal(true)}
                variant="outline"
                size="medium"
                style={styles.rewardButton}
              />
            </View>
          )}
        </Card>

        {/* 날짜 선택 */}
        <Card style={styles.dateCard} padding={16}>
          <Text style={styles.sectionTitle}>
            날짜 선택 ({selectedDates.length}/{maxSelectableDates})
          </Text>
          <FlatList
            data={availableDates}
            renderItem={renderDateItem}
            keyExtractor={item => item}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dateList}
          />
        </Card>

        {/* 조회 버튼 */}
        <View style={styles.querySection}>
          <Button
            title={`${selectedDates.length}개 단어 조회하기`}
            onPress={handleBulkQuery}
            disabled={selectedDates.length === 0 || isLoading}
            loading={isLoading}
            size="large"
          />
        </View>

        {/* 결과 표시 */}
        {words.length > 0 && (
          <Card style={styles.resultsCard} padding={16}>
            <Text style={styles.sectionTitle}>
              조회 결과 ({words.length}개)
            </Text>
            <FlatList
              data={words}
              renderItem={renderWordItem}
              keyExtractor={item => item.date + item.word}
              scrollEnabled={false}
            />
          </Card>
        )}

        {words.length === 0 && selectedDates.length > 0 && !isLoading && (
          <EmptyState
            title="조회 결과가 없습니다"
            description="선택한 날짜에 해당하는 단어가 없습니다."
          />
        )}
      </ScrollView>

      <RewardModal
        visible={showRewardModal}
        onClose={() => setShowRewardModal(false)}
        onRewardClaimed={handleRewardClaimed}
      />

      <ErrorToast
        visible={!!error}
        message={error || ''}
        type={error?.startsWith('🎉') ? 'success' : 'error'}
        onHide={() => setError(null)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    padding: 24,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.light.text,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: Colors.light.tabIconDefault,
    textAlign: 'center',
  },
  
  tokenCard: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  tokenTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 8,
  },
  tokenQuota: {
    fontSize: 16,
    color: Colors.light.tint,
    fontWeight: '500',
    marginBottom: 4,
  },
  tokenExpiry: {
    fontSize: 14,
    color: Colors.light.tabIconDefault,
  },
  tokenDescription: {
    fontSize: 14,
    color: Colors.light.tabIconDefault,
    lineHeight: 20,
    marginBottom: 16,
  },
  rewardButton: {
    alignSelf: 'flex-start',
  },

  dateCard: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 12,
  },
  dateList: {
    paddingVertical: 8,
  },
  dateItem: {
    width: 60,
    height: 60,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: Colors.light.tabIconDefault + '30',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    backgroundColor: Colors.light.background,
  },
  selectedDateItem: {
    borderColor: Colors.light.tint,
    backgroundColor: Colors.light.tint + '10',
  },
  dayName: {
    fontSize: 12,
    color: Colors.light.tabIconDefault,
    marginBottom: 2,
  },
  selectedDayName: {
    color: Colors.light.tint,
  },
  dayNumber: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.light.text,
  },
  selectedDayNumber: {
    color: Colors.light.tint,
  },

  querySection: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },

  resultsCard: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  wordItem: {
    marginBottom: 8,
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  wordText: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.light.text,
  },
  wordPos: {
    fontSize: 12,
    color: Colors.light.tint,
    marginLeft: 8,
    fontStyle: 'italic',
  },
  wordDefinition: {
    fontSize: 14,
    color: Colors.light.tabIconDefault,
    marginBottom: 4,
    lineHeight: 20,
  },
  wordDate: {
    fontSize: 12,
    color: Colors.light.tabIconDefault + '80',
  },
});
