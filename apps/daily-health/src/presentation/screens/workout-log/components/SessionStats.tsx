import React from 'react';
import { Text, View } from 'react-native';

import type { WorkoutSessionLog } from '../../../../domain/entities/workoutLog';
import styles from '../styles';
import { formatDurationLabel, formatTimeHM } from '../utils/helpers';

type Props = {
  session: WorkoutSessionLog;
};

export const SessionStats: React.FC<Props> = ({ session }) => {
  const startLabel = formatTimeHM(session.startedAt);
  const isAborted = session.status === 'aborted';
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
  const durationLabel = isAborted ? '-' : durationSeconds > 0 ? formatDurationLabel(durationSeconds) : '-';

  return (
    <View style={styles.timingRow}>
      <View style={styles.timingCard}>
        <Text style={styles.timingLabel}>시작</Text>
        <Text style={styles.timingValue}>{startLabel}</Text>
      </View>
      <View style={styles.timingCard}>
        <Text style={styles.timingLabel}>완료</Text>
        <Text style={styles.timingValue}>{endLabel}</Text>
      </View>
      <View style={styles.timingCard}>
        <Text style={styles.timingLabel}>수행 시간</Text>
        <Text style={styles.timingValue}>{durationLabel}</Text>
      </View>
    </View>
  );
};

export default SessionStats;
