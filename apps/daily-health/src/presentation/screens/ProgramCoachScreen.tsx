import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import GenAiCoach from 'genai-coach';
import { useProfileContext } from '../../application/contexts/ProfileContext';
import { useProgramContext } from '../../application/contexts/ProgramContext';
import { isTrainingProfileComplete } from '../../domain/entities/trainingProfile';
import { selectProgramTemplate } from '../../domain/programCoach/templateSelection';
import { buildCoachProgramDraft } from '../../domain/programCoach/programDraftBuilder';
import { buildCoachPrompt } from '../../domain/programCoach/buildCoachPrompt';
import { parseCoachChangeRequest, type CoachChangeRequest } from '../../domain/programCoach/changeRequest';
import { applyPartialChange } from '../../domain/programCoach/applyPartialChange';

export const ProgramCoachScreen: React.FC = () => {
  const { profile } = useProfileContext();
  const { programs, createProgram, updateProgram } = useProgramContext();
  const [status, setStatus] = useState('UNAVAILABLE');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const [proposal, setProposal] = useState<CoachChangeRequest | null>(null);
  useEffect(() => { GenAiCoach.getStatus().then(setStatus).finally(() => setLoading(false)); }, []);
  const create = () => {
    if (!isTrainingProfileComplete(profile.trainingProfile)) { Alert.alert('프로필 설정 필요', 'AI 운동 도우미 설정을 먼저 완료해주세요.'); return; }
    const draft = buildCoachProgramDraft(selectProgramTemplate(profile.trainingProfile), Date.now());
    createProgram(draft);
    Alert.alert('프로그램 생성 완료', `${draft.name}을 내 프로그램에 추가했어요.`);
  };
  const download = async () => { setLoading(true); try { await GenAiCoach.download(); setStatus('AVAILABLE'); } catch { Alert.alert('모델 다운로드 실패', 'Wi-Fi 연결을 확인한 뒤 다시 시도해주세요.'); } finally { setLoading(false); } };
  const ask = async () => { const program = programs[0]; if (!program || !message.trim()) return; setLoading(true); try { const raw = await GenAiCoach.generate(buildCoachPrompt({ programName: program.name, exerciseIds: program.days.flatMap((day) => day.exercises.map((exercise) => exercise.presetId).filter(Boolean) as string[]), userMessage: message.trim() })); const next = parseCoachChangeRequest(raw); setProposal(next); setReply(next.type === 'question' ? next.question : next.summary); } catch { setReply('제안 형식을 해석하지 못했어요. 질문을 더 구체적으로 입력해주세요.'); } finally { setLoading(false); } };
  const apply = () => { const program = programs[0]; if (!program || !proposal || proposal.type === 'question') return; if (proposal.type === 'partial') updateProgram(program.id, (current) => applyPartialChange(current, proposal)); else if (proposal.type === 'template') createProgram(buildCoachProgramDraft(proposal.templateId, Date.now())); Alert.alert('변경 적용', proposal.summary); setProposal(null); };
  return <View style={styles.container}><Text style={styles.title}>AI 운동 도우미</Text><Text style={styles.body}>프로필 장비와 목표를 바탕으로 프로그램을 만듭니다.</Text>{loading ? <ActivityIndicator color="#27AE60" /> : status === 'DOWNLOADABLE' ? <Pressable style={styles.button} onPress={download}><Text style={styles.buttonText}>Wi-Fi로 AI 모델 다운로드</Text></Pressable> : status === 'AVAILABLE' ? <><Pressable style={styles.button} onPress={create}><Text style={styles.buttonText}>내 조건으로 프로그램 만들기</Text></Pressable><TextInput value={message} onChangeText={setMessage} placeholder="예: 벤치를 더 근력 위주로 바꾸고 싶어" placeholderTextColor="#6B7280" style={styles.input} multiline /><Pressable style={styles.button} onPress={ask}><Text style={styles.buttonText}>현재 프로그램에 물어보기</Text></Pressable>{reply ? <Text style={styles.reply}>{reply}</Text> : null}{proposal && proposal.type !== 'question' ? <Pressable style={styles.button} onPress={apply}><Text style={styles.buttonText}>이 변경 적용</Text></Pressable> : null}</> : <Text style={styles.notice}>이 기기에서는 온디바이스 AI를 지원하지 않습니다.</Text>}</View>;
};
const styles = StyleSheet.create({ container:{flex:1,backgroundColor:'#050607',padding:24,gap:16},title:{color:'#fff',fontSize:26,fontWeight:'800'},body:{color:'#9CA3AF',fontSize:15,lineHeight:22},button:{backgroundColor:'#27AE60',borderRadius:14,padding:16,alignItems:'center'},buttonText:{color:'#fff',fontSize:16,fontWeight:'800'},notice:{color:'#FBBF24',fontSize:14},input:{minHeight:90,borderWidth:1,borderColor:'#334155',borderRadius:12,color:'#fff',padding:12,textAlignVertical:'top'},reply:{color:'#E2E8F0',lineHeight:22,backgroundColor:'#101826',padding:14,borderRadius:12} });
