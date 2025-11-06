import React, { useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import Colors from '@shared/constants/Colors';

export type ToastType = 'error' | 'success' | 'warning' | 'info';

interface ErrorToastProps {
  visible: boolean;
  message: string;
  type?: ToastType;
  duration?: number;
  onHide: () => void;
  onPress?: () => void;
  actionText?: string;
}

const { width } = Dimensions.get('window');

export const ErrorToast: React.FC<ErrorToastProps> = ({
  visible,
  message,
  type = 'error',
  duration = 4000,
  onHide,
  onPress,
  actionText,
}) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(-100)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isVisibleRef = useRef(false);

  const hideToast = useCallback(() => {
    if (!isVisibleRef.current) {
      return;
    }
    isVisibleRef.current = false;

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: -100,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onHide();
    });
  }, [fadeAnim, onHide, slideAnim]);

  useEffect(() => {
    if (visible) {
      isVisibleRef.current = true;
    }

    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();

      timeoutRef.current = setTimeout(() => {
        hideToast();
      }, duration);
    } else {
      isVisibleRef.current = false;
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: -100,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [visible, duration, hideToast, fadeAnim, slideAnim]);

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else {
      hideToast();
    }
  };

  if (!visible) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.container,
        styles[type],
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <TouchableOpacity
        style={styles.touchable}
        onPress={handlePress}
        activeOpacity={0.8}
      >
        <View style={styles.content}>
          <Text style={[styles.message, styles[`${type}Text`]]}>
            {message}
          </Text>
          {actionText && (
            <Text style={[styles.action, styles[`${type}Action`]]}>
              {actionText}
            </Text>
          )}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 50,
    left: 16,
    right: 16,
    zIndex: 9999,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  touchable: {
    width: '100%',
  },
  content: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  message: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  action: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 12,
  },

  // Toast types
  error: {
    backgroundColor: '#FEF2F2',
    borderLeftWidth: 4,
    borderLeftColor: '#EF4444',
  },
  success: {
    backgroundColor: '#F0FDF4',
    borderLeftWidth: 4,
    borderLeftColor: '#22C55E',
  },
  warning: {
    backgroundColor: '#FFFBEB',
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
  },
  info: {
    backgroundColor: '#EFF6FF',
    borderLeftWidth: 4,
    borderLeftColor: '#3B82F6',
  },

  // Text colors
  errorText: {
    color: '#991B1B',
  },
  successText: {
    color: '#166534',
  },
  warningText: {
    color: '#92400E',
  },
  infoText: {
    color: '#1E40AF',
  },

  // Action colors
  errorAction: {
    color: '#DC2626',
  },
  successAction: {
    color: '#16A34A',
  },
  warningAction: {
    color: '#D97706',
  },
  infoAction: {
    color: '#2563EB',
  },
});
