import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Button } from './Button';
import { useDailyProgressStore } from '@application/store/dailyProgressStore';
import { useWordStore } from '@application/store/wordStore';
import Colors from '@shared/constants/Colors';
import { useCheckinStore } from '@application/store/checkinStore';
import { getKstDateString } from '@shared/utils/date';

interface DailyStudyButtonProps {
  currentDate?: string;  // 현재 보고 있는 날짜
}

export const DailyStudyButton: React.FC<DailyStudyButtonProps> = ({ currentDate }) => {
  const { isCurrentDateCompleted, completeStudy } = useDailyProgressStore();
  const { checkIn } = useCheckinStore();
  const { todayWord } = useWordStore();
  const [loading, setLoading] = React.useState(false);

  const handleComplete = async () => {
    if (!todayWord || !currentDate) {
      alert('단어 정보를 불러오는 중입니다.');
      return;
    }

    setLoading(true);
    try {
      // 현재 날짜의 단어로 학습 완료
      await completeStudy([todayWord.word], currentDate);
      const today = getKstDateString();
      if (currentDate === today) {
        useCheckinStore.getState().checkIn();  // 파라미터 없음!
      }
      alert('🎉 학습 완료!');
    } catch (error) {
      alert('학습 완료 처리 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const isCompleted = isCurrentDateCompleted;

  return (
    <View style={styles.container}>
      <Button
        title={isCompleted ? '✓ 학습 완료' : '학습 완료하기'}
        onPress={handleComplete}
        disabled={isCompleted}
        loading={loading}
        variant={isCompleted ? 'ghost' : 'primary'}
      />
      {/* 언제 학습 완료했는지 개선 */}
      {/* {isCompleted && (
        <Text style={styles.message}>
          {currentDate ? `${currentDate} 학습을 완료했습니다! ✨` : '학습을 완료했습니다! ✨'}
        </Text>
      )} */}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  message: {
    fontSize: 14,
    color: Colors.light.tint,
    textAlign: 'center',
  },
});
