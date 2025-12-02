import React, { useMemo, useRef } from 'react';
import { View, PanResponder, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';

// Tab swipe 순서를 Home → Workout → Calendar → Analysis → Community로 변경
const TAB_ORDER = ['Home', 'Workout', 'Calendar', 'Analysis', 'Community'] as const;

type TabKey = typeof TAB_ORDER[number];

type Props = {
  currentTab: TabKey;
  navigation: { navigate: (tab: TabKey) => void } | null;
  children: React.ReactNode;
};

const SWIPE_THRESHOLD = 50;
const VELOCITY_THRESHOLD = 0.2;

export const SwipeableTabContainer: React.FC<Props> = ({ currentTab, navigation, children }) => {
  const currentIndex = useMemo(() => TAB_ORDER.indexOf(currentTab), [currentTab]);
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt: GestureResponderEvent, gesture: PanResponderGestureState) =>
        Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderRelease: (_evt: GestureResponderEvent, gesture: PanResponderGestureState) => {
        if (!navigation) return;
        const { dx, vx } = gesture;
        const shouldSwipe = Math.abs(dx) > SWIPE_THRESHOLD || Math.abs(vx) > VELOCITY_THRESHOLD;
        if (!shouldSwipe) return;
        const direction = dx < 0 ? 1 : -1; // left swipe -> next tab
        const nextIndex = currentIndex + direction;
        const nextTab = TAB_ORDER[nextIndex];
        if (nextTab) {
          navigation.navigate(nextTab);
        }
      },
    })
  ).current;

  return (
    <View style={{ flex: 1 }} {...panResponder.panHandlers}>
      {children}
    </View>
  );
};

export default SwipeableTabContainer;
