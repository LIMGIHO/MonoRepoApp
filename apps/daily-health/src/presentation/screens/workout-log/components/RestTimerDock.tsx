import React from 'react';
import { Pressable, Text, View } from 'react-native';

import styles from '../styles';
import type { RestTimerState } from '../types';
import { formatCountdown } from '../utils/helpers';

type Props = {
  restTimer: RestTimerState | null;
  restCompleteMessage: string | null;
  onRestart: () => void;
  onAdjust: (delta: number) => void;
  onSkip: () => void;
  onDismissMessage: () => void;
  alarmSoundEnabled: boolean;
  onToggleAlarm: () => void;
  oneHandEnabled: boolean;
  preferLeftHand: boolean;
  vibrationDurationMs: number;
  vibrationOptions: readonly number[];
  onSelectVibrationDuration: (value: number) => void;
};

export const RestTimerDock: React.FC<Props> = ({
  restTimer,
  restCompleteMessage,
  onRestart,
  onAdjust,
  onSkip,
  onDismissMessage,
  alarmSoundEnabled,
  onToggleAlarm,
  oneHandEnabled,
  preferLeftHand,
  vibrationDurationMs,
  vibrationOptions,
  onSelectVibrationDuration,
}) => {
  const activeRestSeconds = restTimer?.secondsRemaining ?? 0;
  const totalDuration = restTimer?.duration ?? 0;
  const gaugeProgress = restTimer && totalDuration > 0 ? activeRestSeconds / totalDuration : 0;
  return (
    <View
      style={[
        styles.alertDock,
        oneHandEnabled && (preferLeftHand ? styles.alertDockRight : styles.alertDockLeft),
      ]}
    >
      {restTimer ? (
        <View
          style={[
            styles.restTimerCard,
            oneHandEnabled && (preferLeftHand ? styles.restTimerCardLeft : styles.restTimerCardRight),
          ]}
        >
          <TimerContent
            restTimer={restTimer}
            activeRestSeconds={activeRestSeconds}
            onRestart={onRestart}
            onAdjust={onAdjust}
            onSkip={onSkip}
            alignRight={oneHandEnabled && preferLeftHand}
            gaugeProgress={gaugeProgress}
            totalDuration={totalDuration}
          />
        </View>
      ) : null}
      {restCompleteMessage ? (
        <View style={styles.restCompleteBanner}>
          <Text style={styles.restCompleteText}>{restCompleteMessage}</Text>
          <Pressable onPress={onDismissMessage}>
            <Text style={styles.restCompleteDismiss}>확인</Text>
          </Pressable>
        </View>
      ) : null}
      <View
        style={[
          styles.alertDockHeader,
          oneHandEnabled && (preferLeftHand ? styles.alertDockAlignRight : styles.alertDockAlignLeft),
        ]}
      >
        <Text style={[styles.alertDockTitle, oneHandEnabled && preferLeftHand && styles.alertDockTextRight]}>휴식 알림</Text>
        <Text style={[styles.alertDockHelper, oneHandEnabled && preferLeftHand && styles.alertDockTextRight]}>
          기본은 진동이며, 필요 시 알람음을 함께 재생할 수 있어요.
        </Text>
        <Pressable
          style={[
            styles.alertCheckbox,
            alarmSoundEnabled && styles.alertCheckboxChecked,
            oneHandEnabled && preferLeftHand ? styles.alertCheckboxRightAligned : styles.alertCheckboxLeftAligned,
          ]}
          onPress={onToggleAlarm}
        >
          <View style={[styles.alertCheckboxBox, alarmSoundEnabled && styles.alertCheckboxBoxChecked]} />
          <Text
            style={[
              styles.alertCheckboxLabel,
              oneHandEnabled && preferLeftHand ? styles.alertDockTextRight : undefined,
            ]}
          >
            알람음 강제 재생
          </Text>
        </Pressable>
        <View style={styles.vibrationRow}>
          <Text style={[styles.alertCheckboxLabel, styles.vibrationLabel]}>진동 시간</Text>
          <View style={styles.vibrationChips}>
            {vibrationOptions.map((option) => (
              <Pressable
                key={option}
                style={[
                  styles.vibrationChip,
                  vibrationDurationMs === option && styles.vibrationChipActive,
                ]}
                onPress={() => onSelectVibrationDuration(option)}
              >
                <Text
                  style={[
                    styles.vibrationChipLabel,
                    vibrationDurationMs === option && styles.vibrationChipLabelActive,
                  ]}
                >
                  {option / 1000}s
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
};

const TimerContent = ({
  restTimer,
  activeRestSeconds,
  onRestart,
  onAdjust,
  onSkip,
  alignRight,
  gaugeProgress,
  totalDuration,
}: {
  restTimer: RestTimerState;
  activeRestSeconds: number;
  onRestart: () => void;
  onAdjust: (delta: number) => void;
  onSkip: () => void;
  alignRight: boolean;
  gaugeProgress: number;
  totalDuration: number;
}) => (
  <>
    <View style={[styles.restTimerLeft, alignRight && styles.restTimerLeftOpposite]}>
      <Text style={[styles.restTimerLabel, alignRight && styles.restTimerLabelOpposite]}>{restTimer.exerciseName}</Text>
      <View style={styles.restTimerGaugeTrack}>
        <View style={[styles.restTimerGaugeFill, { width: `${Math.min(100, Math.max(0, gaugeProgress * 100))}%` }]} />
      </View>
      <View style={[styles.restTimerCountdownRow, alignRight && styles.restTimerCountdownRowRight]}>
        <Text style={[styles.restTimerCountdown, alignRight && styles.restTimerCountdownOpposite]}>
          {formatCountdown(activeRestSeconds)}
        </Text>
        <Text style={styles.restTimerDurationLabel}>/{formatCountdown(totalDuration)}</Text>
      </View>
    </View>
    <View style={[styles.restTimerGrid, alignRight ? styles.restTimerGridRightAligned : styles.restTimerGridLeftAligned]}>
      <Pressable style={[styles.restTimerGridButton, styles.restTimerPrimary]} onPress={onRestart}>
        <Text style={styles.restTimerControlText}>재시작</Text>
      </Pressable>
      <Pressable style={styles.restTimerGridButton} onPress={() => onAdjust(10)}>
        <Text style={styles.restTimerControlText}>+10s</Text>
      </Pressable>
      <Pressable style={[styles.restTimerGridButton, styles.restTimerDanger]} onPress={onSkip}>
        <Text style={styles.restTimerControlText}>건너뛰기</Text>
      </Pressable>
      <Pressable style={styles.restTimerGridButton} onPress={() => onAdjust(-10)}>
        <Text style={styles.restTimerControlText}>-10s</Text>
      </Pressable>
    </View>
  </>
);

export default RestTimerDock;
