import React, { forwardRef } from 'react';
import { WebView, WebViewProps } from 'react-native-webview';

type Props = WebViewProps & { blockedPatterns?: RegExp[] };

const DEFAULT_BLOCKED = [
  /https?:\/\/apis\.naver\.com\/commentBox\/cbox/i, // 내부 댓글 API 직접 호출 금지(실수 방지)
];

const WebViewShell = forwardRef<WebView, Props>(({ blockedPatterns = DEFAULT_BLOCKED, ...props }, ref) => {
  return (
    <WebView
      ref={ref}
      javaScriptEnabled
      domStorageEnabled
      allowFileAccess={false}
      setSupportMultipleWindows={false}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={(req) => {
        if (blockedPatterns.some((re) => re.test(req.url))) return false;
        return true;
      }}
      {...props}
    />
  );
});

export default WebViewShell;
