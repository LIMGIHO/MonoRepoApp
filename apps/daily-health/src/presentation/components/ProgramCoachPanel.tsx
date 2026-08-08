import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useProfileContext } from '../../application/contexts/ProfileContext';
import { useWorkoutLogContext } from '../../application/contexts/WorkoutLogContext';
import { getCoachExerciseCatalog } from '../../domain/constants/coachExerciseCatalog';
import type { ProgramDay, WorkoutProgram } from '../../domain/entities/program';
import { parseCoachChangeRequest, type CoachChangeRequest, type CoachChoice } from '../../domain/programCoach/changeRequest';
import { buildCoachContext, type CoachConversationTurn } from '../../domain/programCoach/coachContext';
import { prepareCoachRequest } from '../../domain/programCoach/coachRequest';
import { applyCoachChangeToDays } from '../../domain/programCoach/editingProgram';
import { formatCoachChoiceTurn, guidedCoachStartTurn } from '../../domain/programCoach/guidedConversation';
import type { ProgramTemplateId } from '../../domain/programCoach/templateSelection';
import {
  TAILSCALE_COACH_API_BASE_URL,
  TailscaleCoachGateway,
  type CoachAvailability,
} from '../../infrastructure/coach/TailscaleCoachGateway';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getBottomContentPadding } from '../layout/safeArea';

const gateway = new TailscaleCoachGateway(TAILSCALE_COACH_API_BASE_URL);

type Props = {
  visible: boolean;
  /** 저장된 프로그램이 아니라 지금 편집 중인 상태. */
  editingProgram: WorkoutProgram;
  onApplyDays: (days: ProgramDay[]) => void;
  onCreateRecommendedProgram: (templateId: ProgramTemplateId) => void;
  onDismiss: () => void;
};

const presetName = (presetId: string): string =>
  getCoachExerciseCatalog().find((item) => item.presetId === presetId)?.name ?? presetId;

const describeProposal = (proposal: CoachChangeRequest): string | null => {
  if (proposal.type === 'partial') {
    return `${presetName(proposal.presetId)} · ${proposal.sets}세트 × ${proposal.reps}회 · 휴식 ${proposal.restSeconds}초 · 증량 ${proposal.autoIncrementKg}kg`;
  }
  if (proposal.type === 'replace') {
    return `${presetName(proposal.fromPresetId)} → ${presetName(proposal.toPresetId)}`;
  }
  if (proposal.type === 'add') {
    return `${proposal.dayTitle} · ${presetName(proposal.presetId)} 추가 · ${proposal.sets}세트 × ${proposal.reps}회`;
  }
  if (proposal.type === 'template') {
    return `새 프로그램 추천 · ${proposal.summary}`;
  }
  return null;
};

