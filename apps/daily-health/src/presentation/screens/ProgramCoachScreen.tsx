import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Network from 'expo-network';
import LocalCoach from 'local-coach';
import type { CoachModelState } from '../../application/ports/CoachModelGateway';
import { useProfileContext } from '../../application/contexts/ProfileContext';
import { useProgramContext } from '../../application/contexts/ProgramContext';
import { isTrainingProfileComplete } from '../../domain/entities/trainingProfile';
import { selectProgramTemplate } from '../../domain/programCoach/templateSelection';
import { buildCoachProgramDraft } from '../../domain/programCoach/programDraftBuilder';
import { buildCoachPrompt } from '../../domain/programCoach/buildCoachPrompt';
import { parseCoachChangeRequest, type CoachChangeRequest } from '../../domain/programCoach/changeRequest';
import { applyPartialChange } from '../../domain/programCoach/applyPartialChange';
import { formatDownloadSize, getDownloadPercent } from '../../domain/programCoach/downloadProgress';
import { toDownloadFailureCode } from '../../domain/programCoach/downloadFailure';
import { LocalCoachModelGateway, fromNativeState } from '../../infrastructure/coach/LocalCoachModelGateway';

const gateway = new LocalCoachModelGateway(LocalCoach);

const blockedReasonLabels: Record<string, string> = {
  ABI: '64비트 ARM 기기가 필요합니다.',
  RAM: 'RAM 8GB 이상의 기기가 필요합니다.',
  STORAGE: '모델 설치 전 여유 공간 6GB가 필요합니다.',
  ANDROID_VERSION: 'Android 8.0 이상이 필요합니다.',
};

const failureMessages: Record<string, string> = {
  MANIFEST: '모델 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.',
  NETWORK: '네트워크 연결을 확인한 뒤 다시 시도해주세요.',
  CHECKSUM: '받은 모델 파일이 손상됐습니다. 다시 다운로드해주세요.',
  INITIALIZATION: '모델을 실행하지 못했습니다. 모델을 삭제한 뒤 다시 받아보세요.',
};

