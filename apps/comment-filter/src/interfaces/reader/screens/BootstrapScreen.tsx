import * as React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import WebView from 'react-native-webview';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { FEED_URL } from '../../../domain/reader/naver';

const PROBES = [
  FEED_URL,
  'https://section.blog.naver.com/',
];

export default function BootstrapScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const decidedRef = React.useRef(false);
  const [idx, setIdx] = React.useState(0);

  const decide = (logged: boolean) => {
    if (decidedRef.current) return;
    decidedRef.current = true;
    if (logged) {
      nav.replace('Reader', { initialUrl: FEED_URL });
    } else {
      nav.replace('LoginDecision', { reason: 'not-logged' });
    }
  };

  const onShouldStart = (req: any) => {
    try {
      const url = String(req?.url || '');
      const host = new URL(url).hostname.toLowerCase();
      if (/(^|\.)nid\.naver\.com$|(^|\.)auth\.naver\.com$/.test(host)) {
        decide(false);
        return false;
      }
    } catch {}
    return true;
  };

  const DETECT_LOGIN_JS = `
    (function(){
      try {
        var loginEl = document.querySelector('a[href*="nid.naver.com"], a[href*="auth.naver.com"], a[aria-label*="로그인"], .gnb_login');
        var myEl = document.querySelector('a[href*="/myblog"], a[href*="MyBlog.naver"], [class*="gnb_my"], a[aria-label*="내 프로필"]');
        var logged = !!myEl && !loginEl;
        window.ReactNativeWebView?.postMessage(JSON.stringify({type:'LOGIN_PROBE', logged: !!logged, url: location.href}));
      } catch(e) {
        window.ReactNativeWebView?.postMessage(JSON.stringify({type:'LOGIN_PROBE', error:String(e)}));
      }
    })(); true;
  `;

  const onMessage = (e:any) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data || '{}');
      if (msg?.type === 'LOGIN_PROBE' && typeof msg.logged === 'boolean') {
        decide(!!msg.logged);
      }
    } catch {}
  };

  React.useEffect(() => {
    const t = setTimeout(() => {
      if (!decidedRef.current) {
        if (idx < PROBES.length - 1) setIdx(i => i + 1);
        else decide(false);
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [idx]);

  return (
    <View style={{ flex: 1, alignItems:'center', justifyContent:'center' }}>
      <ActivityIndicator />
      <Text style={{ marginTop: 8 }}>로그인 상태 확인 중…</Text>
      <View style={{ position:'absolute', width:1, height:1, opacity:0 }}>
        <WebView
          source={{ uri: PROBES[idx] }}
          onShouldStartLoadWithRequest={onShouldStart}
          injectedJavaScriptBeforeContentLoaded={DETECT_LOGIN_JS}
          injectedJavaScriptForMainFrameOnly={false}
          onMessage={onMessage}
        />
      </View>
    </View>
  );
}
