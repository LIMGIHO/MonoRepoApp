import React, { useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  ViewStyle,
  Dimensions,
} from 'react-native';
import { WebView } from 'react-native-webview';
import Colors from '@shared/constants/Colors';
import { LoadingSpinner } from './LoadingSpinner';

interface TurnstileWidgetProps {
  siteKey: string;
  onSuccess: (token: string) => void;
  onError: (error: string) => void;
  style?: ViewStyle;
  theme?: 'light' | 'dark' | 'auto';
}

const { width } = Dimensions.get('window');

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({
  siteKey,
  onSuccess,
  onError,
  style,
  theme = 'auto',
}) => {
  const webViewRef = useRef<WebView>(null);
  const [isLoading, setIsLoading] = useState(true);

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
        <style>
            body {
                margin: 0;
                padding: 20px;
                display: flex;
                justify-content: center;
                align-items: center;
                min-height: 100vh;
                background-color: transparent;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            }
            .turnstile-container {
                display: flex;
                justify-content: center;
                align-items: center;
            }
            .error-message {
                color: #dc2626;
                text-align: center;
                padding: 20px;
                border: 1px solid #fecaca;
                border-radius: 8px;
                background-color: #fef2f2;
                margin: 20px;
            }
        </style>
    </head>
    <body>
        <div class="turnstile-container">
            <div id="turnstile-widget"></div>
        </div>
        
        <script>
            function onTurnstileLoad() {
                try {
                    window.turnstile.render('#turnstile-widget', {
                        sitekey: '${siteKey}',
                        theme: '${theme}',
                        callback: function(token) {
                            window.ReactNativeWebView.postMessage(JSON.stringify({
                                type: 'success',
                                token: token
                            }));
                        },
                        'error-callback': function() {
                            window.ReactNativeWebView.postMessage(JSON.stringify({
                                type: 'error',
                                message: 'Turnstile 검증에 실패했습니다'
                            }));
                        },
                        'expired-callback': function() {
                            window.ReactNativeWebView.postMessage(JSON.stringify({
                                type: 'error',
                                message: 'Turnstile 토큰이 만료되었습니다'
                            }));
                        }
                    });
                } catch (error) {
                    document.body.innerHTML = '<div class="error-message">Turnstile을 로드할 수 없습니다. 네트워크 연결을 확인해주세요.</div>';
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'error',
                        message: 'Turnstile 로드 실패: ' + error.message
                    }));
                }
            }

            // Turnstile 스크립트가 로드되면 위젯을 렌더링
            if (window.turnstile) {
                onTurnstileLoad();
            } else {
                window.addEventListener('load', onTurnstileLoad);
            }
        </script>
    </body>
    </html>
  `;

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      
      switch (data.type) {
        case 'success':
          setIsLoading(false);
          onSuccess(data.token);
          break;
        case 'error':
          setIsLoading(false);
          onError(data.message);
          break;
        default:
          console.warn('Unknown message type from Turnstile:', data.type);
      }
    } catch (error) {
      console.error('Error parsing Turnstile message:', error);
      setIsLoading(false);
      onError('Turnstile 응답을 처리할 수 없습니다');
    }
  };

  const handleLoadEnd = () => {
    // WebView 로딩이 완료되면 Turnstile 로딩 상태는 유지
    // 실제 Turnstile 위젯 로딩은 onSuccess/onError에서 처리
  };

  const handleError = () => {
    setIsLoading(false);
    onError('페이지를 로드할 수 없습니다');
  };

  return (
    <View style={[styles.container, style]}>
      <WebView
        ref={webViewRef}
        source={{ html: htmlContent }}
        style={styles.webView}
        onMessage={handleMessage}
        onLoadEnd={handleLoadEnd}
        onError={handleError}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={false}
        scalesPageToFit={true}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        bounces={false}
      />
      
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <LoadingSpinner text="보안 검증 준비 중..." />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 200,
    width: width - 48,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: Colors.light.background,
  },
  webView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.light.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
