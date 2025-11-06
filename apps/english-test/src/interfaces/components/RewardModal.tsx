import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '@shared/constants/Colors';
import { Button } from './Button';
import { TurnstileWidget } from './TurnstileWidget';
import { LoadingSpinner } from './LoadingSpinner';
import { useRewardStore } from '@application/store';

interface RewardModalProps {
  visible: boolean;
  onClose: () => void;
  onRewardClaimed: (token: string, quota: number) => void;
}

const TURNSTILE_SITE_KEY = 'YOUR_TURNSTILE_SITE_KEY'; // 실제 프로젝트에서는 환경변수로 관리

export const RewardModal: React.FC<RewardModalProps> = ({
  visible,
  onClose,
  onRewardClaimed,
}) => {
  const [step, setStep] = useState<'intro' | 'ad' | 'turnstile' | 'success'>('intro');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const { claimReward, isLoading } = useRewardStore();

  const handleStartProcess = () => {
    // 실제 구현에서는 광고 SDK를 여기서 호출
    setStep('ad');
    
    // 광고 시청 시뮬레이션 (3초 후 완료)
    setTimeout(() => {
      setStep('turnstile');
    }, 3000);
  };

  const handleTurnstileSuccess = async (token: string) => {
    setTurnstileToken(token);
    
    try {
      const success = await claimReward(token);
      if (success) {
        const { token: rewardToken, quota } = useRewardStore.getState();
        setStep('success');
        onRewardClaimed(rewardToken!, quota);
      } else {
        Alert.alert('오류', '보상 토큰을 받는데 실패했습니다.');
        onClose();
      }
    } catch (error) {
      Alert.alert('오류', '보상 토큰을 받는데 실패했습니다.');
      onClose();
    }
  };

  const handleTurnstileError = (error: string) => {
    Alert.alert('보안 검증 실패', error);
    onClose();
  };

  const handleClose = () => {
    setStep('intro');
    setTurnstileToken(null);
    onClose();
  };

  const renderStep = () => {
    switch (step) {
      case 'intro':
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.title}>🎁 보상 받기</Text>
            <Text style={styles.description}>
              광고를 시청하고 보안 검증을 완료하면{'\n'}
              최대 50개의 단어를 한번에 조회할 수 있는{'\n'}
              보상 토큰을 받을 수 있습니다.
            </Text>
            
            <View style={styles.benefitsList}>
              <Text style={styles.benefitItem}>• 최대 50개 단어 일괄 조회</Text>
              <Text style={styles.benefitItem}>• 시험 문제 대량 생성 가능</Text>
              <Text style={styles.benefitItem}>• 1시간 동안 유효</Text>
            </View>

            <View style={styles.buttonContainer}>
              <Button
                title="광고 시청하고 보상 받기"
                onPress={handleStartProcess}
                size="large"
              />
              <Button
                title="취소"
                onPress={handleClose}
                variant="ghost"
                size="medium"
              />
            </View>
          </View>
        );

      case 'ad':
        return (
          <View style={styles.stepContainer}>
            <LoadingSpinner size="large" />
            <Text style={styles.title}>광고 시청 중...</Text>
            <Text style={styles.description}>
              광고가 끝날 때까지 잠시 기다려주세요.
            </Text>
          </View>
        );

      case 'turnstile':
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.title}>보안 검증</Text>
            <Text style={styles.description}>
              봇이 아님을 확인하기 위한 보안 검증입니다.
            </Text>
            
            <View style={styles.turnstileContainer}>
              {TURNSTILE_SITE_KEY && !TURNSTILE_SITE_KEY.startsWith('YOUR_') ? (
                <TurnstileWidget
                  siteKey={TURNSTILE_SITE_KEY}
                  onSuccess={handleTurnstileSuccess}
                  onError={handleTurnstileError}
                />
              ) : (
                <View style={styles.mockTurnstile}>
                  <Text style={styles.mockText}>
                    개발 모드: Turnstile 시뮬레이션
                  </Text>
                  <Button
                    title="검증 완료 (개발용)"
                    onPress={() => handleTurnstileSuccess('dev-token-' + Date.now())}
                    size="medium"
                  />
                </View>
              )}
            </View>

            {isLoading && (
              <LoadingSpinner text="보상 토큰 생성 중..." />
            )}
          </View>
        );

      case 'success':
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.successIcon}>🎉</Text>
            <Text style={styles.title}>보상 획득 완료!</Text>
            <Text style={styles.description}>
              이제 최대 50개의 단어를 한번에 조회할 수 있습니다.{'\n'}
              보상은 1시간 동안 유효합니다.
            </Text>

            <View style={styles.buttonContainer}>
              <Button
                title="단어 조회하러 가기"
                onPress={handleClose}
                size="large"
              />
            </View>
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
        </View>
        
        <ScrollView contentContainerStyle={styles.content}>
          {renderStep()}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.light.tabIconDefault + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    fontSize: 16,
    color: Colors.light.tabIconDefault,
    fontWeight: '600',
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  stepContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.light.text,
    textAlign: 'center',
    marginBottom: 16,
  },
  description: {
    fontSize: 16,
    color: Colors.light.tabIconDefault,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  benefitsList: {
    alignSelf: 'stretch',
    backgroundColor: Colors.light.tint + '10',
    borderRadius: 12,
    padding: 20,
    marginBottom: 32,
  },
  benefitItem: {
    fontSize: 14,
    color: Colors.light.tint,
    marginBottom: 8,
    lineHeight: 20,
  },
  buttonContainer: {
    width: '100%',
    gap: 12,
  },
  turnstileContainer: {
    marginBottom: 24,
  },
  mockTurnstile: {
    padding: 40,
    backgroundColor: Colors.light.tabIconDefault + '10',
    borderRadius: 12,
    alignItems: 'center',
  },
  mockText: {
    fontSize: 14,
    color: Colors.light.tabIconDefault,
    marginBottom: 16,
    textAlign: 'center',
  },
  successIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
});
