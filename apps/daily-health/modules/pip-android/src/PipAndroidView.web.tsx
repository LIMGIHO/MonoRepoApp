import * as React from 'react';

import { PipAndroidViewProps } from './PipAndroid.types';

export default function PipAndroidView(props: PipAndroidViewProps) {
  return (
    <div>
      <iframe
        style={{ flex: 1 }}
        src={props.url}
        onLoad={() => props.onLoad({ nativeEvent: { url: props.url } })}
      />
    </div>
  );
}
