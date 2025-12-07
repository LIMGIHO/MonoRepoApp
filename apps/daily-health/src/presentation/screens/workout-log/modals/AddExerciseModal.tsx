import React from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { NumericStepper } from '../../../components/NumericStepper';
import styles from '../styles';

type AddExerciseModalProps = {
    visible: boolean;
    name: string;
    sets: number;
    reps: number;
    weight: number;
    onChangeName: (value: string) => void;
    onSelectSets: (value: number) => void;
    onSelectReps: (value: number) => void;
    onSelectWeight: (value: number) => void;
    onClose: () => void;
    onSubmit: () => void;
    recommendedExercises: string[];
};

const CHIP_OPTIONS = {
    sets: [1, 2, 3, 4, 5],
    reps: [8, 10, 12, 15],
    weight: [0, 10, 20, 30, 40],
};

export const AddExerciseModal: React.FC<AddExerciseModalProps> = ({
    visible,
    name,
    sets,
    reps,
    weight,
    onChangeName,
    onSelectSets,
    onSelectReps,
    onSelectWeight,
    onClose,
    onSubmit,
    recommendedExercises,
}) => {
    if (!visible) {
        return null;
    }
    const canSubmit = name.trim().length > 0;
    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.addExerciseOverlay}>
                <Pressable style={styles.addExerciseBackdrop} onPress={onClose} />
                <View style={styles.addExerciseCard}>
                    <View style={styles.addExerciseHeader}>
                        <Text style={styles.addExerciseTitle}>자유 운동 추가</Text>
                        <Pressable onPress={onClose}>
                            <Text style={styles.addExerciseClose}>✕</Text>
                        </Pressable>
                    </View>

                    <View style={styles.addExerciseSection}>
                        <Text style={styles.addExerciseLabel}>운동 이름</Text>
                        <TextInput
                            style={styles.addExerciseInput}
                            placeholder="예: 플랭크"
                            placeholderTextColor="#6B7280"
                            value={name}
                            onChangeText={onChangeName}
                        />
                        {recommendedExercises.length > 0 ? (
                            <View style={styles.addExercisePickerBox}>
                                <View style={styles.addExercisePickerHeader}>
                                    <Text style={styles.addExercisePickerTitle}>기본 운동 선택</Text>
                                    <Text style={styles.addExercisePickerHint}>내 프로그램/프리셋에서 골라 입력하세요.</Text>
                                </View>
                                <ScrollView style={styles.addExercisePickerList}>
                                    {recommendedExercises.map((rec) => (
                                        <Pressable
                                            key={rec}
                                            style={[styles.addExercisePickerItem, name === rec && styles.addExercisePickerItemActive]}
                                            onPress={() => onChangeName(rec)}
                                        >
                                            <Text
                                                style={[
                                                    styles.addExercisePickerText,
                                                    name === rec && styles.addExercisePickerTextActive,
                                                ]}
                                            >
                                                {rec}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </ScrollView>
                            </View>
                        ) : null}
                    </View>

                    <View style={styles.addExerciseSection}>
                        <Text style={styles.addExerciseLabel}>세트 수</Text>
                        <NumericStepper
                            value={sets}
                            min={1}
                            max={12}
                            step={1}
                            onChange={onSelectSets}
                            orientation="horizontal"
                            size="compact"
                        />
                        <View style={styles.addExerciseChips}>
                            {CHIP_OPTIONS.sets.map((option) => (
                                <Pressable
                                    key={option}
                                    style={[styles.addExerciseChip, sets === option && styles.addExerciseChipActive]}
                                    onPress={() => onSelectSets(option)}
                                >
                                    <Text style={[styles.addExerciseChipText, sets === option && styles.addExerciseChipTextActive]}>
                                        {option}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    <View style={styles.addExerciseSection}>
                        <Text style={styles.addExerciseLabel}>반복 횟수</Text>
                        <NumericStepper
                            value={reps}
                            min={1}
                            max={50}
                            step={1}
                            onChange={onSelectReps}
                            orientation="horizontal"
                            size="compact"
                        />
                        <View style={styles.addExerciseChips}>
                            {CHIP_OPTIONS.reps.map((option) => (
                                <Pressable
                                    key={option}
                                    style={[styles.addExerciseChip, reps === option && styles.addExerciseChipActive]}
                                    onPress={() => onSelectReps(option)}
                                >
                                    <Text style={[styles.addExerciseChipText, reps === option && styles.addExerciseChipTextActive]}>
                                        {option}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    <View style={styles.addExerciseSection}>
                        <Text style={styles.addExerciseLabel}>무게 (kg)</Text>
                        <NumericStepper
                            value={weight}
                            min={0}
                            max={300}
                            step={2.5}
                            onChange={onSelectWeight}
                            orientation="horizontal"
                            size="compact"
                        />
                        <View style={styles.addExerciseChips}>
                            {CHIP_OPTIONS.weight.map((option) => (
                                <Pressable
                                    key={option}
                                    style={[styles.addExerciseChip, weight === option && styles.addExerciseChipActive]}
                                    onPress={() => onSelectWeight(option)}
                                >
                                    <Text style={[styles.addExerciseChipText, weight === option && styles.addExerciseChipTextActive]}>
                                        {option}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    <Pressable
                        style={[styles.addExerciseSubmit, !canSubmit && styles.addExerciseSubmitDisabled]}
                        onPress={onSubmit}
                        disabled={!canSubmit}
                    >
                        <Text style={styles.addExerciseSubmitText}>추가</Text>
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
};

export default AddExerciseModal;
