import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useProfileContext } from '../../application/contexts/ProfileContext';
import { useProgramContext } from '../../application/contexts/ProgramContext';
import { isTrainingProfileComplete } from '../../domain/entities/trainingProfile';
import { selectProgramTemplate } from '../../domain/programCoach/templateSelection';
import { buildCoachProgramDraft } from '../../domain/programCoach/programDraftBuilder';
import { buildCoachPrompt } from '../../domain/programCoach/buildCoachPrompt';
import { parseCoachChangeRequest, type CoachChangeRequest } from '../../domain/programCoach/changeRequest';
import { applyPartialChange } from '../../domain/programCoach/applyPartialChange';
import { TAILSCALE_COACH_API_BASE_URL, TailscaleCoachGateway, type CoachAvailability } from '../../infrastructure/coach/TailscaleCoachGateway';

const gateway = new TailscaleCoachGateway(TAILSCALE_COACH_API_BASE_URL);

export const ProgramCoachScreen: React.FC = () => {
  const { profile } = useProfileContext();
  const { programs, createProgram, updateProgram } = useProgramContext();
  const [availability, setAvailability] = useState<CoachAvailability>({ kind: 'unavailable', message: '맥북 AI 코치 연결을 확인하고 있습니다.' });
  const [checkingConnection, setCheckingConnection] = useState(true);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  const [proposal, setProposal] = useState<CoachChangeRequest | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ role: 'user' | 'coach'; text: string }>>([]);

  const refreshConnection = async () => {
    setCheckingConnection(true);
    setAvailability(await gateway.getAvailability());
    setCheckingConnection(false);
  };

  useEffect(() => { void refreshConnection(); }, []);

  useEffect(() => {
    if (!selectedProgramId && programs[0]) setSelectedProgramId(programs[0].id);
  }, [programs, selectedProgramId]);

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
    setAsking(true);
    try {
      const raw = await gateway.generate(buildCoachPrompt({
        programName: program.name,
        exerciseIds: program.days.flatMap((day) => day.exercises.map((exercise) => exercise.presetId).filter(Boolean) as string[]),
        userMessage: userText,
      }));
      const next = parseCoachChangeRequest(raw);
      const text = next.type === 'question' ? next.question : next.summary;
      setProposal(next);
      setHistory((items) => [...items, { role: 'coach', text }]);
    } catch (error) {
      const text = error instanceof Error && error.message.includes('맥북 AI 코치')
        ? error.message
        : '제안 형식을 해석하지 못했어요. 질문을 더 구체적으로 입력해주세요.';
      setHistory((items) => [...items, { role: 'coach', text }]);
    } finally {
      setAsking(false);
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

  if (availability.kind !== 'ready') return <ScrollView contentContainerStyle={styles.container}><Text style={styles.title}>AI 운동 도우미</Text><Text style={styles.body}>맥북의 AI 모델을 Tailscale로 호출해 프로그램을 만들고 수정합니다.</Text><View style={styles.panel}><Text style={styles.modelName}>맥북 AI 코치 연결 필요</Text>{checkingConnection ? <ActivityIndicator color="#27AE60" /> : <Text style={styles.notice}>{availability.message}</Text>}<Text style={styles.secondaryNotice}>질문과 현재 프로그램 정보가 내 MacBook AI 서비스로 전송됩니다. 로컬 모델 다운로드는 필요하지 않습니다.</Text><Pressable style={styles.button} onPress={() => void refreshConnection()}><Text style={styles.buttonText}>연결 다시 확인</Text></Pressable></View></ScrollView>;

  return <ScrollView contentContainerStyle={styles.container}><Text style={styles.title}>AI 운동 도우미</Text><Text style={styles.body}>MacBook AI 코치 연결됨 · 대화 내용은 앱에만 표시됩니다.</Text><Pressable style={styles.button} onPress={create}><Text style={styles.buttonText}>내 조건으로 프로그램 만들기</Text></Pressable><View style={styles.programs}>{programs.map((program) => <Pressable key={program.id} onPress={() => setSelectedProgramId(program.id)} style={[styles.programChip, selectedProgram?.id === program.id && styles.programChipActive]}><Text style={styles.programText}>{program.name}</Text></Pressable>)}</View>{history.map((item, index) => <Text key={`${item.role}-${index}`} style={[styles.reply, item.role === 'user' && styles.userReply]}>{item.text}</Text>)}{asking && <View style={styles.waiting}><ActivityIndicator color="#27AE60" /><Text style={styles.secondaryNotice}>MacBook AI가 답변을 준비 중입니다. 최대 2분 정도 걸릴 수 있어요.</Text></View>}<TextInput value={message} onChangeText={setMessage} placeholder="예: 벤치를 더 근력 위주로 바꾸고 싶어" placeholderTextColor="#6B7280" style={styles.input} multiline /><Pressable style={styles.button} onPress={() => void ask()} disabled={asking}><Text style={styles.buttonText}>현재 프로그램에 물어보기</Text></Pressable>{preview ? <Text style={styles.preview}>변경 미리보기{`\n`}{preview}</Text> : null}{proposal && proposal.type !== 'question' ? <Pressable style={styles.button} onPress={apply}><Text style={styles.buttonText}>이 변경 적용</Text></Pressable> : null}</ScrollView>;
};

const styles = StyleSheet.create({
  container:{ flexGrow:1, backgroundColor:'#050607', padding:24, gap:16 }, title:{ color:'#fff', fontSize:26, fontWeight:'800' }, body:{ color:'#9CA3AF', fontSize:15, lineHeight:22 }, button:{ backgroundColor:'#27AE60', borderRadius:14, padding:16, alignItems:'center' }, buttonText:{ color:'#fff', fontSize:16, fontWeight:'800' }, notice:{ color:'#FBBF24', fontSize:14, lineHeight:21 }, secondaryNotice:{ color:'#9CA3AF', fontSize:13, lineHeight:20 }, panel:{ gap:12, padding:18, borderRadius:16, backgroundColor:'#101826', borderWidth:1, borderColor:'#1F3A2B' }, modelName:{ color:'#fff', fontSize:18, fontWeight:'800' }, waiting:{ alignItems:'center', gap:8, paddingVertical:4 }, input:{ minHeight:90, borderWidth:1, borderColor:'#334155', borderRadius:12, color:'#fff', padding:12, textAlignVertical:'top' }, reply:{ color:'#E2E8F0', lineHeight:22, backgroundColor:'#101826', padding:14, borderRadius:12 }, userReply:{ backgroundColor:'#123525' }, programs:{ flexDirection:'row', flexWrap:'wrap', gap:8 }, programChip:{ paddingHorizontal:10, paddingVertical:8, borderRadius:10, borderWidth:1, borderColor:'#334155' }, programChipActive:{ borderColor:'#27AE60', backgroundColor:'#123525' }, programText:{ color:'#E2E8F0', fontSize:12 }, preview:{ color:'#86EFAC', backgroundColor:'#123525', padding:14, borderRadius:12, lineHeight:22 },
});
