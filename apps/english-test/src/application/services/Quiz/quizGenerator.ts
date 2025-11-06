import { WordData } from '@application/api/types';

export type QuizQuestionType =
  | 'word_to_meaning'
  | 'meaning_to_word'
  | 'word_to_example';

export interface QuizQuestion {
  id: string;
  word: string;
  correctAnswer: string;
  options: string[];
  type: QuizQuestionType;
  prompt: string;
  promptHighlight?: string;
  sourceWord?: WordData;
  metadata?: {
    meaning?: string;
    example?: string;
  };
}

export interface QuizResult {
  questionId: string;
  word: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

export interface QuizGenerationOptions {
  weights?: Record<string, number>;
  shuffleQuestions?: boolean;
}

export type QuizDifficulty = 'standard' | 'easy' | 'normal' | 'hard';

/**
 * 단어 데이터로부터 퀴즈 문제를 생성하는 클래스
 */
export class QuizGenerator {
  /**
   * 단어 목록으로부터 퀴즈 문제들을 생성합니다
   */
  static generateQuestions(
    words: WordData[],
    questionCount: number = 10,
    questionType: QuizQuestionType | 'mixed' = 'mixed',
    options?: QuizGenerationOptions
  ): QuizQuestion[] {
    if (words.length === 0) {
      return [];
    }

    const validWords = words.filter(
      word => word.glossShort && word.glossShort.trim()
    );

    if (validWords.length === 0) {
      return [];
    }

    const weights = options?.weights ?? {};
    const sorted = [...validWords].sort((a, b) => {
      const diff = (weights[b.word] ?? 0) - (weights[a.word] ?? 0);
      if (diff !== 0) return diff;
      return Math.random() - 0.5;
    });

    const wordToMeaningPool = sorted.filter(
      w => (w.meanings?.length ?? 0) > 0
    );
    const meaningToWordPool = wordToMeaningPool;
    const wordToExamplePool = sorted.filter(
      w => (w.examples?.length ?? 0) > 0
    );

    const availableTypes =
      questionType === 'mixed'
        ? (['word_to_meaning', 'meaning_to_word', 'word_to_example'] as QuizQuestionType[])
        : ([questionType] as QuizQuestionType[]);

    const questions: QuizQuestion[] = [];
    const usedWords = new Set<string>();
    const maxQuestions = Math.min(questionCount, sorted.length);
    let attempts = 0;

    while (questions.length < maxQuestions && availableTypes.length > 0 && attempts < 200) {
      attempts += 1;
      const type =
        availableTypes[Math.floor(Math.random() * availableTypes.length)];

      const candidates =
        type === 'word_to_example'
          ? wordToExamplePool
          : type === 'meaning_to_word'
          ? meaningToWordPool
          : wordToMeaningPool;

      const selectable = candidates.filter(
        candidate => !usedWords.has(candidate.word)
      );

      if (selectable.length === 0) {
        const idx = availableTypes.indexOf(type);
        if (idx >= 0) availableTypes.splice(idx, 1);
        continue;
      }

      const target =
        selectable[Math.floor(Math.random() * selectable.length)];

      const question =
        type === 'word_to_example'
          ? this.createWordToExampleQuestion(target, wordToExamplePool)
          : type === 'meaning_to_word'
          ? this.createMeaningToWordQuestion(target, meaningToWordPool)
          : this.createWordToMeaningQuestion(target, wordToMeaningPool);

      if (!question) {
        usedWords.add(target.word); // skip this word going forward
        continue;
      }

      questions.push({
        ...question,
        sourceWord: target,
      });
      usedWords.add(target.word);
    }

    if (options?.shuffleQuestions === false) {
      return questions;
    }

    return this.shuffleArray(questions);
  }

  private static createWordToMeaningQuestion(
    target: WordData,
    pool: WordData[]
  ): QuizQuestion | null {
    const meanings = target.meanings;
    if (!meanings || meanings.length === 0) {
      return null;
    }

    const correctMeaning = meanings[0];
    const otherMeanings = pool
      .filter(w => w.word !== target.word && (w.meanings?.length ?? 0) > 0)
      .map(w => w.meanings![Math.floor(Math.random() * w.meanings!.length)])
      .filter(Boolean);

    const uniqueOptions = Array.from(new Set(otherMeanings));
    if (uniqueOptions.length < 3) {
      return null;
    }

    const wrongOptions = this.shuffleArray(uniqueOptions).slice(0, 3);
    const options = this.shuffleArray([correctMeaning, ...wrongOptions]);

    return {
      id: `${target.word}_${Date.now()}_${Math.random()}`,
      word: target.word,
      type: 'word_to_meaning',
      prompt: '다음 단어의 뜻을 고르세요.',
      promptHighlight: target.word,
      correctAnswer: correctMeaning,
      options,
      metadata: {
        meaning: correctMeaning,
      },
    };
  }

