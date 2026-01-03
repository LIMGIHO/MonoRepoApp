import React from 'react';
import { Text, View } from 'react-native';

import type { PublishedProgramSummary } from '../../../../domain/entities/sharedProgram';
import { communityStyles as styles } from '../communityStyles';

export const MyPublishedList: React.FC<{ myPublished: PublishedProgramSummary[] }> = ({ myPublished }) => (
  <View style={styles.sectionCard}>
    <Text style={styles.sectionEyebrow}>내 게시물</Text>
    <Text style={styles.sectionTitle}>공개한 프로그램 상태</Text>
    {myPublished.length === 0 ? (
      <Text style={styles.emptyHint}>아직 게시한 프로그램이 없습니다.</Text>
    ) : (
      myPublished.map((item) => (
        <View key={item.id} style={styles.myProgramRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.programTitle}>{item.title}</Text>
            <Text style={styles.programMeta}>{item.tags.slice(0, 2).map((tag) => `#${tag.label}`).join(' ')}</Text>
          </View>
          <Text style={styles.programStat}>📥 {item.downloads}  ❤️ {item.likes}</Text>
        </View>
      ))
    )}
  </View>
);
