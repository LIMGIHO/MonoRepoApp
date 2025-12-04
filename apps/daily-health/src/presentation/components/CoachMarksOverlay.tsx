import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Dimensions, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

type Rect = { x: number; y: number; width: number; height: number };

export type CoachMarkStep = {
    id: string;
    title: string;
    description: string;
    targetRef: React.RefObject<View>;
    placement?: 'top' | 'bottom';
};

type Props = {
    visible: boolean;
    steps: CoachMarkStep[];
    currentIndex: number;
    onNext: () => void;
    onSkip: () => void;
};

export const CoachMarksOverlay: React.FC<Props> = ({ visible, steps, currentIndex, onNext, onSkip }) => {
    const [targetRect, setTargetRect] = useState<Rect | null>(null);
    const fadeAnim = useMemo(() => new Animated.Value(0), []);
    const step = steps[currentIndex];

    useEffect(() => {
        if (!visible || !step) return;
        const measure = () => {
            const node = step.targetRef.current;
            if (!node) {
                setTargetRect(null);
                return;
            }
            node.measureInWindow((x, y, width, height) => {
                setTargetRect({ x, y, width, height });
            });
        };
        const timer = setTimeout(measure, 50);
        return () => clearTimeout(timer);
    }, [currentIndex, step, visible]);

    useEffect(() => {
        if (!visible) return;
        fadeAnim.setValue(0);
        Animated.timing(fadeAnim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    }, [fadeAnim, visible]);

    if (!visible || !step || currentIndex >= steps.length) {
        return null;
    }

    const windowHeight = Dimensions.get('window').height;
    const estimatedCardHeight = 170;
    const margin = 14;
    const targetY = targetRect?.y ?? windowHeight / 2;
    const targetHeight = targetRect?.height ?? 0;
    const cardTop =
        step.placement === 'top'
            ? Math.max(24, targetY - estimatedCardHeight - margin)
            : Math.min(windowHeight - estimatedCardHeight - 24, targetY + targetHeight + margin);

    const isLast = currentIndex === steps.length - 1;

    return (
        <Modal visible transparent animationType="fade">
            <Animated.View style={[StyleSheet.absoluteFill, styles.overlay, { opacity: fadeAnim }]}>
                {targetRect ? (
                    <View
                        pointerEvents="none"
                        style={[
                            styles.highlight,
                            {
                                top: targetRect.y - 6,
                                left: targetRect.x - 6,
                                width: targetRect.width + 12,
                                height: targetRect.height + 12,
                            },
                        ]}
                    />
                ) : null}
                <View style={[styles.card, { top: cardTop }]}>
                    <Text style={styles.title}>{step.title}</Text>
                    <Text style={styles.description}>{step.description}</Text>
                    <View style={styles.actions}>
                        <Pressable style={[styles.button, styles.secondary]} onPress={onSkip}>
                            <Text style={styles.buttonTextSecondary}>건너뛰기</Text>
                        </Pressable>
                        <Pressable style={[styles.button, styles.primary]} onPress={onNext}>
                            <Text style={styles.buttonTextPrimary}>{isLast ? '완료' : '다음'}</Text>
                        </Pressable>
                    </View>
                    <Text style={styles.progress}>{currentIndex + 1} / {steps.length}</Text>
                </View>
            </Animated.View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        backgroundColor: 'rgba(0,0,0,0.55)',
        padding: 16,
    },
    highlight: {
        position: 'absolute',
        borderRadius: 12,
        borderWidth: 2,
        borderColor: '#60A5FA',
        backgroundColor: 'rgba(96,165,250,0.1)',
    },
    card: {
        position: 'absolute',
        left: 16,
        right: 16,
        backgroundColor: '#0B1220',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    title: {
        color: '#F9FAFB',
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 8,
    },
    description: {
        color: '#CBD5E1',
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 16,
    },
    actions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    button: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
        borderWidth: 1,
    },
    primary: {
        backgroundColor: '#2563EB',
        borderColor: '#1D4ED8',
    },
    secondary: {
        backgroundColor: '#0B1220',
        borderColor: '#1F2937',
    },
    buttonTextPrimary: {
        color: '#F8FAFC',
        fontSize: 14,
        fontWeight: '700',
    },
    buttonTextSecondary: {
        color: '#E5E7EB',
        fontSize: 14,
        fontWeight: '600',
    },
    progress: {
        marginTop: 10,
        color: '#9CA3AF',
        fontSize: 12,
        textAlign: 'right',
    },
});

export default CoachMarksOverlay;
