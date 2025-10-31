import * as React from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  Text,
  BackHandler,
  Alert,
  StatusBar,
  useColorScheme,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebView, { WebViewNavigation } from 'react-native-webview';

import {
  DEFAULT_FILTER_SETTINGS,
  FilterSettings,
  normalizeFilterSettings,
} from '../../../domain/reader/filterSettings';
import { DOM_FILTER_IIFE_FILTERS } from '../../../domain/reader/domFilter.core';
import {
  FEED_URL,
  GUEST_URL,
  MOBILE_UA,
  isHomeUrl,
  isLoginDomain,
  isStartUrl,
  toMobileStart,
} from '../../../domain/reader/naver';
import {
  loadFilterSettings,
  persistFilterSettings,
} from '../../../application/reader/filterSettingsService';
import {
  ADMOB_REWARDED_UNIT,
  CURRENT_AD_PROVIDER,
  initAds,
  useAppRewarded,
} from '../../../infrastructure/ads';
import DevRequestModal from '../../dev-request/DevRequestModal';
import { confirmAsync } from '../../common/ConfirmBox';
import type { RootStackParamList } from '../../navigation/types';
import HeaderFilterButton from '../components/HeaderFilterButton';
import FilterModal from '../components/FilterModal';

type RouteParams = { initialUrl: string };

// 제목 프로브(IIFE) – 포스트 및 댓글 페이지에서 제목을 RN으로 전송
const TITLE_PROBE_IIFE = `(function(){
  try{
    var lastHref = '', lastTitle = '';

    var __rf_DEBUG = true;
    function __rf_log(tag, data){
      try{ if(__rf_DEBUG) console.log('[TITLE]', tag, data); }catch(_){}
      try{
        if (window.ReactNativeWebView && __rf_DEBUG) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type:'DEBUG', scope:'TITLE', tag:String(tag), data:data, href: location.href
          }));
        }
      }catch(_){}
    }

    function getTitle(){
      // 1) 메타 태그에서 제목 추출
      var el = document.querySelector('meta[property="og:title"]') || document.querySelector('meta[name="title"]');
      if (el && el.content) return el.content.trim();
      
      // 2) 댓글 페이지의 경우 URL 파라미터에서 제목 추출 시도
      if (/CommentList\\.naver/i.test(location.pathname)) {
        try {
          var url = new URL(location.href);
          var title = url.searchParams.get('title') || url.searchParams.get('blogTitle');
          console.log('====title', title);
          if (title) return decodeURIComponent(title).trim();
        } catch(_) {}
      }
      
      // 3) DOM에서 제목 요소 찾기
      var titleEl = document.querySelector('.se_textarea, .se-title-text, .pcol1, h3.se_textarea, h2.se_textarea, .blog_title, .post_title');
      if (titleEl && titleEl.textContent) return titleEl.textContent.trim();
      
      __rf_log('dom', dt);
      // 4) document.title 사용
      if (document.title && document.title !== '네이버 블로그') return document.title.trim();
      
      return '';
    }
    
    function isPostOrComment(){ 
      try { 
        return /postview\\.naver|CommentList\\.naver/i.test(location.pathname); 
      } catch(_){ return false; } 
    }
    
    function send(force){
      try{
        var href = location.href, title = getTitle(), isRelevant = isPostOrComment();
        if (force || href!==lastHref || title!==lastTitle){
          lastHref = href; lastTitle = title;
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ 
            type:'PAGE_INFO', 
            isPost: isRelevant, 
            title: isRelevant ? title : '', 
            href: href 
          }));
        }
      }catch(_){}
    }
    
    document.addEventListener('DOMContentLoaded', function(){ send(true); }, {once:true});
    var tm; new MutationObserver(function(){ clearTimeout(tm); tm=setTimeout(function(){ send(false); }, 150); }).observe(document,{subtree:true, childList:true, characterData:true});
    send(true);
  }catch(e){}
})();true;`;

