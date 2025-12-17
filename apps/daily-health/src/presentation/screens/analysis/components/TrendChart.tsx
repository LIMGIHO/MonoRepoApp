import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import type { ChartPoint } from '../useAnalysisMetrics';
import { analysisStyles as styles } from '../styles';

type TrendChartProps = {
  data: ChartPoint[];
  formatValue?: (value: number) => string;
  yMax?: number;
  yMaxHeadroomRatio?: number;
  yMaxRoundStep?: number | 'auto';
};

const resolveAutoStep = (value: number): number => {
  if (value <= 50) return 5;
  if (value <= 200) return 10;
  if (value <= 500) return 25;
  if (value <= 1000) return 50;
  if (value <= 2000) return 100;
  return 200;
};

const computeYAxisMax = (
  dataMax: number,
  {
    yMax,
    yMaxHeadroomRatio,
    yMaxRoundStep,
  }: Pick<TrendChartProps, 'yMax' | 'yMaxHeadroomRatio' | 'yMaxRoundStep'>
): number => {
  if (typeof yMax === 'number' && Number.isFinite(yMax) && yMax > 0) {
    return yMax;
  }

  const ratio = typeof yMaxHeadroomRatio === 'number' && Number.isFinite(yMaxHeadroomRatio) ? yMaxHeadroomRatio : 0;
  const padded = dataMax * (1 + Math.max(0, ratio));

  if (yMaxRoundStep === 'auto') {
    const step = resolveAutoStep(padded);
    return Math.max(1, Math.ceil(padded / step) * step);
  }

  if (typeof yMaxRoundStep === 'number' && Number.isFinite(yMaxRoundStep) && yMaxRoundStep > 0) {
    return Math.max(1, Math.ceil(padded / yMaxRoundStep) * yMaxRoundStep);
  }

  return Math.max(1, padded);
};

export const TrendChart: React.FC<TrendChartProps> = ({ data, formatValue, yMax, yMaxHeadroomRatio, yMaxRoundStep }) => {
  if (data.length === 0) {
    return <Text style={styles.emptyHint}>표시할 데이터가 부족합니다.</Text>;
  }
  const chartWidth = 260;
  const chartHeight = 120;
  const dataMax = data.reduce((max, point) => Math.max(max, point.value), 0);
  const axisMax = computeYAxisMax(dataMax, { yMax, yMaxHeadroomRatio, yMaxRoundStep });
  const horizontalStep = data.length > 1 ? chartWidth / (data.length - 1) : chartWidth;
  const points = data
    .map((point, index) => {
      const x = index * horizontalStep;
      const y = chartHeight - (point.value / axisMax) * chartHeight;
      return `${x},${y}`;
    })
    .join(' ');
  const topLabel = formatValue ? formatValue(axisMax) : `${Math.round(axisMax)}`;
  const midLabel = formatValue ? formatValue(axisMax / 2) : `${Math.round(axisMax / 2)}`;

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
