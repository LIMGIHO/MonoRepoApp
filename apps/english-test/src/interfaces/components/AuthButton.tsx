import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ViewStyle,
  ActivityIndicator,
  Platform,
} from 'react-native';
import Colors from '@shared/constants/Colors';

interface AuthButtonProps {
  provider: 'google' | 'apple' | 'anonymous';
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}

export const AuthButton: React.FC<AuthButtonProps> = ({
  provider,
  onPress,
  loading = false,
  disabled = false,
  style,
}) => {
  const getButtonConfig = () => {
    switch (provider) {
      case 'google':
        return {
          title: 'Google로 로그인',
          backgroundColor: '#4285F4',
          textColor: '#FFFFFF',
        };
      case 'apple':
        return {
          title: 'Apple로 로그인',
          backgroundColor: '#000000',
          textColor: '#FFFFFF',
        };
      case 'anonymous':
        return {
          title: '익명으로 시작하기',
          backgroundColor: Colors.light.tabIconDefault,
          textColor: '#FFFFFF',
        };
      default:
        return {
          title: '로그인',
          backgroundColor: Colors.light.tint,
          textColor: '#FFFFFF',
        };
    }
  };

  const config = getButtonConfig();
  const isDisabled = disabled || loading;

  const buttonStyle = [
    styles.button,
    { backgroundColor: config.backgroundColor },
    isDisabled && styles.disabled,
    style,
  ];

  const textStyle = [
    styles.text,
    { color: config.textColor },
    isDisabled && styles.disabledText,
  ];

  return (
    <TouchableOpacity
      style={buttonStyle}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator color={config.textColor} size="small" />
      ) : (
        <Text style={textStyle}>{config.title}</Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    marginVertical: 8,
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  disabledText: {
    opacity: 0.7,
  },
});