  private static createMeaningToWordQuestion(
    target: WordData,
    pool: WordData[]
  ): QuizQuestion | null {
    const meanings = target.meanings;
    if (!meanings || meanings.length === 0) {
      return null;
    }

    const meaning = meanings[0];
    const otherWords = pool
      .filter(w => w.word !== target.word)
      .map(w => w.word);

    if (otherWords.length < 3) {
      return null;
    }

    const wrongOptions = this.shuffleArray(otherWords).slice(0, 3);
    const options = this.shuffleArray([target.word, ...wrongOptions]);

    return {
      id: `${target.word}_${Date.now()}_${Math.random()}`,
      word: target.word,
      type: 'meaning_to_word',
      prompt: '다음 뜻에 해당하는 영어 단어는 무엇일까요?',
      promptHighlight: meaning,
      correctAnswer: target.word,
      options,
      metadata: {
        meaning,
      },
    };
  }

  private static createWordToExampleQuestion(
    target: WordData,
    pool: WordData[]
  ): QuizQuestion | null {
    const examples = target.examples;
    if (!examples || examples.length === 0) {
      return null;
    }
    const correctExample = examples[0];

    const otherExamples = pool
      .filter(w => w.word !== target.word && (w.examples?.length ?? 0) > 0)
      .map(
        w => w.examples![Math.floor(Math.random() * w.examples!.length)]!
      )
      .filter(Boolean);

    const uniqueExamples = Array.from(new Set(otherExamples));
    if (uniqueExamples.length < 3) {
      return null;
    }

    const wrongOptions = this.shuffleArray(uniqueExamples).slice(0, 3);
    const options = this.shuffleArray([correctExample, ...wrongOptions]);

    return {
      id: `${target.word}_${Date.now()}_${Math.random()}`,
      word: target.word,
      type: 'word_to_example',
      prompt: '다음 단어가 사용된 예문을 고르세요.',
      promptHighlight: target.word,
      correctAnswer: correctExample,
      options,
      metadata: {
        example: correctExample,
      },
    };
  }

  /**
   * 배열을 무작위로 섞습니다
   */
  private static shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  /**
   * 퀴즈 결과를 계산합니다
   */
  static calculateResults(
    questions: QuizQuestion[],
    answers: Record<string, string>
  ): {
    results: QuizResult[];
    score: number;
    percentage: number;
    correctCount: number;
    totalCount: number;
  } {
    const results: QuizResult[] = questions.map(question => {
      const userAnswer = answers[question.id] || '';
      const isCorrect = userAnswer === question.correctAnswer;

      return {
        questionId: question.id,
        word: question.word,
        userAnswer,
        correctAnswer: question.correctAnswer,
        isCorrect,
      };
    });

    const correctCount = results.filter(r => r.isCorrect).length;
    const totalCount = results.length;
    const percentage = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

    return {
      results,
      score: correctCount,
      percentage,
      correctCount,
      totalCount,
    };
  }

  /**
   * 성적에 따른 메시지를 반환합니다
   */
  static getScoreMessage(percentage: number): string {
    if (percentage >= 90) {
      return '🏆 완벽해요! 정말 훌륭한 실력입니다!';
    } else if (percentage >= 80) {
      return '🌟 우수해요! 조금만 더 노력하면 완벽합니다!';
    } else if (percentage >= 70) {
      return '👍 좋아요! 꾸준히 학습하고 계시는군요!';
    } else if (percentage >= 60) {
      return '💪 괜찮아요! 조금 더 복습해보세요!';
    } else if (percentage >= 50) {
      return '📚 더 열심히 해봐요! 복습이 필요합니다!';
    } else {
      return '🔥 포기하지 마세요! 꾸준한 학습이 실력을 만듭니다!';
    }
  }
}

export function generateQuizForDifficulty(
  words: WordData[],
  questionCount: number,
  difficulty: QuizDifficulty,
  options?: QuizGenerationOptions
): QuizQuestion[] {
  switch (difficulty) {
    case 'easy':
      return QuizGenerator.generateQuestions(words, questionCount, 'word_to_meaning', options);
    case 'normal':
      return QuizGenerator.generateQuestions(words, questionCount, 'meaning_to_word', options);
    case 'hard':
      return QuizGenerator.generateQuestions(words, questionCount, 'word_to_example', options);
    case 'standard':
    default:
      return QuizGenerator.generateQuestions(words, questionCount, 'mixed', options);
  }
}

export function calculateQuizResults(
  questions: QuizQuestion[],
  answers: Record<string, string>
) {
  return QuizGenerator.calculateResults(questions, answers);
}
