import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View, Alert } from 'react-native';

import { submitSupportTicket } from '../../application/support/submitSupportTicket';

type Props = {
  visible: boolean;
  onClose: () => void;
  defaultEmail?: string;     // 네이버 프로필에서 이메일 추출 가능하면 넣기
  appName?: string;          // 앱명 고정값 있으면 전달
  onSaved?: (id: string) => void;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function DevRequestModal({ visible, onClose, defaultEmail, appName, onSaved }: Props) {
  const [email, setEmail] = useState(defaultEmail ?? '');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // useEffect(() => {
  //   if (visible) {
  //     setEmail(defaultEmail ?? '');
  //     setContent('');
  //     setSubmitting(false);
  //   }
  // }, [visible, defaultEmail]);

  const valid = useMemo(
    () => EMAIL_RE.test((email || '').trim()) && (content || '').trim().length > 0,
    [email, content]
  );

  const submit = async () => {
    // if (!valid) {
    //   Alert.alert('알림', '이메일과 요청 내용을 올바르게 입력해 주세요.');
    //   return;
    // }
    try {
      setSubmitting(true);
      const id = await submitSupportTicket({ email, content, appName });
      onSaved?.(id);
      Alert.alert('완료', '요청이 접수되었습니다.');
      setContent('');
      onClose();
    } catch (e: any) {
      Alert.alert('오류', e?.message ?? '전송에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex:1, backgroundColor:'rgba(0,0,0,0.45)', justifyContent:'center', padding:16 }}>
        <View style={{ backgroundColor:'#fff', borderRadius:16, padding:16, gap:12 }}>
          <Text style={{ fontSize:16, fontWeight:'700' }}>개발 요청</Text>

          {/* <TextInput
            placeholder="이메일"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            style={{ borderWidth:1, borderColor:'#e5e7eb', borderRadius:10, padding:12 }}
          /> */}

          <TextInput
            placeholder="요청 내용을 입력하세요"
            multiline
            numberOfLines={5}
            value={content}
            onChangeText={setContent}
            style={{ borderWidth:1, borderColor:'#e5e7eb', borderRadius:10, padding:12, minHeight:120, textAlignVertical:'top' }}
          />

          <View style={{ flexDirection:'row', gap:8, justifyContent:'flex-end' }}>
            <Pressable onPress={onClose} style={{ paddingHorizontal:14, paddingVertical:10 }}>
              <Text>취소</Text>
            </Pressable>
            <Pressable
              onPress={submit}
              disabled={!content || submitting}
              style={{
                paddingHorizontal:16, paddingVertical:12, borderRadius:10,
                backgroundColor: (!valid || submitting) ? '#9ca3af' : '#2563eb'
              }}
            >
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={{ color:'#fff', fontWeight:'700' }}>전송</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
