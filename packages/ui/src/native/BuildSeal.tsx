import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { createBuildSealDetails } from '../buildSealDetails';

export type BuildSealProps = {
  version: string;
  author: string;
  buildDate?: string;
  visitEndpoint?: string;
  position?: 'left' | 'right';
  bottom?: number;
};

export function BuildSeal({
  version,
  author,
  buildDate,
  position = 'left',
  bottom = 12,
}: BuildSealProps) {
  const details = createBuildSealDetails({ version, author, buildDate });

  const openDetails = () => {
    Alert.alert(details.title, details.detailLines.join('\n'));
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          bottom,
          left: position === 'left' ? 12 : undefined,
          right: position === 'right' ? 12 : undefined,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={details.title}
        onPress={openDetails}
        style={({ pressed }) => [styles.badge, pressed && styles.badgePressed]}
      >
        <View style={styles.initial}>
          <Text style={styles.initialText}>{details.initial}</Text>
        </View>
        <Text style={styles.version}>{details.displayVersion}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    zIndex: 9999,
  },
  badge: {
    minHeight: 28,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(100,116,139,0.25)',
    backgroundColor: 'rgba(255,255,255,0.72)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 8,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  badgePressed: {
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  initial: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#0f766e',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 5,
  },
  initialText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  version: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '600',
  },
});
