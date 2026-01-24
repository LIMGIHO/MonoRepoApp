import type { StyleProp, ViewStyle } from 'react-native';

export type OnLoadEventPayload = {
  url: string;
};

export type PipAndroidModuleEvents = {
  onPipAction: (params: PipActionEventPayload) => void;
};

export type PipActionEventPayload = {
  action: 'next-set' | 'alarm-finished';
};

export type PipAndroidViewProps = {
  url: string;
  onLoad: (event: { nativeEvent: OnLoadEventPayload }) => void;
  style?: StyleProp<ViewStyle>;
};
