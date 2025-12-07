import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { createId } from '../../../../utils/id';
import { resolveImageKeyFromPreset } from '../../../../domain/exerciseImageKeys';
import type { WorkoutSessionLog, WorkoutExerciseLog, WorkoutSetLog } from '../../../../domain/entities/workoutLog';
import type { PresetExercise } from '../../../../domain/entities/program';

type UseExerciseManagementProps = {
    sessionId: string | null;
    updateSession: (sessionId: string, updater: (session: WorkoutSessionLog) => WorkoutSessionLog) => void;
    programs: any[];
    presets: typeof import('../../../../domain/constants/exerciseCatalog').EXERCISE_PRESETS;
    selectedProgram: any;
};

export const useExerciseManagement = ({
    sessionId,
    updateSession,
    programs,
    presets,
    selectedProgram,
}: UseExerciseManagementProps) => {
    const [addExerciseVisible, setAddExerciseVisible] = useState(false);
    const [newExerciseName, setNewExerciseName] = useState('');
    const [newExerciseSets, setNewExerciseSets] = useState(3);
    const [newExerciseReps, setNewExerciseReps] = useState(10);
    const [newExerciseWeight, setNewExerciseWeight] = useState(0);

    const allExerciseNames = (() => {
        const names = new Set<string>(['런닝']);
        programs.forEach((p) => p.days.forEach((d: any) => d.exercises.forEach((e: any) => names.add(e.name))));
        return Array.from(names).sort();
    })();

    const resetAddExerciseForm = useCallback(() => {
        setNewExerciseName('');
        setNewExerciseSets(3);
        setNewExerciseReps(10);
        setNewExerciseWeight(0);
    }, []);

    const handleOpenAddExerciseModal = useCallback(() => {
        resetAddExerciseForm();
        setAddExerciseVisible(true);
    }, [resetAddExerciseForm]);

    const handleCloseAddExerciseModal = useCallback(() => {
        setAddExerciseVisible(false);
        resetAddExerciseForm();
    }, [resetAddExerciseForm]);

    const handleConfirmAddExercise = useCallback(() => {
        if (!sessionId) {
            return;
        }
        const trimmedName = newExerciseName.trim();
        if (!trimmedName) {
            Alert.alert('운동 이름을 입력해주세요.');
            return;
        }
        const parsedSets = Math.max(1, Math.min(12, newExerciseSets || 3));
        const parsedReps = Math.max(1, Math.min(50, newExerciseReps || 10));
        const parsedWeight = Math.max(0, Math.round((newExerciseWeight || 0) * 10) / 10);

        // 이름이 일치하는 기존 운동(현재 프로그램) 또는 프리셋을 찾아서 아이콘/기록 기준을 복원한다.
        const templateFromProgram =
            selectedProgram?.days.flatMap((day: any) => day.exercises).find((ex: any) => ex.name === trimmedName) ?? null;
        const presetMatch = presets.find((preset) => preset.name === trimmedName) ?? null;
        const metricType = templateFromProgram?.metricType ?? 'weight';
        const imageKey = templateFromProgram?.imageKey ?? (presetMatch ? resolveImageKeyFromPreset(presetMatch.id) : 'custom');

        updateSession(sessionId, (session: WorkoutSessionLog) => {
            const setLogs: WorkoutSetLog[] = Array.from({ length: parsedSets }).map((_, index) => ({
                id: createId('set'),
                setNumber: index + 1,
                status: 'pending',
                targetReps: parsedReps,
                actualReps: parsedReps,
                targetWeightKg: parsedWeight,
                actualWeightKg: parsedWeight,
            }));
            const newExercise = {
                id: createId('exercise'),
                name: trimmedName,
                notes: null,
                restSeconds: 90,
                weightIncrementKg: null,
                imageKey,
                metricType,
                setLogs,
            } as WorkoutExerciseLog;
            return {
                ...session,
                exerciseLogs: [...session.exerciseLogs, newExercise],
            };
        });
        handleCloseAddExerciseModal();
    }, [
        handleCloseAddExerciseModal,
        newExerciseName,
        newExerciseReps,
        newExerciseSets,
        newExerciseWeight,
        presets,
        resetAddExerciseForm,
        selectedProgram?.days,
        sessionId,
        updateSession,
    ]);

    const handleRemoveExercise = useCallback(
        (exerciseId: string) => {
            if (!sessionId) {
                return;
            }
            updateSession(sessionId, (session) => ({
                ...session,
                exerciseLogs: session.exerciseLogs.filter((ex) => ex.id !== exerciseId),
            }));
        },
        [sessionId, updateSession]
    );

    return {
        addExerciseVisible,
        newExerciseName,
        newExerciseSets,
        newExerciseReps,
        newExerciseWeight,
        allExerciseNames,
        setNewExerciseName,
        setNewExerciseSets,
        setNewExerciseReps,
        setNewExerciseWeight,
        handleOpenAddExerciseModal,
        handleCloseAddExerciseModal,
        handleConfirmAddExercise,
        handleRemoveExercise,
    };
};
