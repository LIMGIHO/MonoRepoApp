import * as React from 'react';
import { View } from 'react-native';
import WebView, { WebViewNavigation } from 'react-native-webview';
import { FEED_URL, MOBILE_UA, isLoginDomain } from '../../../domain/reader/naver';

type Props = {
  onResult: (hasSession: boolean) => void;
  timeoutMs?: number;
};

export default function SessionProbe({ onResult, timeoutMs = 3000 }: Props) {
  const doneRef = React.useRef(false);

  const finish = (v: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    console.log('=======================SessionProbe finish', v);
    onResult(v);
  };

  React.useEffect(() => {
    const t = setTimeout(() => finish(false), timeoutMs);
    return () => clearTimeout(t);
  }, [timeoutMs]);

  const onNav = (s: WebViewNavigation) => {
    try {
      const url = s.url || '';
      if (!url) return;
      
      console.log('=======================SessionProbe onNav URL:', url);
      
      if (isLoginDomain(url)) return finish(false);
      
      // recommendation.naver로 리다이렉트되면 유효하지 않은 세션
      if (url.includes('recommendation.naver') || url.includes('Recommendation.naver')) {
        console.log('=======================SessionProbe: recommendation detected, invalid session');
        return finish(false);
      }
      
      // FeedList.naver에 도달했으면 일단 대기 (JavaScript로 최종 확인)
      if (new URL(url).href.replace(/\/$/, '') === FEED_URL.replace(/\/$/, '')) {
        console.log('=======================SessionProbe: reached FeedList, waiting for JS check');
        // JavaScript 결과를 기다림 (onMessage에서 처리)
        return;
      }
    } catch {}
  }; 

  const DETECT_LOGIN_JS = `
    (function(){
      setTimeout(function() {
        try {
          var currentUrl = location.href;
          var isRecommendationPage = currentUrl.includes('recommendation.naver');
          
          // 페이지 제목으로 추가 확인
          var title = document.title || '';
          var isRecommendationByTitle = title.includes('추천') || title.includes('recommendation');
          
          // 페이지 내용으로 확인 (추천 페이지 특징적 요소)
          var hasRecommendationContent = !!document.querySelector('[class*="recommend"], [id*="recommend"], [class*="suggestion"]');
          
          // 피드 페이지 특징적 요소 확인
          var hasFeedContent = !!document.querySelector('[class*="feed"], [class*="list"], .u_likeit_list_wrap');
          
          var hasRecommendationRedirect = isRecommendationPage || isRecommendationByTitle;
          
          var myEl = document.querySelector('a[href*="/myblog"], a[href*="MyBlog.naver"], [class*="gnb_my"]');
          var loginEl = document.querySelector('a[href*="nid.naver.com"], a[href*="auth.naver.com"], .gnb_login');
          
          // 더 관대한 로직: 추천 페이지가 아니고 로그인 요소가 없으면 OK
          var logged = !hasRecommendationRedirect && !loginEl;
          
          window.ReactNativeWebView?.postMessage(JSON.stringify({
            type:'SP', 
            logged: !!logged, 
            href: currentUrl,
            title: title,
            hasRecommendationRedirect: hasRecommendationRedirect,
            hasFeedContent: hasFeedContent,
            hasRecommendationContent: hasRecommendationContent,
            myEl: !!myEl,
            loginEl: !!loginEl,
            isRecommendationPage: isRecommendationPage,
            isRecommendationByTitle: isRecommendationByTitle
          }));
        } catch(e) {
          window.ReactNativeWebView?.postMessage(JSON.stringify({type:'SP', err:String(e)}));
        }
      }, 1000); // 1초 후에 체크 (페이지 로딩 완료 대기)
    })(); true;
  `;

  const onMessage = (e: any) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data || '{}');
      if (msg?.type === 'SP' && typeof msg.logged === 'boolean') {
        console.log('=======================SessionProbe onMessage', msg);
        // recommendation.naver 리다이렉트가 감지되면 무조건 false
        if (msg.hasRecommendationRedirect) {
          return finish(false);
        }
        // JS 힌트도 참고하되, 최종 판정은 onNav가 우선
        // onNav가 못 잡았으면 여기서 마무리
        finish(!!msg.logged);
      }
    } catch {}
  };

  return (
    <View style={{ position:'absolute', width:1, height:1, opacity:0 }}>
      <WebView
        source={{ uri: FEED_URL }}
        onNavigationStateChange={onNav}
        injectedJavaScriptBeforeContentLoaded={DETECT_LOGIN_JS}
        injectedJavaScriptForMainFrameOnly={false}
        userAgent={MOBILE_UA}
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        onMessage={onMessage}
      />
    </View>
  );
}
