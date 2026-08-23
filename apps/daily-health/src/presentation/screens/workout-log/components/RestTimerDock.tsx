import React, { useCallback, useMemo, useState } from 'react';
import { Modal, PanResponder, Pressable, Text, View } from 'react-native';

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
  alarmVolume: number;
  onSelectAlarmVolume: (value: number) => void;
  oneHandEnabled: boolean;
  preferLeftHand: boolean;
  vibrationDurationMs: number;
  vibrationOptions: readonly number[];
  onSelectVibrationDuration: (value: number) => void;
  defaultRestSeconds: number;
  onAdjustDefaultRestSeconds: (delta: number) => void;
  settingsRef?: React.Ref<View>;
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
  alarmVolume,
  onSelectAlarmVolume,
  oneHandEnabled,
  preferLeftHand,
  vibrationDurationMs,
  vibrationOptions,
  onSelectVibrationDuration,
  defaultRestSeconds,
  onAdjustDefaultRestSeconds,
  settingsRef,
}) => {
  const [settingsVisible, setSettingsVisible] = useState(false);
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
            onOpenSettings={() => setSettingsVisible(true)}
            settingsRef={settingsRef}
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

      <Modal visible={settingsVisible} transparent animationType="fade" onRequestClose={() => setSettingsVisible(false)}>
        <Pressable style={styles.timerSettingsOverlay} onPress={() => setSettingsVisible(false)}>
          <Pressable style={styles.timerSettingsCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.timerSettingsTitle}>타이머 설정</Text>

            <View style={styles.timerSettingsSection}>
              <Text style={styles.timerSettingsLabel}>진동 시간</Text>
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

            <View style={styles.timerSettingsSection}>
              <Text style={styles.timerSettingsLabel}>기본 휴식 시간</Text>
              <View style={styles.vibrationChips}>
                <Pressable style={styles.vibrationChip} onPress={() => onAdjustDefaultRestSeconds(-15)}>
                  <Text style={styles.vibrationChipLabel}>-15s</Text>
                </Pressable>
                <View style={[styles.vibrationChip, styles.vibrationChipActive]}>
                  <Text style={[styles.vibrationChipLabel, styles.vibrationChipLabelActive]}>{defaultRestSeconds}s</Text>
                </View>
                <Pressable style={styles.vibrationChip} onPress={() => onAdjustDefaultRestSeconds(15)}>
                  <Text style={styles.vibrationChipLabel}>+15s</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.timerSettingsSection}>
              <Pressable
                style={[
                  styles.alertCheckbox,
                  alarmSoundEnabled && styles.alertCheckboxChecked,
                ]}
                onPress={onToggleAlarm}
              >
                <View style={[styles.alertCheckboxBox, alarmSoundEnabled && styles.alertCheckboxBoxChecked]} />
                <Text style={styles.alertCheckboxLabel}>알람음</Text>
              </Pressable>
            </View>

            {alarmSoundEnabled ? (
              <View style={styles.timerSettingsSection}>
                <Text style={styles.timerSettingsLabel}>알람 볼륨</Text>
                <AlarmVolumeGauge volume={alarmVolume} onChange={onSelectAlarmVolume} />
              </View>
            ) : null}

            <Pressable style={styles.timerSettingsClose} onPress={() => setSettingsVisible(false)}>
              <Text style={styles.timerSettingsCloseText}>닫기</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const AlarmVolumeGauge: React.FC<{ volume: number; onChange: (value: number) => void }> = ({ volume, onChange }) => {
  const [trackWidth, setTrackWidth] = useState(0);
  const updateFromPosition = useCallback((positionX: number) => {
    if (trackWidth <= 0) return;
    const next = Math.round(Math.min(1, Math.max(0, positionX / trackWidth)) * 100) / 100;
    onChange(next);
  }, [onChange, trackWidth]);
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // 운동 탭 전환용 상위 스와이프보다 게이지가 먼저 터치를 가져간다.
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => updateFromPosition(event.nativeEvent.locationX),
        onPanResponderMove: (event) => updateFromPosition(event.nativeEvent.locationX),
      }),
    [updateFromPosition]
  );

  return (
    <View>
      <View
        style={{ height: 36, justifyContent: 'center' }}
        onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
        {...panResponder.panHandlers}
      >
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#263244', overflow: 'hidden' }}>
          <View style={{ width: `${volume * 100}%`, height: '100%', backgroundColor: '#27AE60' }} />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${volume * 100}%`,
            marginLeft: -10,
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: '#F9FAFB',
            borderWidth: 3,
            borderColor: '#27AE60',
          }}
        />
      </View>
      <Text style={styles.vibrationChipLabel}>{Math.round(volume * 100)}%</Text>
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
  onOpenSettings,
  settingsRef,
}: {
  restTimer: RestTimerState;
  activeRestSeconds: number;
  onRestart: () => void;
  onAdjust: (delta: number) => void;
  onSkip: () => void;
  alignRight: boolean;
  gaugeProgress: number;
  totalDuration: number;
  onOpenSettings: () => void;
  settingsRef?: React.Ref<View>;
}) => (
  <>
    <View style={[styles.restTimerLeft, alignRight && styles.restTimerLeftOpposite]}>
      <View style={[styles.restTimerLabelRow, alignRight && styles.restTimerLabelRowRight]}>
        <Text style={[styles.restTimerLabel, alignRight && styles.restTimerLabelOpposite]}>{restTimer.exerciseName}</Text>
        <Pressable style={styles.timerSettingsButton} onPress={onOpenSettings} ref={settingsRef}>
          <Text style={styles.timerSettingsButtonText}>⚙</Text>
        </Pressable>
      </View>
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