export default function ReaderWebViewScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const colorScheme = useColorScheme();
  const isDarkMode = colorScheme === 'dark';

  const { isLoaded, load, show: showRewarded } = useAppRewarded(CURRENT_AD_PROVIDER, {
    unitId: ADMOB_REWARDED_UNIT,
    requestNonPersonalizedAdsOnly: true,
  });

  const initialUrl = toMobileStart((route.params as RouteParams)?.initialUrl || GUEST_URL);
  const webRef = React.useRef<WebView>(null);
  const settingsRef = React.useRef<FilterSettings>(DEFAULT_FILTER_SETTINGS);

  // 세션 흐름별 홈 기준
  const HOME_URL = initialUrl.includes('ranto28') ? GUEST_URL : FEED_URL;

  const [settings, setSettings] = React.useState<FilterSettings>(DEFAULT_FILTER_SETTINGS);
  const [show, setShow] = React.useState(false);
  const [showDev, setShowDev] = React.useState(false);
  const [canGoBack, setCanGoBack] = React.useState(false);
  const [currentUrl, setCurrentUrl] = React.useState(initialUrl);
  const [headerTitle, setHeaderTitle] = React.useState<string>('');

  const palette = React.useMemo(
    () => ({
      background: isDarkMode ? '#0f172a' : '#ffffff',
      headerBackground: isDarkMode ? '#0f172a' : '#ffffff',
      headerBorder: isDarkMode ? 'rgba(148,163,184,0.35)' : '#e5e7eb',
      textPrimary: isDarkMode ? '#f8fafc' : '#111827',
      textSecondary: isDarkMode ? '#cbd5f5' : '#6b7280',
      buttonBorder: isDarkMode ? 'rgba(148,163,184,0.35)' : '#d1d5db',
      buttonBackground: isDarkMode ? 'rgba(148,163,184,0.12)' : '#ffffff',
    }),
    [isDarkMode]
  );

  const updateSettings = React.useCallback((next: FilterSettings) => {
    settingsRef.current = next;
    setSettings(next);
  }, []);

  // 1) 광고 로드
  React.useEffect(() => {
    console.log('[ReaderWebView] initAds');
    let cancelled = false;
    initAds().then(() => {
      if (!cancelled) load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  // 2) DOM 필터 룰 주입
  const applyRulesToWeb = React.useCallback((raw: FilterSettings) => {
    const s = normalizeFilterSettings(raw);
    const payload = JSON.stringify({
      enableLikeFilter: s.enableLikeFilter,
      minLikes: s.minLikes | 0,
      enableUserFilter: s.enableUserFilter,
      blockedUsers: s.blockedUsers || [],
      ownerOnly: !!s.ownerOnly,
      enableSearchFilter: !!s.enableSearchFilter,
      searchKeyword: s.searchKeyword || '',
      enableFavoriteFilter: !!s.enableFavoriteFilter,
      favoriteUsers: s.favoriteUsers || [],
    });
    const safePayload = payload.replace(/</g, '\\u003C');
    const literal = JSON.stringify(safePayload);
    const code = `try{window.__RF_SET_RULES && window.__RF_SET_RULES(${literal});}catch(_){};true;`;
    webRef.current?.injectJavaScript(code);
  }, []);

  // 3) 설정 로드
  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await loadFilterSettings();
        if (!active) return;
        const normalized = normalizeFilterSettings(stored);
        updateSettings(normalized);
        applyRulesToWeb(normalized);
      } catch (error) {
        console.warn('[ReaderWebView] failed to load filter settings', error);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyRulesToWeb, updateSettings]);

  const persist = React.useCallback(
    async (next: FilterSettings) => {
      const normalized = normalizeFilterSettings(next);
      updateSettings(normalized);
      try {
        await persistFilterSettings(normalized);
      } catch (error) {
        console.warn('[ReaderWebView] failed to persist filter settings', error);
      }
      applyRulesToWeb(normalized);
    },
    [applyRulesToWeb, updateSettings]
  );

  const handleSettingsChange = React.useCallback(
    (s: FilterSettings) => {
      void persist(s);
    },
    [persist]
  );

  const addBlockedUser = React.useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const current = settingsRef.current;
      const blocked = new Set(current.blockedUsers || []);
      blocked.add(trimmed);
      void persist({
        ...current,
        enableUserFilter: true,
        blockedUsers: Array.from(blocked),
      });
    },
    [persist]
  );

  const addFavoriteUser = React.useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const current = settingsRef.current;
      const favorites = new Set(current.favoriteUsers || []);
      favorites.add(trimmed);
      void persist({
        ...current,
        enableFavoriteFilter: settings.enableFavoriteFilter,
        favoriteUsers: Array.from(favorites),
      });
    },
    [persist]
  );

  const handleAuthorLongPress = React.useCallback(
    (author: string) => {
      const name = author.trim();
      if (!name) return;
      Alert.alert(
        '작성자 관리',
        `'${name}' 작성자를 어떻게 처리할까요?`,
        [
          { text: '선호 추가', onPress: () => addFavoriteUser(name) },
          { text: '차단', style: 'destructive', onPress: () => addBlockedUser(name) },
          { text: '취소', style: 'cancel' },
        ],
        { cancelable: true }
      );
    },
    [addBlockedUser, addFavoriteUser]
  );

  // 4) 브리지 메시지 처리
  const onMessage = React.useCallback(
    (e: any) => {
      try {
        const msg = JSON.parse(e.nativeEvent.data || '{}');

        if (msg?.type === 'READY') {
          console.log('Filter ready:', msg);
          setTimeout(() => {
            applyRulesToWeb(settingsRef.current);
          }, 500);
        }

        if (msg?.type === 'DEBUG') {
          console.log('[Filter Debug]', msg);
        }

        if (msg?.type === 'ERROR' || msg?.type === 'FATAL_ERROR') {
          console.error('[Filter Error]', msg);
        }

        if (msg?.type === 'STATS') {
          console.log('[Filter Stats]', msg);
        }

        if (msg?.type === 'LONGPRESS_AUTHOR' && msg.author) {
          handleAuthorLongPress(String(msg.author));
        }

        if (msg?.type === 'PAGE_INFO') {
          if (msg.isPost && msg.title) {
            const title = (msg.title || '').toString().trim();
            if (!title.startsWith('댓글 : ')) {
              setHeaderTitle(title);
            }
          } else if (!msg.isPost) {
            setHeaderTitle('');
          }
        }
      } catch (err) {
        console.error('Error handling WebView message:', err);
      }
    },
    [applyRulesToWeb, handleAuthorLongPress]
  );

  // 5) URL/히스토리 추적 (로그인 리디렉션 등도 캐치)
  const onNavChange = (s: WebViewNavigation) => {
    try {
      setCanGoBack(!!s.canGoBack);
      if (s.url) {
        setCurrentUrl(s.url);
        if (!/postview\.naver|CommentList\.naver/i.test(new URL(s.url).pathname)) {
          setHeaderTitle('');
        }
      }
    } catch {
      // ignore parse errors
    }
  };

  // 6) 메인으로 복귀
  const goToInitialScreen = React.useCallback(() => {
    navigation.reset({ index: 0, routes: [{ name: 'LoginDecision', params: { reason: 'manual' } }] });
  }, [navigation]);

  const handleBack = React.useCallback(() => {
    if (isStartUrl(currentUrl) || isLoginDomain(currentUrl) || isHomeUrl(currentUrl)) {
      goToInitialScreen();
      return;
    }
    if (currentUrl.includes('recommendation.naver') || currentUrl.includes('Recommendation.naver')) {
      goToInitialScreen();
      return;
    }
    if (canGoBack) {
      webRef.current?.goBack();
      return;
    }
    const js = `location.href='${HOME_URL.replace(/'/g, "\\'")}'; true;`;
    webRef.current?.injectJavaScript(js);
  }, [canGoBack, currentUrl, HOME_URL, goToInitialScreen]);

  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [handleBack]);

  const activeCount = [
    settings.enableLikeFilter,
    settings.enableUserFilter && settings.blockedUsers.length > 0,
    settings.ownerOnly,
    settings.enableSearchFilter && !!settings.searchKeyword,
    settings.enableFavoriteFilter && (settings.favoriteUsers?.length ?? 0) > 0,
  ].filter(Boolean).length;

  const onRequest = async () => {
    const pick = await confirmAsync(
      '개발 요청 & 문의하기',
      '광고를 시청하면 개발자에게 큰 도움이 됩니다.\n\n시청하지 않아도 요청은 보낼 수 있어요.',
      '광고보기',
      '건너뛰기'
    );

    if (pick) {
      if (!isLoaded) {
        Alert.alert('잠시만요', '광고를 불러오는 중입니다. 잠시 후 다시 시도해 주세요 🙏');
        load();
        return;
      }
      try {
        await showRewarded();
        setShowDev(true);
      } catch {
        Alert.alert('알림', '광고를 표시할 수 없었습니다. 바로 요청 폼을 열게요.');
        setShowDev(true);
      }
    } else {
      setShowDev(true);
    }
  };

  return (
    <SafeAreaView style={[S.safe, { backgroundColor: palette.background }]}>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={palette.headerBackground}
      />

      <View
        style={[
          S.header,
          {
            backgroundColor: palette.headerBackground,
            borderBottomColor: palette.headerBorder,
          },
        ]}
      >
        <Pressable onPress={handleBack} style={S.side} hitSlop={8}>
          <Text style={[S.backIcon, { color: palette.textPrimary }]}>‹</Text>
          <Text style={[S.backLabel, { color: palette.textPrimary }]}>뒤로</Text>
        </Pressable>

        <Text
          style={[S.headerTitle, { color: palette.textPrimary }]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {headerTitle || ''}
        </Text>

        <View style={S.sideRight}>
          <HeaderFilterButton
            activeCount={activeCount}
            onPress={() => setShow(true)}
            tone={isDarkMode ? 'dark' : 'light'}
          />
          <Pressable
            onPress={onRequest}
            style={[
              S.reqBtn,
              {
                borderColor: palette.buttonBorder,
                backgroundColor: palette.buttonBackground,
              },
            ]}
          >
            <Text style={[S.reqText, { color: palette.textPrimary }]}>요청</Text>
          </Pressable>
        </View>
      </View>

      <WebView
        ref={webRef}
        source={{ uri: initialUrl }}
        userAgent={MOBILE_UA}
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        javaScriptCanOpenWindowsAutomatically
        setSupportMultipleWindows
        onOpenWindow={(e) => {
          const url = e?.nativeEvent?.targetUrl;
          if (url) {
            webRef.current?.injectJavaScript(`location.href='${String(url).replace(/'/g, "\\'")}'; true;`);
          }
        }}
        javaScriptEnabled
        domStorageEnabled
        androidLayerType="hardware"
        allowsBackForwardNavigationGestures
        onMessage={onMessage}
        onNavigationStateChange={onNavChange}
        onShouldStartLoadWithRequest={() => true}
        injectedJavaScriptBeforeContentLoaded={`${DOM_FILTER_IIFE_FILTERS}\n${TITLE_PROBE_IIFE}\ntrue;`}
        injectedJavaScriptForMainFrameOnly={false}
        style={[S.web, { backgroundColor: palette.background }]}
      />

      <FilterModal
        visible={show}
        onClose={() => setShow(false)}
        currentSettings={settings}
        onSettingsChange={handleSettingsChange}
      />

      <DevRequestModal
        visible={showDev}
        onClose={() => setShowDev(false)}
        appName="댓글 필터"
        defaultEmail={undefined}
      />
    </SafeAreaView>
  );
}

const S = StyleSheet.create({
  safe: { flex: 1 },
  web: { flex: 1 },
  header: {
    height: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  side: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingRight: 8, minWidth: 72 },
  sideRight: { minWidth: 72, flexDirection: 'row', alignItems: 'center' },
  backIcon: { fontSize: 20, marginRight: 2 },
  backLabel: { fontSize: 15, fontWeight: '600' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '600', paddingHorizontal: 8 },
  reqBtn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqText: {
    fontWeight: '600',
  },
});