export const ProgramCoachScreen: React.FC = () => {
  const { profile } = useProfileContext();
  const { programs, createProgram, updateProgram } = useProgramContext();
  const [modelState, setModelState] = useState<CoachModelState>({ kind: 'blocked', reasons: ['ANDROID_VERSION'] });
  const [loading, setLoading] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [message, setMessage] = useState('');
  const [streamedReply, setStreamedReply] = useState('');
  const [proposal, setProposal] = useState<CoachChangeRequest | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ role: 'user' | 'coach'; text: string }>>([]);

  const refreshState = async () => {
    setLoading(true);
    try {
      setModelState(await gateway.getState());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refreshState(); }, []);

  useEffect(() => {
    const subscription = LocalCoach.subscribeDownloadProgress((progress) => setModelState(fromNativeState(progress)));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!selectedProgramId && programs[0]) setSelectedProgramId(programs[0].id);
  }, [programs, selectedProgramId]);

  const startDownload = async () => {
    if (!termsAccepted || modelState.kind !== 'missing') return;
    const network = await Network.getNetworkStateAsync();
    if (network.isConnected !== true || network.type !== Network.NetworkStateType.WIFI) {
      Alert.alert('Wi-Fi 필요', '약 3GB 모델은 Wi-Fi에 연결된 상태에서만 다운로드할 수 있습니다.');
      return;
    }
    setModelState({ kind: 'downloading', bytesDownloaded: 0, bytesTotal: modelState.bytesTotal, bytesPerSecond: 0 });
    try {
      await gateway.downloadModel();
      await refreshState();
    } catch (error) {
      setModelState({ kind: 'failed', code: toDownloadFailureCode(error), recoverable: true });
      Alert.alert('모델 다운로드 실패', error instanceof Error ? error.message : 'Wi-Fi 연결을 확인한 뒤 다시 시도해주세요.');
    }
  };

  const deleteModel = () => {
    Alert.alert('모델 삭제', '다운로드한 로컬 AI 모델을 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제', style: 'destructive', onPress: () => {
          void gateway.deleteModel().then(refreshState).catch(() => Alert.alert('삭제 실패', '모델을 삭제하지 못했습니다.'));
        },
      },
    ]);
  };

  const create = () => {
    if (!isTrainingProfileComplete(profile.trainingProfile)) {
      Alert.alert('프로필 설정 필요', 'AI 운동 도우미 설정을 먼저 완료해주세요.');
      return;
    }
    const draft = buildCoachProgramDraft(selectProgramTemplate(profile.trainingProfile), Date.now());
    createProgram(draft);
    Alert.alert('프로그램 생성 완료', `${draft.name}을 내 프로그램에 추가했어요.`);
  };

  const selectedProgram = programs.find((program) => program.id === selectedProgramId) ?? programs[0];
  const ask = async () => {
    const program = selectedProgram;
    if (!program || !message.trim()) return;
    const userText = message.trim();
    setHistory((items) => [...items, { role: 'user', text: userText }]);
    setMessage('');
    setStreamedReply('');
    setLoading(true);
    try {
      const raw = await gateway.generate(buildCoachPrompt({
        programName: program.name,
        exerciseIds: program.days.flatMap((day) => day.exercises.map((exercise) => exercise.presetId).filter(Boolean) as string[]),
        userMessage: userText,
      }), (token) => setStreamedReply((current) => current + token));
      const next = parseCoachChangeRequest(raw);
      const text = next.type === 'question' ? next.question : next.summary;
      setProposal(next);
      setStreamedReply(text);
      setHistory((items) => [...items, { role: 'coach', text }]);
    } catch {
      const text = '제안 형식을 해석하지 못했어요. 질문을 더 구체적으로 입력해주세요.';
      setStreamedReply(text);
      setHistory((items) => [...items, { role: 'coach', text }]);
    } finally {
      setLoading(false);
    }
  };

  const apply = () => {
    const program = selectedProgram;
    if (!program || !proposal || proposal.type === 'question') return;
    if (proposal.type === 'partial') updateProgram(program.id, (current) => applyPartialChange(current, proposal));
    else if (proposal.type === 'template') createProgram(buildCoachProgramDraft(proposal.templateId, Date.now()));
    Alert.alert('변경 적용', proposal.summary);
    setProposal(null);
  };

  const preview = proposal?.type === 'partial'
    ? `${proposal.presetId}: ${proposal.sets}세트 x ${proposal.reps}회, 휴식 ${proposal.restSeconds}초`
    : proposal?.type === 'template' ? `새 프로그램: ${proposal.templateId}` : null;

  const modelPanel = () => {
    if (loading && modelState.kind === 'blocked') return <ActivityIndicator color="#27AE60" />;
    if (modelState.kind === 'blocked') return <View style={styles.panel}><Text style={styles.modelName}>이 기기에서는 설치할 수 없습니다</Text>{modelState.reasons.map((reason) => <Text key={reason} style={styles.notice}>{blockedReasonLabels[reason]}</Text>)}</View>;
    if (modelState.kind === 'missing') return <View style={styles.panel}><Text style={styles.modelName}>{modelState.modelName}</Text><Text style={styles.secondaryNotice}>온디바이스 AI 모델 · {formatDownloadSize(modelState.bytesTotal)}</Text><Text style={styles.progressText}>다운로드 후에도 대화와 운동 정보는 휴대폰 밖으로 전송되지 않습니다.</Text><Pressable style={styles.termsRow} onPress={() => setTermsAccepted((accepted) => !accepted)}><View style={[styles.checkbox, termsAccepted && styles.checkboxChecked]} /> <Text style={styles.termsText}>Gemma 이용약관을 확인했고 모델 다운로드에 동의합니다.</Text></Pressable><Pressable onPress={() => void Linking.openURL(modelState.noticeUrl)}><Text style={styles.link}>Gemma 이용약관 보기</Text></Pressable><Pressable disabled={!termsAccepted} style={[styles.button, !termsAccepted && styles.buttonDisabled]} onPress={() => void startDownload()}><Text style={styles.buttonText}>Wi-Fi로 모델 다운로드</Text></Pressable></View>;
    if (modelState.kind === 'downloading') {
      const percent = getDownloadPercent(modelState.bytesDownloaded, modelState.bytesTotal);
      return <View style={styles.panel}><Text style={styles.modelName}>Gemma 3n E2B 다운로드 중</Text><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${percent}%` }]} /></View><Text style={styles.progressText}>{percent}% · {formatDownloadSize(modelState.bytesDownloaded)} / {formatDownloadSize(modelState.bytesTotal)}</Text><Text style={styles.secondaryNotice}>{formatDownloadSize(modelState.bytesPerSecond)}/s · 중단돼도 다음 다운로드에서 이어받습니다.</Text></View>;
    }
    if (modelState.kind === 'failed') return <View style={styles.panel}><Text style={styles.modelName}>모델 준비 실패</Text><Text style={styles.notice}>{failureMessages[modelState.code]}</Text><Pressable style={styles.button} onPress={() => void refreshState()}><Text style={styles.buttonText}>다시 확인</Text></Pressable><Pressable style={styles.secondaryButton} onPress={deleteModel}><Text style={styles.buttonText}>모델 삭제 후 다시 받기</Text></Pressable></View>;
    return null;
  };

  if (modelState.kind !== 'ready') return <ScrollView contentContainerStyle={styles.container}><Text style={styles.title}>AI 운동 도우미</Text><Text style={styles.body}>휴대폰 안에서만 실행되는 로컬 AI로 프로그램을 만들고 수정합니다.</Text>{modelPanel()}</ScrollView>;

  return <ScrollView contentContainerStyle={styles.container}><Text style={styles.title}>AI 운동 도우미</Text><Text style={styles.body}>로컬 모델 준비 완료 · 대화 내용은 저장되지 않습니다.</Text><Pressable style={styles.button} onPress={create}><Text style={styles.buttonText}>내 조건으로 프로그램 만들기</Text></Pressable><View style={styles.programs}>{programs.map((program) => <Pressable key={program.id} onPress={() => setSelectedProgramId(program.id)} style={[styles.programChip, selectedProgram?.id === program.id && styles.programChipActive]}><Text style={styles.programText}>{program.name}</Text></Pressable>)}</View>{history.map((item, index) => <Text key={`${item.role}-${index}`} style={[styles.reply, item.role === 'user' && styles.userReply]}>{item.text}</Text>)}{loading && <ActivityIndicator color="#27AE60" />}{streamedReply ? <Text style={styles.reply}>{streamedReply}</Text> : null}<TextInput value={message} onChangeText={setMessage} placeholder="예: 벤치를 더 근력 위주로 바꾸고 싶어" placeholderTextColor="#6B7280" style={styles.input} multiline /><Pressable style={styles.button} onPress={() => void ask()}><Text style={styles.buttonText}>현재 프로그램에 물어보기</Text></Pressable>{preview ? <Text style={styles.preview}>변경 미리보기{`\n`}{preview}</Text> : null}{proposal && proposal.type !== 'question' ? <Pressable style={styles.button} onPress={apply}><Text style={styles.buttonText}>이 변경 적용</Text></Pressable> : null}<Pressable style={styles.secondaryButton} onPress={deleteModel}><Text style={styles.buttonText}>로컬 모델 삭제</Text></Pressable></ScrollView>;
};

const styles = StyleSheet.create({
  container:{ flexGrow:1, backgroundColor:'#050607', padding:24, gap:16 }, title:{ color:'#fff', fontSize:26, fontWeight:'800' }, body:{ color:'#9CA3AF', fontSize:15, lineHeight:22 }, button:{ backgroundColor:'#27AE60', borderRadius:14, padding:16, alignItems:'center' }, buttonDisabled:{ opacity:0.45 }, secondaryButton:{ backgroundColor:'#123525', borderRadius:14, padding:16, alignItems:'center', borderWidth:1, borderColor:'#27AE60' }, buttonText:{ color:'#fff', fontSize:16, fontWeight:'800' }, notice:{ color:'#FBBF24', fontSize:14, lineHeight:21 }, secondaryNotice:{ color:'#9CA3AF', fontSize:13, lineHeight:20 }, panel:{ gap:12, padding:18, borderRadius:16, backgroundColor:'#101826', borderWidth:1, borderColor:'#1F3A2B' }, modelName:{ color:'#fff', fontSize:18, fontWeight:'800' }, progressTrack:{ height:10, borderRadius:999, overflow:'hidden', backgroundColor:'#243243' }, progressFill:{ height:'100%', borderRadius:999, backgroundColor:'#27AE60' }, progressText:{ color:'#E2E8F0', fontSize:14, lineHeight:21, fontVariant:['tabular-nums'] }, termsRow:{ flexDirection:'row', alignItems:'center', gap:8 }, checkbox:{ width:20, height:20, borderRadius:5, borderWidth:1, borderColor:'#64748B' }, checkboxChecked:{ backgroundColor:'#27AE60', borderColor:'#27AE60' }, termsText:{ flex:1, color:'#E2E8F0', fontSize:13, lineHeight:19 }, link:{ color:'#86EFAC', fontSize:13, textDecorationLine:'underline' }, input:{ minHeight:90, borderWidth:1, borderColor:'#334155', borderRadius:12, color:'#fff', padding:12, textAlignVertical:'top' }, reply:{ color:'#E2E8F0', lineHeight:22, backgroundColor:'#101826', padding:14, borderRadius:12 }, userReply:{ backgroundColor:'#123525' }, programs:{ flexDirection:'row', flexWrap:'wrap', gap:8 }, programChip:{ paddingHorizontal:10, paddingVertical:8, borderRadius:10, borderWidth:1, borderColor:'#334155' }, programChipActive:{ borderColor:'#27AE60', backgroundColor:'#123525' }, programText:{ color:'#E2E8F0', fontSize:12 }, preview:{ color:'#86EFAC', backgroundColor:'#123525', padding:14, borderRadius:12, lineHeight:22 },
});
