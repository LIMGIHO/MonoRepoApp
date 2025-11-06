import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  useColorScheme,
} from 'react-native';
import {
  Button,
  Card,
  LoadingSpinner,
  EmptyState,
  ErrorToast,
  LevelBadge,
  BannerAdSlot,
} from '@interfaces/components';
import { useQuizStore, QuizPeriod, QuizDifficulty, PERIOD_CONFIG } from '@application/store/quizStore';
import { isAdAvailable, showRewardedAd } from '@application/services/Ads/adService';
import { styles } from './QuizScreen.styles';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '@shared/constants/Colors';

const difficultyOptions: Array<{ key: QuizDifficulty; label: string }> = [
  { key: 'easy', label: '하' },
  { key: 'normal', label: '중' },
  { key: 'hard', label: '상' },
  { key: 'standard', label: '혼합' },
];

const periodOptions: Array<{
  key: QuizPeriod;
  label: string;
  primaryText: string;
  countLabel: string;
  fallbackDescription: string;
}> = [
  {
    key: 'week',
    label: '최근 7일',
    primaryText: '최근 7일 중 5단어 출제',
    countLabel: '최근 7일 학습단어',
    fallbackDescription: '현재 학습 단어 수 로딩 중',
  },
  {
    key: 'month',
    label: '최근 30일',
    primaryText: '최근 30일 중 10단어 출제',
    countLabel: '최근 30일 학습단어',
    fallbackDescription: '현재 학습 단어 수 로딩 중',
  },
  {
    key: 'year',
    label: '최근 1년',
    primaryText: '최근 1년 중 15단어 출제',
    countLabel: '최근 1년 학습단어',
    fallbackDescription: '현재 학습 단어 수 로딩 중',
  },
  {
    key: 'all',
    label: '전체',
    primaryText: '전체 중 30단어 출제',
    countLabel: '전체 학습단어',
    fallbackDescription: '현재 학습 단어 수 로딩 중',
  },
];

