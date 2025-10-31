import React from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import useSubscription from '../hooks/useSubscription';

const SubscriptionScreen: React.FC = () => {
  const { isPremium, activatePremium, deactivatePremium } = useSubscription();

  const handleToggle = (): void => {
    if (isPremium) {
      deactivatePremium();
      Alert.alert('프리미엄 구독이 해지되었습니다.');
    } else {
      activatePremium();
      Alert.alert('프리미엄 구독이 활성화되었습니다. (모의 처리)');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>PictureDiary 프리미엄</Text>
      <Text style={styles.subtitle}>클라우드 동기화와 고급 기능을 준비 중입니다.</Text>

      <View style={styles.featureCard}>
        <Text style={styles.featureTitle}>곧 제공될 기능</Text>
        <View style={styles.featureItem}>
          <Text style={styles.featureBullet}>•</Text>
          <Text style={styles.featureText}>Google OAuth 기반 기기 간 동기화</Text>
        </View>
        <View style={styles.featureItem}>
          <Text style={styles.featureBullet}>•</Text>
          <Text style={styles.featureText}>여러 기기 공유 및 백업</Text>
        </View>
        <View style={styles.featureItem}>
          <Text style={styles.featureBullet}>•</Text>
          <Text style={styles.featureText}>AI 추천 템플릿과 검색 기능</Text>
        </View>
      </View>

      <TouchableOpacity style={styles.button} onPress={handleToggle}>
        <Text style={styles.buttonText}>{isPremium ? '프리미엄 해지하기' : '프리미엄 미리 활성화'}</Text>
      </TouchableOpacity>

      <Text style={styles.helperText}>
        실제 결제 및 클라우드 연동은 추후 백엔드 구축 후 연결됩니다. 현재는 로컬 데이터만 저장됩니다.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    backgroundColor: '#f9fafb',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    color: '#4b5563',
    marginBottom: 24,
    lineHeight: 22,
  },
  featureCard: {
    backgroundColor: '#1f2937',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
  },
  featureTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f9fafb',
    marginBottom: 12,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  featureBullet: {
    color: '#93c5fd',
    marginRight: 8,
  },
  featureText: {
    color: '#e5e7eb',
    flex: 1,
    lineHeight: 20,
  },
  button: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  helperText: {
    marginTop: 16,
    color: '#6b7280',
    lineHeight: 20,
  },
});

export default SubscriptionScreen;
