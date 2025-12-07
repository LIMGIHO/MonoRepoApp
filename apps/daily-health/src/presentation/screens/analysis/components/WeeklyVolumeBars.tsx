import React from 'react';
import { ScrollView, Text, View } from 'react-native';

import { analysisStyles as styles } from '../styles';
import type { ChartPoint } from '../useAnalysisMetrics';
import { formatVolume } from '../useAnalysisMetrics';

type Props = {
  data: ChartPoint[];
  maxValue: number;
};

export const WeeklyVolumeBars: React.FC<Props> = ({ data, maxValue }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
    <View style={styles.volumeChartRow}>
      {data.length === 0 ? (
        <Text style={styles.emptyHint}>최근 기록이 부족해요.</Text>
      ) : (
        data.map((point) => (
          <View key={point.key ?? point.label} style={styles.volumeBarWrapper}>
            <View style={styles.volumeBarBackground}>
              <View
                style={[
                  styles.volumeBarFill,
                  { height: `${Math.max(8, (point.value / maxValue) * 100)}%` },
                ]}
              />
            </View>
            <Text style={styles.volumeBarValue}>{formatVolume(point.value)}</Text>
            <Text style={styles.volumeBarLabel}>{point.label}</Text>
          </View>
        ))
      )}
    </View>
  </ScrollView>
);

export default WeeklyVolumeBars;