export const QuizScreen: React.FC = () => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];

  const {
    step,
    selectedPeriod,
    setSelectedPeriod,
    loadPeriodSummary,
    periodSummaries,
    startQuiz,
    questions,
    currentQuestionIndex,
    answers,
    selectAnswer,
    goNext,
    goPrevious,
    finishQuiz,
    resetQuiz,
    isLoading,
    error,
    clearError,
    results,
    score,
    percentage,
    infoMessage,
    fromCache,
    difficulty,
    setDifficulty,
  } = useQuizStore();

  const [isStarting, setIsStarting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (step !== 'setup') return;
    periodOptions.forEach((option) => {
      if (!periodSummaries[option.key]) {
        void loadPeriodSummary(option.key);
      }
    });
  }, [step, loadPeriodSummary, periodSummaries]);

  const currentSummary = selectedPeriod
    ? periodSummaries[selectedPeriod]
    : undefined;
  const selectedConfig = selectedPeriod ? PERIOD_CONFIG[selectedPeriod] : null;

  useEffect(() => {
    if (
      step === 'setup' &&
      selectedPeriod &&
      currentSummary &&
      selectedConfig && currentSummary.availableUniqueWordCount < selectedConfig.minUnique
    ) {
      setSelectedPeriod(null);
    }
  }, [step, selectedPeriod, selectedConfig, currentSummary, setSelectedPeriod]);

  const isSetupReady =
    !!currentSummary &&
    selectedPeriod !== null &&
    selectedConfig !== null &&
    currentSummary.availableUniqueWordCount >= selectedConfig.minUnique &&
    !isLoading &&
    !isStarting;

  const currentQuestion = questions[currentQuestionIndex];
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const progress = currentQuestion
    ? Math.round(((currentQuestionIndex + 1) / questions.length) * 100)
    : 0;

  const incorrectResults = useMemo(
    () => results.filter((result) => !result.isCorrect),
    [results]
  );

  const handleStartPress = async () => {
    if (!isSetupReady || isStarting || !selectedPeriod) {
      if (!selectedPeriod) {
        setLocalError('시험 범위를 먼저 선택해주세요.');
      }
      return;
    }
    setIsStarting(true);
    try {
      const available = await isAdAvailable();
      if (!available) {
        throw new Error('광고를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.');
      }
      await showRewardedAd();
      await startQuiz();
    } catch (adError: any) {
      const message =
        adError?.message ||
        '시험을 시작하기 전에 광고를 시청해야 합니다.';
      setLocalError(message);
    } finally {
      setIsStarting(false);
    }
  };

  const renderSetup = () => (
    <View style={styles.setupContainer}>
      <Text style={[styles.title, { color: colors.text }]}>시험 범위 선택</Text>
      <Text style={[styles.description, { color: colors.textSecondary }]}>
        최근 학습한 단어들로 퀴즈를 생성해 드릴게요.
      </Text>

      <View style={styles.periodOptions}>
        {periodOptions.map((option) => {
          const summary = periodSummaries[option.key];
          const config = PERIOD_CONFIG[option.key];
          const isSelected = selectedPeriod === option.key;
          const isDisabledRange = !summary || summary.availableUniqueWordCount < config.minUnique;
          const primaryLine = option.primaryText;
          const countLine = summary
            ? `현재 학습 단어 ${summary.availableUniqueWordCount}개`
            : option.fallbackDescription;

          return (
            <TouchableOpacity
              key={option.key}
              style={[
                styles.periodOption,
                isDisabledRange && styles.periodOptionDisabled,
                {
                  borderColor: isSelected ? colors.tint : `${colors.textSecondary}50`,
                  backgroundColor: isSelected
                    ? `${colors.tint}15`
                    : colors.background,
                  opacity: isDisabledRange ? 0.5 : 1,
                },
              ]}
              onPress={() => {
                if (isDisabledRange) {
                  return;
                }
                if (isSelected) {
                  setSelectedPeriod(null);
                  return;
                }
                setSelectedPeriod(option.key);
                void loadPeriodSummary(option.key, true);
              }}
              disabled={isDisabledRange || isLoading || isStarting}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.periodLabel,
                  { color: isSelected ? colors.tint : colors.text },
                ]}
              >
              {option.label}
            </Text>
              <Text
                style={[
                  styles.periodDescription,
                  { color: colors.textSecondary },
                ]}
              >
                {primaryLine}
              </Text>
              <Text
                style={[
                  styles.periodDescription,
                  { color: colors.textSecondary },
                ]}
              >
                {countLine}
              </Text>
              {isDisabledRange && (
                <Text style={[styles.periodSubDescription, { color: colors.warning }]}>
                  최소 {config.minUnique}개 이상 학습 시 선택 가능합니다.
                </Text>
              )}
              {summary?.fromCache && (
                <Text style={[styles.periodBadge, { color: colors.warning }]}>
                  오프라인 데이터
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.difficultyContainer}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>난이도 선택</Text>
        <View style={styles.difficultyOptions}>
          {difficultyOptions.map(option => {
            const isSelectedDifficulty = difficulty === option.key;
            return (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.difficultyOption,
                  {
                    borderColor: isSelectedDifficulty ? colors.tint : `${colors.textSecondary}50`,
                    backgroundColor: isSelectedDifficulty ? `${colors.tint}15` : colors.background,
                  },
                ]}
                onPress={() => setDifficulty(option.key)}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.difficultyOptionLabel,
                    { color: isSelectedDifficulty ? colors.tint : colors.text },
                  ]}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={[styles.difficultyHelp, { color: colors.textSecondary }]}>
          하: 단어 → 뜻, 중: 뜻 → 단어, 상: 단어 → 예문, 혼합: 다양한 유형
        </Text>
      </View>

      <View style={styles.startButtonContainer}>
        <Button
          title="시험 시작하기"
          onPress={handleStartPress}
          size="large"
          loading={isLoading || isStarting}
          disabled={!isSetupReady}
        />
        <Text style={[styles.helperText, { color: colors.textSecondary }]}>광고 시청 후 시험을 시작할 수 있습니다.</Text>
      </View>

      {!isSetupReady &&
        currentSummary &&
        selectedConfig &&
        currentSummary.availableUniqueWordCount < selectedConfig.minUnique && (
          <Text style={[styles.helperText, { color: colors.textSecondary }]}> 
            선택한 기간에 학습을 완료한 단어가 충분하지 않습니다. 최소 {selectedConfig.minUnique}개의 단어가 필요합니다.
          </Text>
        )}
    </View>
  );

  const renderQuiz = () => {
    if (!currentQuestion) {
      return (
        <EmptyState
          title="퀴즈를 생성할 수 없습니다"
          description="해당 기간에 학습한 단어가 부족합니다."
          actionTitle="다시 선택"
          onAction={resetQuiz}
        />
      );
    }

    return (
      <View style={styles.quizContainer}>
        {infoMessage && (
          <View style={[styles.infoBanner, { backgroundColor: colors.card }]}>
            <Text style={[styles.infoBannerText, { color: colors.text }]}>
              {infoMessage}
            </Text>
          </View>
        )}

        <View style={styles.progressContainer}>
          <Text style={[styles.progressText, { color: colors.text }]}>
            {currentQuestionIndex + 1} / {questions.length}
          </Text>
          <View
            style={[
              styles.progressBar,
              { backgroundColor: `${colors.textSecondary}30` },
            ]}
          >
            <View
              style={[
                styles.progressFill,
                { backgroundColor: colors.tint, width: `${progress}%` },
              ]}
            />
          </View>
          {fromCache && (
            <Text style={[styles.cacheHint, { color: colors.textSecondary }]}>
              오프라인 데이터 기반으로 구성된 퀴즈입니다.
            </Text>
          )}
        </View>

        <Card style={styles.questionCard} padding={24}>
          <Text style={[styles.questionTitle, { color: colors.text }]}>
            {currentQuestion.prompt}
          </Text>
          {currentQuestion.promptHighlight && (
            <Text style={[styles.questionHighlight, { color: colors.tint }]}>
              {`"${currentQuestion.promptHighlight}"`}
            </Text>
          )}

          <View style={styles.optionsContainer}>
            {currentQuestion.options.map((option, index) => {
              const isSelected = currentAnswer === option;
              return (
                <TouchableOpacity
                  key={`${currentQuestion.id}_${index}`}
                  style={[
                    styles.option,
                    {
                      borderColor: isSelected
                        ? colors.tint
                        : colors.cardBorder,
                      backgroundColor: isSelected
                        ? `${colors.tint}15`
                        : colors.card,
                    },
                  ]}
                  onPress={() => selectAnswer(currentQuestion.id, option)}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.optionText,
                      { color: isSelected ? colors.tint : colors.text },
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>

        <View style={styles.navigationContainer}>
          <Button
            title="이전"
            onPress={goPrevious}
            variant="outline"
            disabled={currentQuestionIndex === 0}
          />
          <Button
            title={
              currentQuestionIndex === questions.length - 1
                ? '결과 보기'
                : '다음'
            }
            onPress={
              currentQuestionIndex === questions.length - 1 ? finishQuiz : goNext
            }
            disabled={!currentAnswer}
          />
        </View>
      </View>
    );
  };

  const renderResult = () => (
    <View style={styles.resultContainer}>
      <Text style={[styles.resultTitle, { color: colors.text }]}>시험 결과</Text>

      <Card style={[styles.scoreCard, { backgroundColor: colors.card }]} padding={28}>
        <Text style={[styles.scoreNumber, { color: colors.tint }]}>
          {percentage}점
        </Text>
        <Text style={[styles.scoreDetail, { color: colors.textSecondary }]}>
          {score} / {questions.length} 문제 정답
        </Text>
        <Text style={[styles.scoreHint, { color: colors.textSecondary }]}>
          {fromCache
            ? '오프라인 데이터 기반으로 산정된 점수입니다.'
            : '최근 학습 기록을 기반으로 평가했어요.'}
        </Text>
      </Card>

      <Card style={[styles.reviewCard, { backgroundColor: colors.card }]} padding={20}>
        <Text style={[styles.reviewTitle, { color: colors.text }]}>
          오답 복습
        </Text>
        <ScrollView style={styles.reviewList} showsVerticalScrollIndicator={false}>
          {incorrectResults.length === 0 && (
            <Text style={[styles.noMistakes, { color: colors.tint }]}>
              🎉 모든 문제를 맞혔습니다!
            </Text>
          )}
          {incorrectResults.map((entry) => (
            <View
              key={entry.questionId}
              style={[styles.reviewItem, { borderBottomColor: colors.divider }]}
            >
              <Text style={[styles.reviewWord, { color: colors.text }]}>
                {entry.wordData?.word ?? entry.word}
              </Text>
              <Text style={[styles.reviewCorrect, { color: colors.success }]}>
                정답: {entry.correctAnswer}
              </Text>
              <Text style={[styles.reviewUser, { color: colors.warning }]}>
                내 답: {entry.userAnswer || '(답하지 않음)'}
              </Text>
              {entry.wordData?.glossShort && (
                <Text style={[styles.definitionText, { color: colors.textSecondary }]}>
                  의미: {entry.wordData.glossShort}
                </Text>
              )}
              {entry.wordData?.meanings && entry.wordData.meanings.length > 0 && (
                <Text style={[styles.definitionText, { color: colors.textSecondary }]}>
                  한글 뜻: {entry.wordData.meanings.join(', ')}
                </Text>
              )}
            </View>
          ))}
        </ScrollView>
      </Card>

      <View style={styles.resultActions}>
        <Button
          title="다시 시험보기"
          onPress={handleStartPress}
          variant="outline"
        />
        <Button title="범위 다시 선택" onPress={resetQuiz} />
      </View>
    </View>
  );

  const renderContent = () => {
    switch (step) {
      case 'setup':
        return renderSetup();
      case 'quiz':
        return renderQuiz();
      case 'result':
        return renderResult();
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.levelContainer}>
        <LevelBadge variant="header" />
      </View>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {isLoading && step !== 'quiz' ? (
          <View style={styles.loaderContainer}>
            <LoadingSpinner text="퀴즈 데이터를 준비하는 중..." />
          </View>
        ) : (
          renderContent()
        )}
      </ScrollView>

      <ErrorToast
        visible={!!error || !!localError}
        message={localError || error || ''}
        type="error"
        onHide={() => {
          if (localError) {
            setLocalError(null);
          }
          if (error) {
            clearError();
          }
        }}
      />
      <View style={styles.bannerContainer}>
        <BannerAdSlot provider="google" />
      </View>
    </SafeAreaView>
  );
};
