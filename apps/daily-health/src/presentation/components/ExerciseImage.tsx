import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';

export const ExerciseImage = ({ source }: { source: ImageSourcePropType }) => (
  <View style={styles.container}>
    <Image source={source} style={styles.image} />
  </View>
);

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
});
