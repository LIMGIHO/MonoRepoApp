import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';

import { MUSCLE_GROUPS } from '../useAnalysisMetrics';
import { analysisStyles as styles } from '../styles';

export const MuscleRadarChart: React.FC<{ data: Record<string, number> }> = ({ data }) => {
  const size = 200;
  const center = size / 2;
  const radius = 70;
  const maxVal = Math.max(...Object.values(data), 1);

  const points = MUSCLE_GROUPS.map((muscle, i) => {
    const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
    const value = (data[muscle] ?? 0) / maxVal;
    const x = center + radius * value * Math.cos(angle);
    const y = center + radius * value * Math.sin(angle);
    return `${x},${y}`;
  }).join(' ');

  const gridPoints = [0.33, 0.66, 1].map((r) =>
    MUSCLE_GROUPS.map((_, i) => {
      const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
      const x = center + radius * r * Math.cos(angle);
      const y = center + radius * r * Math.sin(angle);
      return `${x},${y}`;
    }).join(' ')
  );

  return (
    <View style={styles.chartCard}>
      <Svg width={size} height={size}>
        {gridPoints.map((pts, i) => (
          <Polygon key={i} points={pts} stroke="#1F2937" strokeWidth="1" fill="none" />
        ))}
        {MUSCLE_GROUPS.map((_, i) => {
          const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
          const x = center + radius * Math.cos(angle);
          const y = center + radius * Math.sin(angle);
          return <Line key={i} x1={center} y1={center} x2={x} y2={y} stroke="#1F2937" strokeWidth="1" />;
        })}
        <Polygon points={points} fill="rgba(59, 130, 246, 0.5)" stroke="#3B82F6" strokeWidth="2" />
        {MUSCLE_GROUPS.map((muscle, i) => {
          const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
          const labelRadius = radius + 20;
          const x = center + labelRadius * Math.cos(angle);
          const y = center + labelRadius * Math.sin(angle);
          return (
            <SvgText
              key={i}
              x={x}
              y={y + 4}
              fill="#94A3B8"
              fontSize="11"
              fontWeight="bold"
              textAnchor="middle"
            >
              {muscle}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
};

export default MuscleRadarChart;
