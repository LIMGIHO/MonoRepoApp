import React, { useState, useEffect } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ViewStyle,
  Animated,
} from 'react-native';
import Colors from '@shared/constants/Colors';
import { useCheckinStore } from '@application/store';
import { getKstDateString } from '@shared/utils/date';

interface CheckinButtonProps {
  style?: ViewStyle;
  onCheckin?: (success: boolean) => void;
}

export const CheckinButton: React.FC<CheckinButtonProps> = ({
  style,
  onCheckin,
}) => {
  const { checkIn, isCheckedIn } = useCheckinStore();
  const [isAnimating, setIsAnimating] = useState(false);
  const scaleAnim = new Animated.Value(1);
  
  const today = getKstDateString();
  const isAlreadyCheckedIn = isCheckedIn(today);

  const handlePress = () => {
    if (isAlreadyCheckedIn || isAnimating) {
      return;
    }

    setIsAnimating(true);

    // 버튼 애니메이션
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1.05,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setIsAnimating(false);
    });

    // 체크인 실행
    const success = checkIn(today);
    onCheckin?.(success);
  };

  const buttonStyle = [
    styles.button,
    isAlreadyCheckedIn ? styles.checkedIn : styles.available,
    style,
  ];

  const textStyle = [
    styles.text,
    isAlreadyCheckedIn ? styles.checkedInText : styles.availableText,
  ];

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        style={buttonStyle}
        onPress={handlePress}
        disabled={isAlreadyCheckedIn || isAnimating}
        activeOpacity={0.8}
      >
        <Text style={textStyle}>
          {isAlreadyCheckedIn ? '✓ 학습 완료' : '학습 완료'}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderWidth: 2,
  },
  available: {
    backgroundColor: Colors.light.tint,
    borderColor: Colors.light.tint,
  },
  checkedIn: {
    backgroundColor: '#22C55E',
    borderColor: '#22C55E',
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  availableText: {
    color: Colors.light.background,
  },
  checkedInText: {
    color: Colors.light.background,
  },
});
