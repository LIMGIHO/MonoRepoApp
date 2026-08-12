import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { HourglassVisual } from './hourglassVisual';

type Props = {
  visible: boolean;
  faceFlipEnabled: boolean;
  verticalInversionEnabled: boolean;
  /** 닫을 때 '다시 보지 않기'가 켜져 있었는지 알려준다. */
  onClose: (dontShowAgain: boolean) => void;
};

const HOLD_MS = 900;
const TURN_MS = 900;

/**
 * 글로 적어둔 안내는 잘 읽히지 않는다. 실제로 어떤 동작인지 눈으로 보여준다.
 * 상하 반전은 화면 안에서 180도 돌리고, 앞뒤 뒤집기는 Y축으로 넘겨 구분한다.
 */
export const HourglassGestureIntro: React.FC<Props> = ({
  visible,
  faceFlipEnabled,
  verticalInversionEnabled,
  onClose,
}) => {
  const spin = useRef(new Animated.Value(0)).current;
  const flip = useRef(new Animated.Value(0)).current;
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;

    const turn = (value: Animated.Value) => Animated.sequence([
      Animated.delay(HOLD_MS),
      Animated.timing(value, {
        toValue: 1,
        duration: TURN_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(HOLD_MS),
      Animated.timing(value, {
        toValue: 0,
        duration: TURN_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    const steps = [
      verticalInversionEnabled ? turn(spin) : null,
      faceFlipEnabled ? turn(flip) : null,
    ].filter(Boolean) as Animated.CompositeAnimation[];

    if (steps.length === 0) return undefined;

    const loop = Animated.loop(Animated.sequence(steps));
    loop.start();
    return () => {
      loop.stop();
      spin.setValue(0);
      flip.setValue(0);
    };
  }, [faceFlipEnabled, flip, spin, verticalInversionEnabled, visible]);

  const spinStyle = {
    transform: [{
      rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }),
    }],
  };
  const flipStyle = {
    transform: [{
      rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }),
    }],
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => onClose(dontShowAgain)}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>폰을 뒤집으면 알람이 시작돼요</Text>

          {verticalInversionEnabled && (
            <View style={styles.step}>
              <Animated.View style={spinStyle}>
                <HourglassVisual
                  remainingMs={1}
                  plannedDurationMs={1}
                  running={false}
                  animationTimeMs={0}
                  height={120}
                />
              </Animated.View>
              <Text style={styles.stepLabel}>위아래 뒤집기</Text>
              <Text style={styles.stepHint}>바닥에 둔 채 반 바퀴 돌려도 돼요</Text>
            </View>
          )}

          {faceFlipEnabled && (
            <View style={styles.step}>
              <Animated.View style={flipStyle}>
                <HourglassVisual
                  remainingMs={1}
                  plannedDurationMs={1}
                  running={false}
                  animationTimeMs={0}
                  height={120}
                />
              </Animated.View>
              <Text style={styles.stepLabel}>앞뒤 뒤집기</Text>
              <Text style={styles.stepHint}>화면이 바닥을 향하도록 엎어요</Text>
            </View>
          )}

          <Pressable
            accessibilityLabel="다시 보지 않기"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: dontShowAgain }}
            hitSlop={10}
            onPress={() => setDontShowAgain((current) => !current)}
            style={styles.checkRow}
          >
            <View style={[styles.checkBox, dontShowAgain && styles.checkBoxOn]}>
              {dontShowAgain && <Text style={styles.checkMark}>✓</Text>}
            </View>
            <Text style={styles.checkLabel}>다시 보지 않기</Text>
          </Pressable>

          <Pressable
            accessibilityLabel="안내 닫기"
            onPress={() => onClose(dontShowAgain)}
            style={styles.closeButton}
          >
            <Text style={styles.closeButtonText}>알겠어요</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.82)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: '#111827', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 24 },
  title: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  step: { alignItems: 'center', marginTop: 18 },
  stepLabel: { color: '#B7F7D0', fontSize: 15, fontWeight: '700', marginTop: 10 },
  stepHint: { color: '#9CA3AF', fontSize: 12, marginTop: 3 },
  checkRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', marginTop: 22, paddingVertical: 6 },
  checkBox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: '#4B5563', alignItems: 'center', justifyContent: 'center' },
  checkBoxOn: { backgroundColor: '#27AE60', borderColor: '#27AE60' },
  checkMark: { color: '#04140A', fontSize: 14, fontWeight: '900' },
  checkLabel: { color: '#D1D5DB', fontSize: 14, marginLeft: 9 },
  closeButton: { marginTop: 14, borderRadius: 12, backgroundColor: '#27AE60', alignItems: 'center', paddingVertical: 14 },
  closeButtonText: { color: '#04140A', fontSize: 16, fontWeight: '800' },
});
