import React, { useState } from 'react';
import { Image, ImageSourcePropType, Pressable, StyleSheet, View } from 'react-native';
import ImageViewing from 'react-native-image-viewing';

export const ExerciseImage = ({ source, size = 44 }: { source: ImageSourcePropType; size?: number }) => {
  const [visible, setVisible] = useState(false);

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
});
