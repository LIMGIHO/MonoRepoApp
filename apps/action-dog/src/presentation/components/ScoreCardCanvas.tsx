import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

export const SCORE_CARD_SIZE = 1080;

interface ScoreCardCanvasProps {
  score: number;
  bestCombo: number;
}

// 화면 밖(left: -9999, opacity: 0)에 배치되어 react-native-view-shot의 captureRef로
// PNG 캡처되는 1080x1080 결과 공유 카드. collapsable={false}가 없으면 RN이 네이티브 뷰를
// 최적화로 제거해 캡처가 빈 이미지가 될 수 있으므로 반드시 유지한다.
export const ScoreCardCanvas = React.forwardRef<View, ScoreCardCanvasProps>(
  ({ score, bestCombo }, ref) => (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.header}>
        <Image source={require('../../../assets/icon-foreground.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.appName}>액션독</Text>
      </View>

      <View style={styles.scoreBlock}>
        <Text style={styles.scoreLabel}>최종 점수</Text>
        <Text style={styles.scoreValue} numberOfLines={1} adjustsFontSizeToFit>
          {score.toLocaleString('ko-KR')}
        </Text>
      </View>

      <View style={styles.statsRow}>
        <Text style={styles.statText}>최고 콤보 {bestCombo}</Text>
      </View>

      <Image source={require('../../../assets/health-dog.png')} style={styles.character} resizeMode="contain" />

      <Text style={styles.challengeLine}>내 기록을 넘을 수 있을까요?</Text>
      <Text style={styles.linkLine}>actiondog://challenge · Google Play: 액션독</Text>
    </View>
  ),
);

ScoreCardCanvas.displayName = 'ScoreCardCanvas';

const styles = StyleSheet.create({
  card: {
    width: SCORE_CARD_SIZE,
    height: SCORE_CARD_SIZE,
    backgroundColor: '#0b0f1f',
    paddingHorizontal: 90,
    paddingVertical: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 20, height: 96 },
  logo: { width: 96, height: 96 },
  appName: { color: '#f8f9ff', fontSize: 48, fontWeight: '900', letterSpacing: 2 },
  scoreBlock: { alignItems: 'center' },
  scoreLabel: { color: '#8ea0d0', fontSize: 40, fontWeight: '700', marginBottom: 4, lineHeight: 48 },
  scoreValue: { color: '#ffd84d', fontSize: 220, fontWeight: '900', lineHeight: 230 },
  statsRow: { flexDirection: 'row', gap: 32 },
  statText: { color: '#dfe8ff', fontSize: 44, fontWeight: '800', lineHeight: 52 },
  character: { width: 180, height: 180 },
  challengeLine: { color: '#ffffff', fontSize: 46, fontWeight: '900', textAlign: 'center', lineHeight: 56 },
  linkLine: { color: '#8ea0d0', fontSize: 28, fontWeight: '600', textAlign: 'center', lineHeight: 36 },
});
