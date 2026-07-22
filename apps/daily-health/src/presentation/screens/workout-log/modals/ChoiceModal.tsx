import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import styles from '../styles';

export type ChoiceOption = {
  label: string;
  onPress?: () => void;
  /** 권장 동작은 강조하고, 취소는 흐리게 보여준다. */
  tone?: 'default' | 'primary' | 'cancel';
};

export type ChoicePrompt = {
  title: string;
  message?: string;
  options: ChoiceOption[];
};

type Props = {
  prompt: ChoicePrompt | null;
  onDismiss: () => void;
};

const toneStyles = {
  default: { background: '#111827', border: '#1F2937', text: '#E5E7EB' },
  primary: { background: '#2563EB', border: '#2563EB', text: '#F9FAFB' },
  cancel: { background: 'transparent', border: 'transparent', text: '#9CA3AF' },
} as const;

/**
 * 시스템 Alert은 앱의 어두운 테마와 어울리지 않아, 같은 선택지를 앱 모달 스타일로 보여준다.
 */
export const ChoiceModal: React.FC<Props> = ({ prompt, onDismiss }) => {
  if (!prompt) {
    return null;
  }

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onDismiss}>
      <View style={styles.setModalOverlay}>
        <Pressable style={styles.setModalBackdrop} onPress={onDismiss} />
        <View style={styles.setModalCard}>
          <Text style={styles.setModalTitle}>{prompt.title}</Text>
          {prompt.message ? <Text style={styles.setModalSubtitle}>{prompt.message}</Text> : null}
          <View style={{ marginTop: 14, gap: 8 }}>
            {prompt.options.map((option) => {
              const tone = toneStyles[option.tone ?? 'default'];
              return (
                <Pressable
                  key={option.label}
                  style={{
                    backgroundColor: tone.background,
                    borderColor: tone.border,
                    borderWidth: 1,
                    borderRadius: 12,
                    paddingVertical: 12,
                    paddingHorizontal: 14,
                    alignItems: 'center',
                  }}
                  onPress={() => {
                    onDismiss();
                    option.onPress?.();
                  }}
                >
                  <Text style={{ color: tone.text, fontSize: 14, fontWeight: '700' }}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default ChoiceModal;
