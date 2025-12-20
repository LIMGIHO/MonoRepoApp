import React, { useCallback, useMemo, useState } from 'react';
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
  const startDate = new Date(now);
  startDate.setUTCDate(startDate.getUTCDate() - Math.max(days - 1, 0));
  const colWidth = blockSize + gap;

  const weekYears = useMemo(() => {
    const nowMs = now.getTime();
    return Array.from({ length: weeks }, (_, w) => {
      const weekDate = new Date(nowMs);
      weekDate.setUTCDate(weekDate.getUTCDate() - ((weeks - 1 - w) * 7));
      return weekDate.getUTCFullYear();
    });
  }, [weeks, now]);

  const [visibleYear, setVisibleYear] = useState<number>(() => weekYears[0] ?? now.getUTCFullYear());

  const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];
  const showDayLabels = [1, 3, 5];

  const monthLabelY = 24;
  const gridTop = 34;

  const handleScroll = useCallback(
    (event: any) => {
      const x = event?.nativeEvent?.contentOffset?.x ?? 0;
      const index = Math.max(0, Math.min(weeks - 1, Math.floor(x / colWidth)));
      const nextYear = weekYears[index] ?? now.getUTCFullYear();
      setVisibleYear((prev) => (prev === nextYear ? prev : nextYear));
    },
    [colWidth, now, weekYears, weeks]
  );

  let lastMonth = -1;

  for (let w = 0; w < weeks; w += 1) {
    const weekDate = new Date(now);
    weekDate.setUTCDate(weekDate.getUTCDate() - ((weeks - 1 - w) * 7));
    const currentMonth = weekDate.getMonth();

    if (currentMonth !== lastMonth) {
      monthLabels.push(
        <SvgText
          key={`month-${w}`}
          x={w * (blockSize + gap) + 30}
          y={monthLabelY}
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
      date.setUTCDate(date.getUTCDate() - ((weeks - 1 - w) * 7 + (6 - d)));
      const dateKey = formatDateKey(date);
      const level = data[dateKey] || 0;
      const colors = ['#1F2937', '#1E3A8A', '#2563EB', '#3B82F6', '#60A5FA'];

      grid.push(
        <Rect
          key={dateKey}
          x={w * (blockSize + gap) + 30}
          y={d * (blockSize + gap) + gridTop}
          width={blockSize}
          height={blockSize}
          rx={2}
          fill={colors[level]}
        />
      );
    }
  }

  const width = weeks * (blockSize + gap) + 30;
  const height = 7 * (blockSize + gap) + gridTop;

  return (
    <View style={styles.chartCard}>
      <Text style={{ color: '#94A3B8', fontSize: 12, alignSelf: 'flex-start', marginBottom: 8 }}>
        {`${visibleYear}년`}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <Svg width={width} height={height}>
          {monthLabels}

          {showDayLabels.map((d) => (
            <SvgText
              key={`day-${d}`}
              x={0}
              y={d * (blockSize + gap) + gridTop + blockSize - 2}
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
