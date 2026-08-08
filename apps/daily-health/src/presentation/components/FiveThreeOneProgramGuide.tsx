import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { FiveThreeOneProtocol } from '../../domain/entities/program';

type Props = {
  protocol?: FiveThreeOneProtocol | null;
  progress?: { cycle: number; week: 1 | 2 | 3 | 4; completedSessionsInCycle: number } | null;
  onConfigure: () => void;
};

const configured = (protocol?: FiveThreeOneProtocol | null) =>
  Boolean(protocol && Object.values(protocol.trainingMaxKg).every((value) => value > 0));

export const FiveThreeOneProgramGuide: React.FC<Props> = ({ protocol, progress, onConfigure }) => {
  const isConfigured = configured(protocol);
  const [principlesVisible, setPrinciplesVisible] = useState(false);
  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>프로그램 알아보기</Text>
      <Text style={styles.title}>Strength Cycle · 4주 파동 근력</Text>
      <Text style={styles.copy}>TM을 기준으로 주차별 메인 중량을 계산합니다. 마지막 + 세트는 실패 대신 1~2회 여유를 남기세요.</Text>
      {progress ? <Text style={styles.status}>{`현재 ${progress.cycle}사이클 · ${progress.week}주차 · 이번 사이클 ${progress.completedSessionsInCycle}/16 세션 완료`}</Text> : null}
      <View style={styles.weekGrid}>
        <Text style={styles.week}>1주 · 65/75/85% · 5/5/5+</Text>
        <Text style={styles.week}>2주 · 70/80/90% · 3/3/3+</Text>
        <Text style={styles.week}>3주 · 75/85/95% · 점진적 저반복</Text>
        <Text style={styles.week}>4주 · 40/50/60% · 회복 5/5/5</Text>
      </View>
      <Text style={styles.fsl}>1~3주차에는 메인 세트 뒤 첫 번째 세트 중량으로 같은 리프트를 5회 × 5세트 보충합니다. 4주차 회복 주에는 보충 세트를 생략합니다.</Text>
      <Text style={styles.progress}>사이클이 끝나면 TM은 상체 최대 +2.5kg, 하체 최대 +5kg으로 계산됩니다.</Text>
      <Pressable style={styles.principlesButton} onPress={() => setPrinciplesVisible(true)}>
        <Text style={styles.principlesButtonText}>운동 원칙 보기</Text>
      </Pressable>
      <Pressable style={styles.button} onPress={onConfigure}>
        <Text style={styles.buttonText}>{isConfigured ? 'TM 수정' : 'TM 설정 후 시작'}</Text>
      </Pressable>
      <Modal visible={principlesVisible} transparent animationType="fade" onRequestClose={() => setPrinciplesVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setPrinciplesVisible(false)} />
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalEyebrow}>Strength Cycle</Text>
              <Text style={styles.modalTitle}>운동 원칙</Text>
              <Text style={styles.modalCopy}>TM은 실제 1RM보다 보수적으로 잡고, 정해진 최소 반복을 안정적으로 쌓는 방식입니다. + 세트는 실패가 아니라 1~2회 여유(RIR)를 남기고 마칩니다.</Text>
              <Text style={styles.modalHeading}>주차와 보충 세트</Text>
              <Text style={styles.modalCopy}>1주차는 5회 중심, 2주차는 3회 중심, 3주차는 저반복 고중량, 4주차는 회복 주로 진행합니다. 1~3주차에는 첫 메인 세트 중량으로 5회 × 5세트 보충을 수행합니다.</Text>
              <Text style={styles.modalHeading}>최소 반복에 실패했을 때</Text>
              <Text style={styles.modalCopy}>고정 세트나 + 세트에서 목표 최소 반복에 못 미치면 실패로 기록합니다. 실패까지 계속 밀지 말고 보충 세트는 줄이거나 생략하세요. 앱에서는 완료 시 같은 주차·같은 리프트 재시도, TM 하향 후 재시도, 이번만 진행을 선택할 수 있습니다.</Text>
              <Text style={styles.modalHeading}>권장 선택</Text>
              <Text style={styles.modalCopy}>한 번의 실패는 수면·통증·기술을 먼저 점검하고 같은 주차·같은 리프트 재시도를 권합니다. 반복해서 실패하면 상체 TM은 2.5kg, 하체 TM은 5kg 낮춰 다시 쌓습니다.</Text>
            </ScrollView>
            <Pressable style={styles.modalCloseButton} onPress={() => setPrinciplesVisible(false)}>
              <Text style={styles.modalCloseText}>확인</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: '#10233D', borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: '#1D4E89' },
  eyebrow: { color: '#93C5FD', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  title: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
  copy: { color: '#DBEAFE', fontSize: 13, lineHeight: 19 },
  status: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', backgroundColor: '#1D4E89', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 7 },
  weekGrid: { backgroundColor: '#0B1A2F', borderRadius: 10, padding: 10, gap: 4 },
  week: { color: '#E2E8F0', fontSize: 12, lineHeight: 18 },
  fsl: { color: '#CFFAFE', fontSize: 12, lineHeight: 18 },
  progress: { color: '#BFDBFE', fontSize: 12, lineHeight: 18 },
  principlesButton: { alignItems: 'center', borderWidth: 1, borderColor: '#60A5FA', borderRadius: 10, paddingVertical: 10 },
  principlesButtonText: { color: '#BFDBFE', fontSize: 13, fontWeight: '800' },
  button: { alignItems: 'center', backgroundColor: '#2563EB', borderRadius: 10, paddingVertical: 11, marginTop: 2 },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: 20 },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.8)' },
  modalCard: { maxHeight: '80%', backgroundColor: '#0B1424', borderColor: '#2563EB', borderWidth: 1, borderRadius: 18, padding: 18, gap: 14 },
  modalEyebrow: { color: '#60A5FA', fontSize: 11, fontWeight: '800', letterSpacing: 0.7, marginBottom: 5 },
  modalTitle: { color: '#F8FAFC', fontSize: 21, fontWeight: '800', marginBottom: 10 },
  modalHeading: { color: '#DBEAFE', fontSize: 14, fontWeight: '800', marginTop: 16, marginBottom: 5 },
  modalCopy: { color: '#CBD5E1', fontSize: 13, lineHeight: 20 },
  modalCloseButton: { alignItems: 'center', backgroundColor: '#2563EB', borderRadius: 11, paddingVertical: 12 },
  modalCloseText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
