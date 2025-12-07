import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';

import { createUtcDate, formatDateKey } from '../useAnalysisMetrics';
import { analysisStyles as styles } from '../styles';

type Props = {
  data: Record<string, number>;
  days: number;
};

export const ConsistencyHeatmap: React.FC<Props> = ({ data, days }) => {
  const blockSize = 12;
  const gap = 4;
  const today = new Date();
  const now = createUtcDate(today.getFullYear(), today.getMonth(), today.getDate());
  const weeks = Math.ceil(days / 7);
  const grid = [];
  const monthLabels = [];

  const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];
  const showDayLabels = [1, 3, 5];

  let lastMonth = -1;

  for (let w = 0; w < weeks; w += 1) {
    const weekDate = new Date(now);
    weekDate.setDate(weekDate.getDate() - ((weeks - 1 - w) * 7));
    const currentMonth = weekDate.getMonth();

    if (currentMonth !== lastMonth) {
      monthLabels.push(
        <SvgText
          key={`month-${w}`}
          x={w * (blockSize + gap) + 30}
          y={10}
          fill="#94A3B8"
          fontSize="10"
        >
          {weekDate.getMonth() + 1}월
        </SvgText>
      );
      lastMonth = currentMonth;
    }

    for (let d = 0; d < 7; d += 1) {
      const date = new Date(now);
      date.setDate(date.getDate() - ((weeks - 1 - w) * 7 + (6 - d)));
      const dateKey = formatDateKey(date);
      const level = data[dateKey] || 0;
      const colors = ['#1F2937', '#1E3A8A', '#2563EB', '#3B82F6', '#60A5FA'];

      grid.push(
        <Rect
          key={dateKey}
          x={w * (blockSize + gap) + 30}
          y={d * (blockSize + gap) + 20}
          width={blockSize}
          height={blockSize}
          rx={2}
          fill={colors[level]}
        />
      );
    }
  }

  const width = weeks * (blockSize + gap) + 30;
  const height = 7 * (blockSize + gap) + 20;

  return (
    <View style={styles.chartCard}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Svg width={width} height={height}>
          {monthLabels}

          {showDayLabels.map((d) => (
            <SvgText
              key={`day-${d}`}
              x={0}
              y={d * (blockSize + gap) + 20 + blockSize - 2}
              fill="#94A3B8"
              fontSize="10"
            >
              {dayLabels[d]}
            </SvgText>
          ))}

          {grid}
        </Svg>
      </ScrollView>
      <View style={styles.heatmapLegend}>
        <Text style={styles.legendLabel}>Less</Text>
        {[0, 1, 2, 3, 4].map((l) => (
          <View
            key={l}
            style={[styles.legendBox, { backgroundColor: ['#1F2937', '#1E3A8A', '#2563EB', '#3B82F6', '#60A5FA'][l] }]}
          />
        ))}
        <Text style={styles.legendLabel}>More</Text>
      </View>
    </View>
  );
};

export default ConsistencyHeatmap;
