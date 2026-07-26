import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Network from 'expo-network';
import GenAiCoach from 'genai-coach';
import { useProfileContext } from '../../application/contexts/ProfileContext';
import { useProgramContext } from '../../application/contexts/ProgramContext';
import { isTrainingProfileComplete } from '../../domain/entities/trainingProfile';
import { type CoachModelStatus } from '../../domain/programCoach/availability';
import { selectProgramTemplate } from '../../domain/programCoach/templateSelection';
import { buildCoachProgramDraft } from '../../domain/programCoach/programDraftBuilder';
import { buildCoachPrompt } from '../../domain/programCoach/buildCoachPrompt';
import { parseCoachChangeRequest, type CoachChangeRequest } from '../../domain/programCoach/changeRequest';
import { applyPartialChange } from '../../domain/programCoach/applyPartialChange';

export const ProgramCoachScreen: React.FC = () => {
  const { profile } = useProfileContext();
  const { programs, createProgram, updateProgram } = useProgramContext();
  const [status, setStatus] = useState<CoachModelStatus>('UNAVAILABLE');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const [proposal, setProposal] = useState<CoachChangeRequest | null>(null);
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ role: 'user' | 'coach'; text: string }>>([]);
  const refreshStatus = async () => {
    setLoading(true);
    try {
      setStatus(await GenAiCoach.getStatus() as CoachModelStatus);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void refreshStatus(); }, []);
  useEffect(() => { if (!selectedProgramId && programs[0]) setSelectedProgramId(programs[0].id); }, [programs, selectedProgramId]);
  const create = () => {
    if (!isTrainingProfileComplete(profile.trainingProfile)) { Alert.alert('프로필 설정 필요', 'AI 운동 도우미 설정을 먼저 완료해주세요.'); return; }
    const draft = buildCoachProgramDraft(selectProgramTemplate(profile.trainingProfile), Date.now());
    createProgram(draft);
    Alert.alert('프로그램 생성 완료', `${draft.name}을 내 프로그램에 추가했어요.`);
  };
  const download = async () => { const state = await Network.getNetworkStateAsync(); if (!state.isConnected || state.type !== Network.NetworkStateType.WIFI) { Alert.alert('Wi-Fi 필요', 'AI 모델 다운로드는 Wi-Fi 연결에서만 진행합니다.'); return; } setLoading(true); try { await GenAiCoach.download(); await refreshStatus(); } catch { Alert.alert('모델 다운로드 실패', 'Wi-Fi 연결을 확인한 뒤 다시 시도해주세요.'); } finally { setLoading(false); } };
  const selectedProgram = programs.find((program) => program.id === selectedProgramId) ?? programs[0];
  const ask = async () => { const program = selectedProgram; if (!program || !message.trim()) return; const userText = message.trim(); setHistory((items) => [...items, { role: 'user', text: userText }]); setMessage(''); setLoading(true); try { const raw = await GenAiCoach.generate(buildCoachPrompt({ programName: program.name, exerciseIds: program.days.flatMap((day) => day.exercises.map((exercise) => exercise.presetId).filter(Boolean) as string[]), userMessage: userText })); const next = parseCoachChangeRequest(raw); const text = next.type === 'question' ? next.question : next.summary; setProposal(next); setReply(text); setHistory((items) => [...items, { role: 'coach', text }]); } catch { const text = '제안 형식을 해석하지 못했어요. 질문을 더 구체적으로 입력해주세요.'; setReply(text); setHistory((items) => [...items, { role: 'coach', text }]); } finally { setLoading(false); } };
  const apply = () => { const program = selectedProgram; if (!program || !proposal || proposal.type === 'question') return; if (proposal.type === 'partial') updateProgram(program.id, (current) => applyPartialChange(current, proposal)); else if (proposal.type === 'template') createProgram(buildCoachProgramDraft(proposal.templateId, Date.now())); Alert.alert('변경 적용', proposal.summary); setProposal(null); };
  const preview = proposal?.type === 'partial' ? `${proposal.presetId}: ${proposal.sets}세트 x ${proposal.reps}회, 휴식 ${proposal.restSeconds}초` : proposal?.type === 'template' ? `새 프로그램: ${proposal.templateId}` : null;
  return <View style={styles.container}><Text style={styles.title}>AI 운동 도우미</Text><Text style={styles.body}>프로필 장비와 목표를 바탕으로 프로그램을 만듭니다.</Text>{loading ? <ActivityIndicator color="#27AE60" /> : status === 'PREPARING' ? <><Text style={styles.notice}>AI 모델을 준비하고 있습니다. Wi-Fi 연결을 유지한 뒤 상태를 다시 확인해주세요.</Text><Pressable style={styles.button} onPress={refreshStatus}><Text style={styles.buttonText}>모델 상태 다시 확인</Text></Pressable></> : status === 'DOWNLOADING' ? <><ActivityIndicator color="#27AE60" /><Text style={styles.notice}>AI 모델을 다운로드하고 있습니다. Wi-Fi 연결을 유지해주세요.</Text><Pressable style={styles.secondaryButton} onPress={refreshStatus}><Text style={styles.buttonText}>다운로드 상태 확인</Text></Pressable></> : status === 'DOWNLOADABLE' ? <Pressable style={styles.button} onPress={download}><Text style={styles.buttonText}>Wi-Fi로 AI 모델 다운로드</Text></Pressable> : status === 'AVAILABLE' ? <><Pressable style={styles.button} onPress={create}><Text style={styles.buttonText}>내 조건으로 프로그램 만들기</Text></Pressable><View style={styles.programs}>{programs.map((program) => <Pressable key={program.id} onPress={() => setSelectedProgramId(program.id)} style={[styles.programChip, selectedProgram?.id === program.id && styles.programChipActive]}><Text style={styles.programText}>{program.name}</Text></Pressable>)}</View>{history.map((item, index) => <Text key={`${item.role}-${index}`} style={[styles.reply, item.role === 'user' && styles.userReply]}>{item.text}</Text>)}<TextInput value={message} onChangeText={setMessage} placeholder="예: 벤치를 더 근력 위주로 바꾸고 싶어" placeholderTextColor="#6B7280" style={styles.input} multiline /><Pressable style={styles.button} onPress={ask}><Text style={styles.buttonText}>현재 프로그램에 물어보기</Text></Pressable>{preview ? <Text style={styles.preview}>변경 미리보기\n{preview}</Text> : null}{proposal && proposal.type !== 'question' ? <Pressable style={styles.button} onPress={apply}><Text style={styles.buttonText}>이 변경 적용</Text></Pressable> : null}</> : <Text style={styles.notice}>이 기기에서는 온디바이스 AI를 지원하지 않습니다.</Text>}</View>;
};
const styles = StyleSheet.create({ container:{flex:1,backgroundColor:'#050607',padding:24,gap:16},title:{color:'#fff',fontSize:26,fontWeight:'800'},body:{color:'#9CA3AF',fontSize:15,lineHeight:22},button:{backgroundColor:'#27AE60',borderRadius:14,padding:16,alignItems:'center'},secondaryButton:{backgroundColor:'#123525',borderRadius:14,padding:16,alignItems:'center',borderWidth:1,borderColor:'#27AE60'},buttonText:{color:'#fff',fontSize:16,fontWeight:'800'},notice:{color:'#FBBF24',fontSize:14,lineHeight:21},input:{minHeight:90,borderWidth:1,borderColor:'#334155',borderRadius:12,color:'#fff',padding:12,textAlignVertical:'top'},reply:{color:'#E2E8F0',lineHeight:22,backgroundColor:'#101826',padding:14,borderRadius:12},userReply:{backgroundColor:'#123525'},programs:{flexDirection:'row',flexWrap:'wrap',gap:8},programChip:{paddingHorizontal:10,paddingVertical:8,borderRadius:10,borderWidth:1,borderColor:'#334155'},programChipActive:{borderColor:'#27AE60',backgroundColor:'#123525'},programText:{color:'#E2E8F0',fontSize:12},preview:{color:'#86EFAC',backgroundColor:'#123525',padding:14,borderRadius:12,lineHeight:22} });
