import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { PLAY_STORE_URL } from '../../application/scoreShare';

export const SCORE_CARD_SIZE = 1080;

// 표시용으로만 scheme을 잘라낸 값. 실제 URL은 PLAY_STORE_URL(단일 출처)을 그대로 따른다.
const PLAY_STORE_DISPLAY_URL = PLAY_STORE_URL.replace(/^https:\/\//, '');

interface ScoreCardCanvasProps {
  score: number;
  bestCombo: number;
}

// 1080x1080 고정 크기의 래스터 공유 이미지. 호출자가 화면 밖(예: left: -9999, opacity: 0)에
// 배치하고 이 View의 ref를 react-native-view-shot의 captureRef로 캡처한다.
// collapsable={false}가 없으면 RN이 네이티브 뷰를 최적화로 제거해 캡처가 빈 이미지가 될 수 있으므로
// 반드시 유지한다. 고정 크기 래스터 자산이라 OS 폰트 스케일링도 모든 Text에서 꺼둔다
// (allowFontScaling={false}) — 그렇지 않으면 캡처 영역 밖으로 텍스트가 밀려나 잘릴 수 있다.
export const ScoreCardCanvas = React.forwardRef<View, ScoreCardCanvasProps>(
  ({ score, bestCombo }, ref) => (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.header}>
        <Image source={require('../../../assets/icon-foreground.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.appName} allowFontScaling={false}>
          액션독
        </Text>
      </View>

      <View style={styles.scoreBlock}>
        <Text style={styles.scoreLabel} allowFontScaling={false}>
          최종 점수
        </Text>
        <Text style={styles.scoreValue} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit>
          {score.toLocaleString('ko-KR')}
        </Text>
      </View>

      <View style={styles.statsRow}>
        <Text style={styles.statText} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit>
          최고 콤보 {bestCombo}
        </Text>
      </View>

      <Image source={require('../../../assets/health-dog.png')} style={styles.character} resizeMode="contain" />

      <Text style={styles.challengeLine} allowFontScaling={false}>
        내 기록을 넘을 수 있을까요?
      </Text>
      <Text style={styles.linkLine} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit>
        {PLAY_STORE_DISPLAY_URL}
      </Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    height: 96,
  },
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
