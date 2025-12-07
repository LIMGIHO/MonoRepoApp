import { useCallback, useMemo, useRef } from 'react';
import type { WorkoutExerciseLog, WorkoutSessionLog } from '../../../../domain/entities/workoutLog';

type UseWarmupProps = {
    activeSession: WorkoutSessionLog | undefined;
    sessionId: string | null;
    restTimer: { restTimer: any };
    startRestTimer: (exercise: WorkoutExerciseLog, setId: string) => void;
};

export const useWarmup = ({ activeSession, sessionId, restTimer, startRestTimer }: UseWarmupProps) => {
    const warmupUsedSessionsRef = useRef<Record<string, boolean>>({});

    const warmupCandidateExercise = useMemo(() => {
        if (!activeSession || activeSession.status !== 'in-progress') {
            return null;
        }
        const firstExercise = activeSession.exerciseLogs?.[0];
        if (!firstExercise) {
            return null;
        }
        const firstSet = firstExercise.setLogs?.[0];
        if (!firstSet || firstSet.status !== 'pending') {
            return null;
        }
        return firstExercise;
    }, [activeSession]);

    const handleStartWarmupRest = useCallback(() => {
        if (!warmupCandidateExercise || !sessionId) {
            return;
        }
        const warmupSetId = warmupCandidateExercise.setLogs[0]?.id ?? `warmup-${warmupCandidateExercise.id}`;
        startRestTimer(warmupCandidateExercise, warmupSetId);
        warmupUsedSessionsRef.current[sessionId] = true;
    }, [sessionId, startRestTimer, warmupCandidateExercise]);

    const showWarmupPrompt = Boolean(
        warmupCandidateExercise && !restTimer.restTimer && sessionId && !warmupUsedSessionsRef.current[sessionId]
    );

    return {
        warmupCandidateExercise,
        showWarmupPrompt,
        handleStartWarmupRest,
    };
};
