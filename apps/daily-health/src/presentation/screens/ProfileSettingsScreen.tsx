import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useProfileContext } from '../../application/contexts/ProfileContext';

const formatNumber = (value: number | null): string => (value ?? '').toString();

export const ProfileSettingsScreen: React.FC = () => {
  const { profile, updateProfile, resetProfile } = useProfileContext();
  const [height, setHeight] = useState(formatNumber(profile.heightCm));
  const [weight, setWeight] = useState(formatNumber(profile.weightKg));
  const [bodyFat, setBodyFat] = useState(formatNumber(profile.bodyFatPercent));
  const [restingHr, setRestingHr] = useState(formatNumber(profile.restingHeartRate));

  const parseValue = useCallback((value: string) => {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) {
      return null;
    }
    return parsed;
  }, []);

  const handleSave = useCallback(() => {
    updateProfile({
      heightCm: parseValue(height),
      weightKg: parseValue(weight),
      bodyFatPercent: parseValue(bodyFat),
      restingHeartRate: parseValue(restingHr),
    });
    Alert.alert('프로필 저장', '신체 지표 정보를 업데이트했어요.');
  }, [bodyFat, height, parseValue, restingHr, updateProfile, weight]);

  const handleReset = useCallback(() => {
    Alert.alert('프로필 초기화', '기록된 신체 지표를 초기화할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '초기화',
        style: 'destructive',
        onPress: () => {
          resetProfile();
          setHeight('');
          setWeight('');
          setBodyFat('');
          setRestingHr('');
        },
      },
    ]);
  }, [resetProfile]);

  const updatedAtText = useMemo(() => new Date(profile.updatedAt).toLocaleDateString(), [profile.updatedAt]);

  const renderInput = (
    label: string,
    value: string,
    setter: (text: string) => void,
    placeholder: string,
    suffix?: string
  ) => (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.textInput}
          value={value}
          onChangeText={setter}
          keyboardType="numeric"
          placeholder={placeholder}
          placeholderTextColor="#6B7280"
        />
        {suffix ? <Text style={styles.inputSuffix}>{suffix}</Text> : null}
      </View>
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.headerTitle}>기본 신체 지표</Text>
        <Text style={styles.headerHelper}>정확한 지표는 추천 무게와 통계 계산에 활용돼요.</Text>
        {renderInput('키', height, setHeight, '예: 175', 'cm')}
        {renderInput('체중', weight, setWeight, '예: 73.2', 'kg')}
        {renderInput('체지방률', bodyFat, setBodyFat, '예: 18', '%')}
        {renderInput('안정시 심박수', restingHr, setRestingHr, '예: 60', 'bpm')}
        <Text style={styles.updatedAt}>최근 업데이트: {updatedAtText}</Text>
        <View style={styles.actions}>
          <Pressable style={[styles.secondaryButton, styles.actionButton]} onPress={handleReset}>
            <Text style={styles.secondaryButtonText}>초기화</Text>
          </Pressable>
          <Pressable style={[styles.primaryButton, styles.actionButton]} onPress={handleSave}>
            <Text style={styles.primaryButtonText}>저장</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 40,
    backgroundColor: '#050607',
    flexGrow: 1,
  },
  card: {
    backgroundColor: '#101826',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F2B40',
    padding: 20,
    gap: 14,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  headerHelper: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0C1424',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1F2B40',
    paddingHorizontal: 12,
  },
  textInput: {
    flex: 1,
    color: '#F9FAFB',
    fontSize: 16,
    paddingVertical: 10,
  },
  inputSuffix: {
    color: '#94A3B8',
    fontSize: 14,
    marginLeft: 8,
  },
  updatedAt: {
    color: '#94A3B8',
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  actionButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryButton: {
    backgroundColor: '#27AE60',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryButtonText: {
    color: '#E2E8F0',
    fontSize: 15,
    fontWeight: '600',
  },
});
