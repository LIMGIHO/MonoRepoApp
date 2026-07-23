import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import GenAiCoach from 'genai-coach';
import { useProfileContext } from '../../application/contexts/ProfileContext';
import { useProgramContext } from '../../application/contexts/ProgramContext';
import { isTrainingProfileComplete } from '../../domain/entities/trainingProfile';
import { selectProgramTemplate } from '../../domain/programCoach/templateSelection';
import { buildCoachProgramDraft } from '../../domain/programCoach/programDraftBuilder';

export const ProgramCoachScreen: React.FC = () => {
  const { profile } = useProfileContext();
  const { createProgram } = useProgramContext();
  const [status, setStatus] = useState('UNAVAILABLE');
  const [loading, setLoading] = useState(true);
  useEffect(() => { GenAiCoach.getStatus().then(setStatus).finally(() => setLoading(false)); }, []);
  const create = () => {
    if (!isTrainingProfileComplete(profile.trainingProfile)) { Alert.alert('프로필 설정 필요', 'AI 운동 도우미 설정을 먼저 완료해주세요.'); return; }
    const draft = buildCoachProgramDraft(selectProgramTemplate(profile.trainingProfile), Date.now());
    createProgram(draft);
    Alert.alert('프로그램 생성 완료', `${draft.name}을 내 프로그램에 추가했어요.`);
  };
  const download = async () => { setLoading(true); try { await GenAiCoach.download(); setStatus('AVAILABLE'); } catch { Alert.alert('모델 다운로드 실패', 'Wi-Fi 연결을 확인한 뒤 다시 시도해주세요.'); } finally { setLoading(false); } };
  return <View style={styles.container}><Text style={styles.title}>AI 운동 도우미</Text><Text style={styles.body}>프로필 장비와 목표를 바탕으로 프로그램을 만듭니다.</Text>{loading ? <ActivityIndicator color="#27AE60" /> : status === 'DOWNLOADABLE' ? <Pressable style={styles.button} onPress={download}><Text style={styles.buttonText}>Wi-Fi로 AI 모델 다운로드</Text></Pressable> : status === 'AVAILABLE' ? <Pressable style={styles.button} onPress={create}><Text style={styles.buttonText}>내 조건으로 프로그램 만들기</Text></Pressable> : <Text style={styles.notice}>이 기기에서는 온디바이스 AI를 지원하지 않습니다.</Text>}</View>;
};
const styles = StyleSheet.create({ container:{flex:1,backgroundColor:'#050607',padding:24,gap:16},title:{color:'#fff',fontSize:26,fontWeight:'800'},body:{color:'#9CA3AF',fontSize:15,lineHeight:22},button:{backgroundColor:'#27AE60',borderRadius:14,padding:16,alignItems:'center'},buttonText:{color:'#fff',fontSize:16,fontWeight:'800'},notice:{color:'#FBBF24',fontSize:14} });
