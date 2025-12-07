import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import type { ChartPoint } from '../useAnalysisMetrics';
import { analysisStyles as styles } from '../styles';

type TrendChartProps = {
  data: ChartPoint[];
  formatValue?: (value: number) => string;
};

export const TrendChart: React.FC<TrendChartProps> = ({ data, formatValue }) => {
  if (data.length === 0) {
    return <Text style={styles.emptyHint}>표시할 데이터가 부족합니다.</Text>;
  }
  const chartWidth = 260;
  const chartHeight = 120;
  const maxValue = data.reduce((max, point) => Math.max(max, point.value), 1);
  const horizontalStep = data.length > 1 ? chartWidth / (data.length - 1) : chartWidth;
  const points = data
    .map((point, index) => {
      const x = index * horizontalStep;
      const y = chartHeight - (point.value / maxValue) * chartHeight;
      return `${x},${y}`;
    })
    .join(' ');
  const topLabel = formatValue ? formatValue(maxValue) : `${Math.round(maxValue)}`;
  const midLabel = formatValue ? formatValue(maxValue / 2) : `${Math.round(maxValue / 2)}`;

  const labels: string[] = [];
  if (data.length <= 7) {
    data.forEach((d) => labels.push(d.label));
  } else {
    const parts = 6;
    for (let i = 0; i <= parts; i += 1) {
      const index = Math.round((i / parts) * (data.length - 1));
      const label = data[index].label;
      if (labels[labels.length - 1] !== label) {
        labels.push(label);
      }
    }
  }

  return (
    <View style={styles.trendChartWrapper}>
      <View style={styles.trendChartInner}>
        <View style={styles.trendAxis}>
          <Text style={styles.trendAxisLabel}>{topLabel}</Text>
          <Text style={styles.trendAxisLabel}>{midLabel}</Text>
          <Text style={styles.trendAxisLabel}>{formatValue ? formatValue(0) : '0'}</Text>
        </View>
        <View style={styles.trendPlot}>
          <Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
            <Polyline points={points} fill="none" stroke="#60A5FA" strokeWidth={3} strokeLinejoin="round" />
          </Svg>
        </View>
      </View>
      <View style={styles.trendLabelRow}>
        {labels.map((label, index) => (
          <Text key={`${label}-${index}`} style={styles.trendLabel}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
};

export default TrendChart;
