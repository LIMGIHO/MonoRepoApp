import React from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { GameBoard } from '../components/GameBoard';
import { LaneCharacter } from '../components/LaneCharacter';
import { useActionDogGame } from '../hooks/useActionDogGame';
import { LANE_COUNT } from '../../domain/gameConstants';

const LANE_LABELS = ['LEFT', 'CENTER', 'RIGHT'] as const;

export function ActionDogGameScreen() {
  const {
    state,
    bestScore,
    selectedLane,
    touchLane,
    elapsedSeconds,
    startLaneTouch,
    endLaneTouch,
    selectLane,
    restart,
    togglePause,
  } = useActionDogGame();

  const currentLane = touchLane ?? selectedLane ?? 1;
  const isTouchingLane = touchLane !== null || selectedLane !== null;
  const gameOverMessage = '바닥선에 블록이 닿아 종료되었습니다.';
  const guideMessage =
    selectedLane === null
      ? '블록이 있는 열을 먼저 선택하세요.'
      : `${LANE_LABELS[selectedLane]}에서 이동할 대상 열을 선택하세요.`;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.container}>
        <View style={styles.headerCard}>
          <View style={styles.titleGroup}>
            <Text style={styles.title}>ACTION DOG</Text>
            <Text style={styles.subtitle}>엄마의 3단정리 룰 반영</Text>
            <Text style={styles.guideText}>{guideMessage}</Text>
          </View>
          <LaneCharacter lane={currentLane} isTouching={isTouchingLane} />
        </View>

        <View style={styles.metricsCard}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>SCORE</Text>
            <Text style={styles.metricValue}>{state.score}</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>BEST</Text>
            <Text style={styles.metricValue}>{bestScore}</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>COMBO</Text>
            <Text style={styles.metricValue}>{state.combo}</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>TIME</Text>
            <Text style={styles.metricValue}>{elapsedSeconds}s</Text>
          </View>
        </View>

        <GameBoard board={state.board} selectedLane={selectedLane} touchLane={touchLane} />

        <View style={styles.lanePad}>
          {Array.from({ length: LANE_COUNT }).map((_, index) => {
            const selected = currentLane === index;

            return (
              <Pressable
                key={LANE_LABELS[index]}
                style={[styles.laneButton, selected && styles.selectedLaneButton]}
                onPressIn={() => startLaneTouch(index)}
                onPressOut={endLaneTouch}
                onPress={() => selectLane(index)}
              >
                <Text style={[styles.laneButtonText, selected && styles.selectedLaneButtonText]}>
                  {LANE_LABELS[index]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.bottomActions}>
          <Pressable style={styles.secondaryButton} onPress={togglePause}>
            <Text style={styles.secondaryButtonText}>
              {state.phase === 'paused' ? '재개' : '일시정지'}
            </Text>
          </Pressable>
          <Pressable style={styles.primaryButton} onPress={restart}>
            <Text style={styles.primaryButtonText}>다시 시작</Text>
          </Pressable>
        </View>

        {state.phase === 'game_over' ? (
          <View style={styles.gameOverOverlay}>
            <View style={styles.gameOverCard}>
              <Text style={styles.gameOverTitle}>GAME OVER</Text>
              <Text style={styles.gameOverScore}>최종 점수 {state.score}</Text>
              <Text style={styles.gameOverSub}>{gameOverMessage}</Text>
              <Pressable style={styles.primaryButton} onPress={restart}>
                <Text style={styles.primaryButtonText}>재도전</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0b0f1f',
  },
  container: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 14,
    gap: 10,
    alignItems: 'center',
  },
  headerCard: {
    width: '100%',
    backgroundColor: '#141b35',
    borderColor: '#2f3a69',
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleGroup: {
    flex: 1,
  },
  title: {
    color: '#f8f9ff',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  subtitle: {
    marginTop: 2,
    color: '#98a3cc',
    fontSize: 12,
    fontWeight: '600',
  },
  guideText: {
    marginTop: 4,
    color: '#d3dcff',
    fontSize: 11,
    fontWeight: '700',
  },
  metricsCard: {
    width: '100%',
    backgroundColor: '#10162d',
    borderColor: '#2a355f',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricItem: {
    alignItems: 'center',
    minWidth: 72,
  },
  metricLabel: {
    color: '#98a3cc',
    fontWeight: '700',
    fontSize: 11,
  },
  metricValue: {
    marginTop: 2,
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 18,
  },
  lanePad: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  laneButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#1f2848',
    borderColor: '#425387',
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectedLaneButton: {
    backgroundColor: '#2e4fb0',
    borderColor: '#8cb1ff',
  },
  laneButtonText: {
    color: '#b5c4f4',
    fontSize: 13,
    fontWeight: '800',
  },
  selectedLaneButtonText: {
    color: '#ffffff',
  },
  bottomActions: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  primaryButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#4d72f8',
    borderColor: '#92abff',
    borderWidth: 1,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  secondaryButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1e2642',
    borderColor: '#53608b',
    borderWidth: 1,
  },
  secondaryButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  gameOverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(7, 10, 20, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  gameOverCard: {
    width: '100%',
    backgroundColor: '#161f3d',
    borderColor: '#4f65b0',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    alignItems: 'center',
  },
  gameOverTitle: {
    color: '#f7f8ff',
    fontSize: 28,
    fontWeight: '900',
  },
  gameOverScore: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
  },
  gameOverSub: {
    color: '#a8b3de',
    fontSize: 13,
    fontWeight: '600',
  },
});
