import { requireNativeView } from 'expo';
import * as React from 'react';

import { PipAndroidViewProps } from './PipAndroid.types';

const NativeView: React.ComponentType<PipAndroidViewProps> =
  requireNativeView('PipAndroid');

export default function PipAndroidView(props: PipAndroidViewProps) {
  return <NativeView {...props} />;
}
