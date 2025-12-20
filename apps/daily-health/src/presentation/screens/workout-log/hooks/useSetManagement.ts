import { useCallback, useState } from 'react';
import type { WorkoutExerciseLog, WorkoutSessionLog, WorkoutSetLog } from '../../../../domain/entities/workoutLog';
import type { EditingSetState } from '../types';

type UseSetManagementProps = {
    activeSession: WorkoutSessionLog | undefined;
    sessionId: string | null;
    updateSession: (
        sessionId: string,
        updater: (session: WorkoutSessionLog) => WorkoutSessionLog
    ) => void;
};

export const useSetManagement = ({ activeSession, sessionId, updateSession }: UseSetManagementProps) => {
    const [editingSet, setEditingSet] = useState<EditingSetState>(null);

    const editingSetData = editingSet
        ? (() => {
            const exercise = activeSession?.exerciseLogs.find((ex) => ex.id === editingSet.exerciseId);
            const setLog = exercise?.setLogs.find((set) => set.id === editingSet.setId);
            return exercise && setLog ? { exercise, setLog } : null;
        })()
        : null;

    const handleLongPressSet = useCallback((exerciseId: string, setId: string) => {
        setEditingSet((prev) => {
            if (prev && prev.exerciseId === exerciseId && prev.setId === setId) {
                return null;
            }
            return { exerciseId, setId };
        });
    }, []);

    const handleModalCommitMetric = useCallback(
        (field: 'actualWeightKg' | 'actualReps', value: number) => {
            if (!editingSet || !sessionId) {
                return;
            }
            updateSession(sessionId, (session) => ({
                ...session,
                exerciseLogs: session.exerciseLogs.map((exercise) => {
                    if (exercise.id !== editingSet.exerciseId) {
                        return exercise;
                    }
                    return {
                        ...exercise,
                        setLogs: exercise.setLogs.map((set) => (set.id === editingSet.setId ? { ...set, [field]: value } : set)),
                    };
                }),
            }));
        },
        [editingSet, sessionId, updateSession]
    );

    const handleModalResetProgress = useCallback(() => {
        if (!editingSet || !sessionId) {
            return;
        }
        updateSession(sessionId, (session) => ({
            ...session,
            exerciseLogs: session.exerciseLogs.map((exercise) => {
                if (exercise.id !== editingSet.exerciseId) {
                    return exercise;
                }
                return {
                    ...exercise,
                    setLogs: exercise.setLogs.map((set) =>
                        set.id === editingSet.setId
                            ? {
                                ...set,
                                status: 'pending',
                                actualReps: set.targetReps,
                                actualWeightKg: set.targetWeightKg,
                            }
                            : set
                    ),
                };
            }),
        }));
        setEditingSet(null);
    }, [editingSet, sessionId, updateSession]);

    const handleDismissEditingSet = useCallback(() => {
        setEditingSet(null);
    }, []);

    const handleApplyProgression = useCallback(
        (exerciseId: string) => {
            if (!sessionId || !activeSession) return;
            updateSession(sessionId, (session) => ({
                ...session,
                exerciseLogs: session.exerciseLogs.map((exercise) => {
                    if (exercise.id !== exerciseId) return exercise;
                    const progression = exercise.progression ?? {
                        weightDelta: exercise.weightIncrementKg ?? 0,
                        repsDelta: exercise.repsIncrement ?? 0,
                        timeDelta: exercise.timeIncrementSeconds ?? 0,
                        applied: false,
                    };
                    const weightDelta = (progression.weightDelta ?? 0) || (exercise.weightIncrementKg ?? 0);
                    const repsDelta = (progression.repsDelta ?? 0) || (exercise.repsIncrement ?? 0);
                    const timeDelta = (progression.timeDelta ?? 0) || (exercise.timeIncrementSeconds ?? 0);
                    const metricType = exercise.metricType ?? 'weight';
                    const nextApplied = !progression.applied;
                    return {
                        ...exercise,
                        progression: {
                            ...progression,
                            applied: nextApplied,
                        },
                        setLogs: exercise.setLogs.map((set) => {
                            if (metricType === 'weight') {
                                return {
                                    ...set,
                                    actualWeightKg: nextApplied ? set.actualWeightKg + weightDelta : set.actualWeightKg - weightDelta,
                                    targetWeightKg: nextApplied ? set.targetWeightKg + weightDelta : set.targetWeightKg - weightDelta,
                                };
                            }
                            if (metricType === 'reps') {
                                return {
                                    ...set,
                                    actualReps: nextApplied ? set.actualReps + repsDelta : set.actualReps - repsDelta,
                                    targetReps: nextApplied ? set.targetReps + repsDelta : set.targetReps - repsDelta,
                                };
                            }
                            if (metricType === 'time') {
                                return {
                                    ...set,
                                    actualReps: nextApplied ? set.actualReps + timeDelta : set.actualReps - timeDelta,
                                    targetReps: nextApplied ? set.targetReps + timeDelta : set.targetReps - timeDelta,
                                };
                            }
                            return set;
                        }),
                    };
                }),
            }));
        },
        [activeSession, sessionId, updateSession]
    );

    return {
        editingSet,
        editingSetData,
        handleLongPressSet,
        handleModalCommitMetric,
        handleModalResetProgress,
        handleDismissEditingSet,
        handleApplyProgression,
    };
};