export const ProgramCoachPanel: React.FC<Props> = ({
  visible,
  editingProgram,
  onApplyDays,
  onCreateRecommendedProgram,
  onDismiss,
}) => {
  const { profile, updateProfile } = useProfileContext();
  const { sessions } = useWorkoutLogContext();
  const insets = useSafeAreaInsets();

  const [availability, setAvailability] = useState<CoachAvailability | null>(null);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<CoachConversationTurn[]>([]);
  const [proposal, setProposal] = useState<CoachChangeRequest | null>(null);
  const [options, setOptions] = useState<CoachChoice[]>([]);
  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    if (!visible) {
      return;
    }
    let cancelled = false;
    setAvailability(null);
    setHistory([]);
    setProposal(null);
    setOptions([]);
    setMessage('');
    void gateway.getAvailability().then((next) => {
      if (!cancelled) {
        setAvailability(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const send = async (userText: string) => {
    // 매 턴 현재 편집 상태를 실어 보내야, 방금 적용한 변경까지 반영해 답한다.
    const conversation: CoachConversationTurn[] = [...history, { role: 'user', text: userText }];
    const request = prepareCoachRequest({
      historySharingEnabled: true,
      context: buildCoachContext({
        program: editingProgram,
        trainingProfile: profile.trainingProfile,
        sessions,
        conversation,
      }),
      userMessage: userText,
    });
    if (request.kind !== 'ready') {
      return;
    }

    setHistory(conversation);
    setMessage('');
    setProposal(null);
    setOptions([]);
    setAsking(true);
    try {
      const next = parseCoachChangeRequest(await gateway.generate(request.prompt));
      setProposal(next.type === 'question' ? null : next);
      setOptions(next.type === 'question' ? next.options ?? [] : []);
      setHistory((items) => [
        ...items,
        { role: 'coach', text: next.type === 'question' ? next.question : next.summary },
      ]);
    } catch (error) {
      const text =
        error instanceof Error && error.message.includes('맥북 AI 코치')
          ? error.message
          : '제안을 해석하지 못했어요. 조금 더 구체적으로 말씀해 주세요.';
      setHistory((items) => [...items, { role: 'coach', text }]);
    } finally {
      setAsking(false);
    }
  };

  const requestConsent = (onAccepted: () => void) => {
    Alert.alert(
      '운동 기록 분석 동의',
      'MacBook AI 코치에 지금 편집 중인 프로그램, 훈련 목표·장비, 최근 완료 운동 기록 6개, 이 대화 8턴을 전송합니다. 체중·체지방·심박·웨어러블 수치와 자유 메모는 전송하지 않습니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '동의하고 사용',
          onPress: () => {
            updateProfile({ aiCoachHistorySharingEnabled: true });
            onAccepted();
          },
        },
      ]
    );
  };

  const ask = () => {
    const userText = message.trim();
    if (!userText || asking) {
      return;
    }
    if (!profile.aiCoachHistorySharingEnabled) {
      requestConsent(() => void send(userText));
      return;
    }
    void send(userText);
  };

  const start = () => {
    if (asking) return;
    if (!profile.aiCoachHistorySharingEnabled) {
      requestConsent(() => void send(guidedCoachStartTurn));
      return;
    }
    void send(guidedCoachStartTurn);
  };

  const choose = (choice: CoachChoice) => {
    if (asking) return;
    void send(formatCoachChoiceTurn(choice));
  };

  const applyProposal = () => {
    if (!proposal || proposal.type === 'question') {
      return;
    }
    try {
      if (proposal.type === 'template') {
        onCreateRecommendedProgram(proposal.templateId);
        setHistory((items) => [...items, { role: 'user', text: `새 프로그램으로 추가함: ${proposal.summary}` }]);
        setProposal(null);
        return;
      }
      onApplyDays(applyCoachChangeToDays(editingProgram.days, proposal));
      // 적용 사실을 대화에 남겨, 다음 턴이 방금 바뀐 내용을 알고 이어가도록 한다.
      setHistory((items) => [...items, { role: 'user', text: `적용함: ${proposal.summary}` }]);
      setProposal(null);
    } catch (error) {
      Alert.alert('적용하지 못했어요', error instanceof Error ? error.message : '알 수 없는 오류입니다.');
    }
  };

  const preview = proposal ? describeProposal(proposal) : null;
  const ready = availability?.kind === 'ready';
  const hasStarted = history.length > 0 || asking;

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onDismiss} />
        <View style={[styles.sheet, { paddingBottom: getBottomContentPadding(18, insets.bottom) }]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>AI 코치</Text>
              <Text style={styles.title}>{editingProgram.name}</Text>
            </View>
            <Pressable onPress={onDismiss} hitSlop={10}>
              <Text style={styles.close}>닫기</Text>
            </Pressable>
          </View>

          {availability === null ? (
            <View style={styles.center}>
              <ActivityIndicator color="#27AE60" />
              <Text style={styles.muted}>맥북 AI 코치 연결을 확인하고 있어요.</Text>
            </View>
          ) : !ready ? (
            <View style={styles.center}>
              <Text style={styles.notice}>{availability.message}</Text>
              <Pressable
                style={styles.secondaryButton}
                onPress={() => {
                  setAvailability(null);
                  void gateway.getAvailability().then(setAvailability);
                }}
              >
                <Text style={styles.secondaryButtonText}>연결 다시 확인</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <ScrollView
                ref={scrollRef}
                style={styles.thread}
                contentContainerStyle={styles.threadContent}
                onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
              >
                {history.length === 0 ? (
                  <View style={styles.startPanel}>
                    <Text style={styles.muted}>현재 {editingProgram.name}을 먼저 읽고, 짧은 선택지로 목표를 좁혀갈게요.</Text>
                    <Pressable style={styles.primaryButton} onPress={start} disabled={asking}>
                      <Text style={styles.primaryButtonText}>프로그램 점검 시작</Text>
                    </Pressable>
                  </View>
                ) : (
                  history.map((turn, index) => (
                    <View
                      key={`${turn.role}-${index}`}
                      style={[styles.bubble, turn.role === 'user' ? styles.userBubble : styles.coachBubble]}
                    >
                      <Text style={styles.bubbleText}>{turn.text}</Text>
                    </View>
                  ))
                )}
                {asking ? (
                  <View style={styles.center}>
                    <ActivityIndicator color="#27AE60" />
                    <Text style={styles.muted}>답변을 준비 중이에요. 최대 2분 걸릴 수 있어요.</Text>
                  </View>
                ) : null}
              </ScrollView>

              {preview ? (
                <View style={styles.proposal}>
                  <Text style={styles.proposalLabel}>{proposal?.type === 'template' ? '새 프로그램을 추천해요' : '현재 프로그램을 이렇게 바꿀까요?'}</Text>
                  <Text style={styles.proposalText}>{preview}</Text>
                  <View style={styles.proposalActions}>
                    <Pressable style={styles.secondaryButton} onPress={() => setProposal(null)}>
                      <Text style={styles.secondaryButtonText}>무시</Text>
                    </Pressable>
                    <Pressable style={styles.primaryButton} onPress={applyProposal}>
                      <Text style={styles.primaryButtonText}>{proposal?.type === 'template' ? '새 프로그램 추가' : '적용'}</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {options.length > 0 ? (
                <View style={styles.options}>
                  {options.map((option) => (
                    <Pressable
                      key={option.id}
                      style={[styles.optionButton, asking && styles.buttonDisabled]}
                      onPress={() => choose(option)}
                      disabled={asking}
                    >
                      <Text style={styles.optionButtonText}>{option.label}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {hasStarted ? <View style={styles.composer}>
                <TextInput
                  style={styles.input}
                  value={message}
                  onChangeText={setMessage}
                  placeholder="직접 설명하고 싶다면 입력하세요"
                  placeholderTextColor="#6B7280"
                  multiline
                />
                <Pressable
                  style={[styles.primaryButton, styles.sendButton, asking && styles.buttonDisabled]}
                  onPress={ask}
                  disabled={asking}
                >
                  <Text style={styles.primaryButtonText}>보내기</Text>
                </Pressable>
              </View> : null}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '85%',
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 12,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  eyebrow: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  close: { color: '#9CA3AF', fontSize: 13, fontWeight: '700' },
  center: { alignItems: 'center', gap: 10, paddingVertical: 16 },
  muted: { color: '#9CA3AF', fontSize: 13, lineHeight: 20, textAlign: 'center' },
  notice: { color: '#FBBF24', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  thread: { maxHeight: 320 },
  threadContent: { gap: 8, paddingVertical: 4 },
  startPanel: { alignItems: 'stretch', gap: 12, paddingVertical: 12 },
  bubble: { padding: 12, borderRadius: 12, maxWidth: '92%' },
  userBubble: { backgroundColor: '#123525', alignSelf: 'flex-end' },
  coachBubble: { backgroundColor: '#111827', alignSelf: 'flex-start' },
  bubbleText: { color: '#E2E8F0', fontSize: 14, lineHeight: 21 },
  proposal: {
    gap: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#0B1220',
    borderWidth: 1,
    borderColor: '#2563EB',
  },
  proposalLabel: { color: '#93C5FD', fontSize: 12, fontWeight: '700' },
  proposalText: { color: '#F9FAFB', fontSize: 14, fontWeight: '700', lineHeight: 21 },
  proposalActions: { flexDirection: 'row', gap: 10 },
  options: { gap: 8 },
  optionButton: {
    borderWidth: 1,
    borderColor: '#2E8B57',
    borderRadius: 12,
    backgroundColor: '#123525',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  optionButtonText: { color: '#DCFCE7', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    color: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlignVertical: 'top',
  },
  primaryButton: {
    flex: 1,
    backgroundColor: '#27AE60',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  sendButton: { flex: 0, minHeight: 44 },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#1F2937',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { color: '#E2E8F0', fontSize: 14, fontWeight: '700' },
  buttonDisabled: { opacity: 0.5 },
});

export default ProgramCoachPanel;
