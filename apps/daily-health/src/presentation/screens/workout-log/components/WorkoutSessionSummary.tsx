import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { WorkoutSessionLog } from '../../../../domain/entities/workoutLog';
import { formatCountdown, formatDurationLabel, formatTimeHM } from '../utils/helpers';
import { INTENSITY_LABELS } from '../utils/constants';
import styles from '../styles';

type WorkoutSessionSummaryProps = {
    session: WorkoutSessionLog;
    onUndoCompletion: () => void;
    onResetSession?: () => void;
};

export const WorkoutSessionSummary: React.FC<WorkoutSessionSummaryProps> = ({
    session,
    onUndoCompletion,
    onResetSession,
}) => {
    const isAborted = session.status === 'aborted';
    const startLabel = formatTimeHM(session.startedAt);
    const endLabel = isAborted
        ? '-'
        : session.endedAt != null
            ? formatTimeHM(session.endedAt)
            : session.status === 'in-progress'
                ? '진행 중'
                : '-';
    const durationSeconds =
        !isAborted && session.endedAt != null
            ? Math.max(0, Math.round((session.endedAt - session.startedAt) / 1000))
            : session.status === 'in-progress'
                ? Math.max(0, Math.round((Date.now() - session.startedAt) / 1000))
                : 0;
    const durationLabel = isAborted ? '-' : durationSeconds > 0 ? formatCountdown(durationSeconds) : '-';
    const intensityLabel = session.perceivedIntensity ? INTENSITY_LABELS[session.perceivedIntensity] : '-';

    return (
        <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
                <Text style={styles.summaryTitle}>세션 요약</Text>
                {session.status === 'completed' && (
                    <Pressable style={styles.summaryUndoButton} onPress={onUndoCompletion}>
                        <Text style={styles.summaryUndoText}>완료 취소</Text>
                    </Pressable>
                )}
            </View>
            <View style={styles.summaryGrid}>
                <View style={styles.summaryItem}>
                    <Text style={styles.summaryItemLabel}>시작</Text>
                    <Text style={styles.summaryItemValue}>{startLabel}</Text>
                </View>
                <View style={styles.summaryItem}>
                    <Text style={styles.summaryItemLabel}>종료</Text>
                    <Text style={styles.summaryItemValue}>{endLabel}</Text>
                </View>
                <View style={styles.summaryItem}>
                    <Text style={styles.summaryItemLabel}>수행 시간</Text>
                    <Text style={styles.summaryItemValue}>{durationLabel}</Text>
                </View>
                <View style={styles.summaryItem}>
                    <Text style={styles.summaryItemLabel}>총 볼륨</Text>
                    <Text style={styles.summaryItemValue}>{Math.round(session.stats.totalVolumeKg)}kg</Text>
                </View>
                <View style={styles.summaryItem}>
                    <Text style={styles.summaryItemLabel}>완료 세트</Text>
                    <Text style={styles.summaryItemValue}>
                        {session.stats.completedSets}/{session.stats.totalSets}
                    </Text>
                </View>
                <View style={styles.summaryItem}>
                    <Text style={styles.summaryItemLabel}>체감 강도</Text>
                    <Text style={styles.summaryItemValue}>{intensityLabel}</Text>
                </View>
            </View>
            {session.notes ? (
                <View style={styles.summaryNotes}>
                    <Text style={styles.summaryNotesLabel}>메모</Text>
                    <Text style={styles.summaryNotesText}>{session.notes}</Text>
                </View>
            ) : null}
            {onResetSession && (
                <Pressable style={styles.summaryResetButton} onPress={onResetSession}>
                    <Text style={styles.summaryResetText}>세션 초기화</Text>
                </Pressable>
            )}
        </View>
    );
};

export default WorkoutSessionSummary;
