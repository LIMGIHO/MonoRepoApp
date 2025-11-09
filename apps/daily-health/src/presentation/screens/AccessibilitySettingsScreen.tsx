import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAccessibilityContext } from '../../application/contexts/AccessibilityContext';
import { OptionPills } from '../components/OptionPills';

const TEXT_SCALE_OPTIONS: { value: string; label: string }[] = [
  { value: 'normal', label: '기본' },
  { value: 'large', label: '크게' },
  { value: 'xlarge', label: '매우 크게' },
];

export const AccessibilitySettingsScreen: React.FC = () => {
  const { settings, updateSettings, setTextScale } = useAccessibilityContext();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>시각 보조</Text>
        <Text style={styles.helperText}>텍스트와 대비를 조정해 가독성을 높일 수 있어요.</Text>
        <View style={styles.optionBlock}>
          <Text style={styles.blockLabel}>글자 크기</Text>
          <OptionPills
            value={settings.textScale}
            onChange={(value) => setTextScale(value as typeof settings.textScale)}
            options={TEXT_SCALE_OPTIONS}
          />
        </View>
        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>고대비 모드</Text>
          <Pressable
            style={[styles.toggleButton, settings.highContrast && styles.toggleButtonActive]}
            onPress={() => updateSettings({ highContrast: !settings.highContrast })}
          >
            <Text style={styles.toggleText}>{settings.highContrast ? 'ON' : 'OFF'}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>음성 지원</Text>
        <Text style={styles.helperText}>버튼과 세트 진행 시 음성 안내를 들을 수 있어요.</Text>
        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>음성 가이드</Text>
          <Pressable
            style={[styles.toggleButton, settings.voiceGuidance && styles.toggleButtonActive]}
            onPress={() => updateSettings({ voiceGuidance: !settings.voiceGuidance })}
          >
            <Text style={styles.toggleText}>{settings.voiceGuidance ? 'ON' : 'OFF'}</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    gap: 20,
    paddingBottom: 40,
    backgroundColor: '#050607',
  },
  card: {
    backgroundColor: '#101826',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F2B40',
    padding: 20,
    gap: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  helperText: {
    color: '#94A3B8',
    fontSize: 13,
  },
  optionBlock: {
    gap: 12,
  },
  blockLabel: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  toggleLabel: {
    color: '#E2E8F0',
    fontSize: 15,
    fontWeight: '600',
  },
  toggleButton: {
    width: 72,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    paddingVertical: 6,
    backgroundColor: '#111827',
  },
  toggleButtonActive: {
    backgroundColor: '#27AE60',
    borderColor: '#27AE60',
  },
  toggleText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
