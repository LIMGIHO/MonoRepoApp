import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';

import { getSandGeometry } from './hourglassSand';

type Props = {
  remainingMs: number;
  plannedDurationMs: number;
  running: boolean;
  animationTimeMs: number;
  /** 기록 목록과 버튼이 같이 들어가야 하므로 화면에 맞춰 줄일 수 있게 둔다. */
  height?: number;
};

const ASPECT_RATIO = 206 / 258;

const particleY = (phase: number, offset: number, endY: number): number => {
  const progress = (phase + offset) % 1;
  return 147 + Math.max(0, endY - 147) * progress;
};

export const HourglassVisual: React.FC<Props> = ({
  remainingMs,
  plannedDurationMs,
  running,
  animationTimeMs,
  height = 258,
}) => {
  const geometry = getSandGeometry(remainingMs, plannedDurationMs, running);
  const phase = ((animationTimeMs % 720) + 720) % 720 / 720;
  const streamEndY = Math.max(151, geometry.moundPeakY - 2);
  const upperSurfaceRadius = 56 * Math.sqrt(geometry.top);
  const lowerSurfaceRadius = 55 * Math.sqrt(geometry.bottom);

  return (
    <View
      accessible
      accessibilityLabel={`모래시계, 남은 시간 비율 ${Math.round(geometry.top * 100)}%`}
      style={styles.container}
    >
      <Svg width={Math.round(height * ASPECT_RATIO)} height={height} viewBox="0 0 240 300">
        <Defs>
          <LinearGradient id="wood" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFE0A3" />
            <Stop offset="0.22" stopColor="#C9853A" />
            <Stop offset="0.58" stopColor="#7B3F1D" />
            <Stop offset="1" stopColor="#3B1B10" />
          </LinearGradient>
          <LinearGradient id="woodHighlight" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFF0C7" stopOpacity="0.92" />
            <Stop offset="0.35" stopColor="#C98B48" stopOpacity="0.28" />
            <Stop offset="1" stopColor="#2A1109" stopOpacity="0.58" />
          </LinearGradient>
          <LinearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#E8FBFF" stopOpacity="0.34" />
            <Stop offset="0.45" stopColor="#8ED8EA" stopOpacity="0.12" />
            <Stop offset="1" stopColor="#164A62" stopOpacity="0.3" />
          </LinearGradient>
          <LinearGradient id="glassEdge" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#D9FAFF" stopOpacity="0.8" />
            <Stop offset="0.5" stopColor="#69B7CB" stopOpacity="0.38" />
            <Stop offset="1" stopColor="#E8FCFF" stopOpacity="0.78" />
          </LinearGradient>
          <LinearGradient id="sand" x1="0" y1="0" x2="0.9" y2="1">
            <Stop offset="0" stopColor="#FFF5B7" />
            <Stop offset="0.32" stopColor="#FFD45E" />
            <Stop offset="0.72" stopColor="#F2A72D" />
            <Stop offset="1" stopColor="#C86B18" />
          </LinearGradient>
          <LinearGradient id="sandStream" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#E39422" />
            <Stop offset="0.5" stopColor="#FFF0A0" />
            <Stop offset="1" stopColor="#D67A16" />
          </LinearGradient>
          <ClipPath id="upperChamberClip">
            <Path d="M58 46H182C178 80 160 105 123 137H117C80 105 62 80 58 46Z" />
          </ClipPath>
          <ClipPath id="lowerChamberClip">
            <Path d="M117 145H123C160 177 178 205 182 254H58C62 205 80 177 117 145Z" />
          </ClipPath>
        </Defs>

        <Ellipse cx="120" cy="275" rx="93" ry="13" fill="#000000" opacity="0.36" />

        <Path d="M39 35C34 90 34 210 39 266" stroke="#5A2A17" strokeWidth="10" strokeLinecap="round" />
        <Path d="M201 35C206 90 206 210 201 266" stroke="#5A2A17" strokeWidth="10" strokeLinecap="round" />
        <Path d="M39 38C36 96 36 204 39 262" stroke="#E0A25B" strokeOpacity="0.42" strokeWidth="3" strokeLinecap="round" />
        <Path d="M201 38C204 96 204 204 201 262" stroke="#E0A25B" strokeOpacity="0.42" strokeWidth="3" strokeLinecap="round" />

        <Path
          d="M53 39H187C185 78 168 104 133 135C129 139 129 145 133 149C169 181 185 210 187 261H53C55 210 71 181 107 149C111 145 111 139 107 135C72 104 55 78 53 39Z"
          fill="url(#glass)"
          stroke="url(#glassEdge)"
          strokeWidth="3"
        />

        <G clipPath="url(#upperChamberClip)">
          {geometry.top > 0 && (
            <Rect
              x="54"
              y={geometry.topSurfaceY}
              width="132"
              height={Math.max(0, 139 - geometry.topSurfaceY)}
              fill="url(#sand)"
            />
          )}
          {geometry.top > 0 && (
            <Ellipse
              cx="120"
              cy={geometry.topSurfaceY}
              rx={upperSurfaceRadius}
              ry="3.4"
              fill="#FFF0A0"
              opacity="0.9"
            />
          )}
        </G>

        <G clipPath="url(#lowerChamberClip)">
          {geometry.bottom > 0 && (
            <Rect
              x="54"
              y={geometry.bottomSurfaceY}
              width="132"
              height={Math.max(0, 256 - geometry.bottomSurfaceY)}
              fill="url(#sand)"
            />
          )}
          {geometry.bottom > 0 && (
            <>
              <Path
                d={`M${120 - geometry.moundHalfWidth} 254 Q120 ${geometry.moundPeakY} ${120 + geometry.moundHalfWidth} 254Z`}
                fill="url(#sand)"
              />
              <Ellipse
                cx="120"
                cy={geometry.bottomSurfaceY}
                rx={lowerSurfaceRadius}
                ry="3"
                fill="#FFD45E"
                opacity="0.72"
              />
            </>
          )}
        </G>

        {geometry.streamVisible && (
          <G>
            <Path
              d={`M120 137L120 ${streamEndY}`}
              stroke="#F6B93B"
              strokeOpacity="0.22"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <Path
              d={`M120 137L120 ${streamEndY}`}
              stroke="url(#sandStream)"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            {[0, 0.33, 0.66].map((offset) => (
              <Circle
                key={offset}
                cx={120 + (offset === 0.33 ? 1.1 : offset === 0.66 ? -0.9 : 0)}
                cy={particleY(phase, offset, streamEndY)}
                r={offset === 0 ? 1.8 : 1.35}
                fill="#FFF4B0"
              />
            ))}
          </G>
        )}

        <Path d="M67 51C70 77 83 101 103 120" stroke="#FFFFFF" strokeOpacity="0.46" strokeWidth="5" strokeLinecap="round" />
        <Path d="M66 245C70 215 82 187 103 165" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="4" strokeLinecap="round" />
        <Path d="M174 55C170 82 157 105 137 124" stroke="#BDEFFF" strokeOpacity="0.22" strokeWidth="3" strokeLinecap="round" />

        <Rect x="28" y="18" width="184" height="25" rx="11" fill="url(#wood)" />
        <Rect x="36" y="22" width="168" height="7" rx="3.5" fill="url(#woodHighlight)" opacity="0.78" />
        <Rect x="43" y="38" width="154" height="8" rx="4" fill="#4A2112" />
        <Rect x="28" y="257" width="184" height="25" rx="11" fill="url(#wood)" />
        <Rect x="36" y="261" width="168" height="7" rx="3.5" fill="url(#woodHighlight)" opacity="0.7" />
        <Rect x="43" y="253" width="154" height="8" rx="4" fill="#4A2112" />

        {[39, 201].map((x) => (
          <G key={x}>
            <Circle cx={x} cy="31" r="4" fill="#F6D58E" opacity="0.72" />
            <Circle cx={x} cy="269" r="4" fill="#5A2A17" opacity="0.9" />
          </G>
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
});
