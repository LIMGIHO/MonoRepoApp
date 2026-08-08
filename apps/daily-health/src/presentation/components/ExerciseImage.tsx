import React, { useState } from 'react';
import { Image, ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import ImageViewing from 'react-native-image-viewing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getExerciseDetail } from '../../domain/constants/exerciseDetails';

type ExerciseImageProps = {
  source: ImageSourcePropType;
  size?: number;
  presetId?: string | null;
  exerciseName?: string | null;
};

export const ExerciseImage = ({ source, size = 44, presetId, exerciseName }: ExerciseImageProps) => {
  const [visible, setVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const detail = getExerciseDetail({ presetId, name: exerciseName });

  const DetailFooter = detail
    ? () => (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.targetRow}>
            <View style={styles.targetGroup}>
              <Text style={styles.label}>주 타깃</Text>
              <Text style={styles.primaryTargets}>{detail.primaryTargets.join(' · ')}</Text>
            </View>
            <View style={styles.targetGroup}>
              <Text style={styles.label}>보조 타깃</Text>
              <Text style={styles.secondaryTargets}>{detail.secondaryTargets.join(' · ')}</Text>
            </View>
          </View>
          <Text style={styles.purpose}>{detail.purpose}</Text>
          <View style={styles.safetyBox}>
            <Text style={styles.safetyLabel}>안전 포인트</Text>
            <Text style={styles.safetyCue}>{detail.safetyCue}</Text>
          </View>
        </View>
      )
    : undefined;

  return (
    <>
      <Pressable
        style={[styles.container, { width: size, height: size, borderRadius: size / 2 }]}
        onPress={() => setVisible(true)}
      >
        <Image source={source} style={styles.image} />
      </Pressable>
      <ImageViewing
        images={[source as any]}
        imageIndex={0}
        visible={visible}
        onRequestClose={() => setVisible(false)}
        FooterComponent={DetailFooter}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1F2937',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    backgroundColor: 'rgba(2, 6, 23, 0.92)',
    borderTopWidth: 1,
    borderTopColor: '#26364D',
    gap: 10,
  },
  targetRow: {
    flexDirection: 'row',
    gap: 12,
  },
  targetGroup: {
    flex: 1,
    gap: 3,
  },
  label: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '700',
  },
  primaryTargets: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryTargets: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  purpose: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 19,
  },
  safetyBox: {
    gap: 3,
    borderRadius: 10,
    backgroundColor: '#162033',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  safetyLabel: {
    color: '#FCD34D',
    fontSize: 11,
    fontWeight: '800',
  },
  safetyCue: {
    color: '#E2E8F0',
    fontSize: 12,
    lineHeight: 18,
  },
});
