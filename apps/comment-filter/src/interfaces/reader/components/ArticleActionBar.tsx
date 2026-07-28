import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface ArticleActionBarProps {
  isDarkMode: boolean;
  onAddToReadingList: () => void;
}

export default function ArticleActionBar({
  isDarkMode,
  onAddToReadingList,
}: ArticleActionBarProps) {
  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="읽기 목록에 담기"
          onPress={onAddToReadingList}
          style={[
            styles.secondaryButton,
            isDarkMode && { borderColor: '#475569', backgroundColor: '#1e293b' },
          ]}
        >
          <Text style={[styles.secondaryText, isDarkMode && { color: '#e2e8f0' }]}>읽기 목록에 담기</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 16,
    bottom: 20,
    left: 16,
  },
  actions: {
  },
  secondaryButton: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  secondaryText: {
    color: '#1e293b',
    fontSize: 14,
    fontWeight: '700',
  },
});
