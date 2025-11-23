import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';

export const ExerciseImage = ({ source }: { source: ImageSourcePropType }) => (
  <View style={styles.container}>
    <Image source={source} style={styles.image} />
  </View>
);

const styles = StyleSheet.create({
  container: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1F2937',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '75%',
    height: '75%',
    resizeMode: 'contain',
  },
});
