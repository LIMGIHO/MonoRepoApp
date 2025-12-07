import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, ScrollView, UIManager, View, findNodeHandle } from 'react-native';
import type { CoachMarkStep } from '../../../components/CoachMarksOverlay';
import type { WorkoutSessionLog } from '../../../../domain/entities/workoutLog';

const WORKOUT_COACH_KEY = 'daily-health/workout-coach-seen';
const WORKOUT_COACH_IN_SESSION_KEY = 'daily-health/workout-coach-in-session-seen';

type UseCoachMarksProps = {
    activeSession: WorkoutSessionLog | undefined;
    showWarmupPrompt: boolean;
    scrollRef: React.RefObject<ScrollView>;
    headerProgramButtonRef: React.RefObject<View>;
    dayInfoLeftRef: React.RefObject<View>;
    sessionStatsRef: React.RefObject<View>;
    warmupPromptRef: React.RefObject<View>;
    firstExerciseCardRef: React.RefObject<View>;
    addExerciseButtonRef: React.RefObject<View>;
    timerSettingsRef: React.RefObject<View>;
};

export const useCoachMarks = ({
    activeSession,
    showWarmupPrompt,
    scrollRef,
    headerProgramButtonRef,
    dayInfoLeftRef,
    sessionStatsRef,
    warmupPromptRef,
    firstExerciseCardRef,
    addExerciseButtonRef,
    timerSettingsRef,
}: UseCoachMarksProps) => {
    const [coachVisible, setCoachVisible] = useState(false);
    const [coachIndex, setCoachIndex] = useState(0);
    const [isScrolling, setIsScrolling] = useState(false);
    const [pendingCoachIndex, setPendingCoachIndex] = useState<number | null>(null);

    const coachSteps = useMemo<CoachMarkStep[]>(() => {
        if (!activeSession) return [];
        const hasExercises = (activeSession.exerciseLogs?.length ?? 0) > 0;
        if (!hasExercises) return [];

        const allSteps: CoachMarkStep[] = [
            {
                id: 'change-program',
                title: '운동 변경',
                description: '운동변경 버튼으로 다른 운동을 선택 할 수 있어요.',
                targetRef: headerProgramButtonRef as React.RefObject<View>,
                placement: 'bottom',
            },
            {
                id: 'change-split',
                title: '분할 변경',
                description: '오늘 분할을 눌러서 분할 내용을 바꿀 수 있어요.',
                targetRef: dayInfoLeftRef as React.RefObject<View>,
                placement: 'bottom',
            },
            {
                id: 'session-stats',
                title: '운동 현황',
                description: '시작시간, 완료시간, 수행시간, 총볼륨, 완료세트를 확인할 수 있어요.',
                targetRef: sessionStatsRef as React.RefObject<View>,
                placement: 'bottom',
            },
            {
                id: 'warmup',
                title: '웜업 휴식',
                description: '웜업 후 선택시 휴식 알람을 받을 수 있어요.',
                targetRef: warmupPromptRef as React.RefObject<View>,
                placement: 'bottom',
            },
            {
                id: 'exercise-card',
                title: '운동 상세 설정',
                description:
                    '운동카드에서 길게 누르거나 무게칸을 선택하면 상세 설정 및 운동 초기화가 가능해요. 원형 버튼을 눌러도 운동 완료 처리가 되고 알람이 발생해요.',
                targetRef: firstExerciseCardRef as React.RefObject<View>,
                placement: 'bottom',
            },
            {
                id: 'add-exercise',
                title: '자유 운동 추가',
                description: '추가로 운동을 더하려면 자유운동 추가를 선택하세요.',
                targetRef: addExerciseButtonRef as React.RefObject<View>,
                placement: 'top',
            },
            {
                id: 'alarm-settings',
                title: '알람 설정',
                description: '알람 발생하는 부분의 톱니바퀴를 눌러 알람음과 진동시간을 상세하게 설정할 수 있어요.',
                targetRef: timerSettingsRef as React.RefObject<View>,
                placement: 'top',
            },
        ];

        // Filter out steps that don't apply to current session state
        return allSteps.filter((step) => {
            // Skip warmup step if session is completed or warmup prompt is not visible
            if (step.id === 'warmup' && (activeSession.status === 'completed' || !showWarmupPrompt)) {
                return false;
            }
            // Skip add-exercise step if session is not in-progress
            if (step.id === 'add-exercise' && activeSession.status !== 'in-progress') {
                return false;
            }
            return true;
        });
    }, [
        activeSession?.exerciseLogs?.length,
        activeSession?.id,
        activeSession?.status,
        showWarmupPrompt,
        headerProgramButtonRef,
        dayInfoLeftRef,
        sessionStatsRef,
        warmupPromptRef,
        firstExerciseCardRef,
        addExerciseButtonRef,
        timerSettingsRef,
    ]);

    const scrollToTarget = useCallback((target: View) => {
        const scrollView = scrollRef.current;
        if (!scrollView || !target) {
            return;
        }
        const targetHandle = findNodeHandle(target);
        const innerRef: any = (scrollView as unknown as { getInnerViewRef?: () => unknown })?.getInnerViewRef?.() ?? null;
        const scrollInnerHandle = (innerRef ? findNodeHandle(innerRef) : findNodeHandle(scrollView)) ?? null;
        if (!targetHandle || !scrollInnerHandle) {
            return;
        }
        UIManager.measureLayout(
            targetHandle,
            scrollInnerHandle,
            () => { },
            (_x, y) => {
                const offset = 100;
                scrollView.scrollTo({ y: Math.max(0, y - offset), animated: true });
            }
        );
    }, [scrollRef]);

    useEffect(() => {
        if (!coachVisible || pendingCoachIndex === null) return;
        const step = coachSteps[pendingCoachIndex];
        if (!step) return;

        setIsScrolling(true);
        const timer = setTimeout(() => {
            if (step.id === 'change-program') {
                scrollRef.current?.scrollTo({ y: 0, animated: true });
            } else if (step.id === 'alarm-settings') {
                // No scroll needed
            } else if (step.targetRef.current) {
                scrollToTarget(step.targetRef.current);
            }

            // 스크롤 애니메이션이 얼추 끝난 후 인덱스 변경 및 오버레이 표시
            setTimeout(() => {
                setCoachIndex(pendingCoachIndex);
                setPendingCoachIndex(null);
                setIsScrolling(false);
            }, 500);
        }, 100);

        return () => clearTimeout(timer);
    }, [coachVisible, pendingCoachIndex, coachSteps, scrollToTarget, scrollRef]);

    const handleCoachNext = useCallback(() => {
        if (coachIndex < coachSteps.length - 1) {
            setPendingCoachIndex(coachIndex + 1);
        } else {
            setCoachVisible(false);
            AsyncStorage.setItem(activeSession ? WORKOUT_COACH_IN_SESSION_KEY : WORKOUT_COACH_KEY, '1').catch(console.error);
        }
    }, [activeSession, coachIndex, coachSteps.length]);

    const handleCoachSkip = useCallback(() => {
        setCoachVisible(false);
        AsyncStorage.setItem(activeSession ? WORKOUT_COACH_IN_SESSION_KEY : WORKOUT_COACH_KEY, '1').catch(console.error);
    }, [activeSession]);

    const handleCoachReplay = useCallback(() => {
        if (!activeSession) {
            Alert.alert('세션을 시작한 후 이용할 수 있어요', '운동 세션을 시작한 다음 다시 시도해 주세요.');
            return;
        }
        const key = WORKOUT_COACH_IN_SESSION_KEY;
        AsyncStorage.removeItem(key).catch(console.error);
        setCoachIndex(0);
        setCoachVisible(true);
    }, [activeSession]);

    return {
        coachVisible,
        coachIndex,
        coachSteps,
        isScrolling,
        handleCoachNext,
        handleCoachSkip,
        handleCoachReplay,
    };
};
