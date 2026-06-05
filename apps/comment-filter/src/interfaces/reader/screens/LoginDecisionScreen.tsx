import * as React from 'react';
import Constants from 'expo-constants';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alert, Linking, View, Text, Pressable, StyleSheet, StatusBar, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { FEED_URL, GUEST_URL, LOGIN_URL } from '../../../domain/reader/naver';
import SessionProbe from '../components/SessionProbe';

export default function LoginDecisionScreen(){
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const defaultWebVersionUrl = 'https://merbl-filter.vercel.app';
  const webVersionUrlFromExtra = typeof extra.webVersionUrl === 'string' ? extra.webVersionUrl.trim() : '';
  const webVersionUrl = webVersionUrlFromExtra.length > 0 ? webVersionUrlFromExtra : defaultWebVersionUrl;
  const [hasSession, setHasSession] = React.useState<'unknown'|'yes'|'no'>('unknown');
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const layout = React.useMemo(() => {
    const verticalInsets = insets.top + insets.bottom;
    const availableHeight = Math.max(0, height - verticalInsets);
    const needsCompact = availableHeight < 640;
    const ultraCompact = availableHeight < 560;

    const topSpacing = Math.max(16, Math.min(availableHeight * (needsCompact ? 0.06 : 0.1), 64));
    const bottomPadding = Math.max(insets.bottom + 20, Math.min(availableHeight * (needsCompact ? 0.08 : 0.12), 72));
    const horizontalPadding = Math.max(20, Math.min(width * 0.08, 32));
    const sectionSpacing = Math.max(12, Math.min(availableHeight * 0.045, needsCompact ? 28 : 36));
    const cardPadding =
      ultraCompact ? 18 :
      needsCompact ? 22 :
      width < 480 ? 24 : 28;
    const cardMaxWidth = Math.max(320, Math.min(440, width - horizontalPadding * 2));
    const featuresGap = needsCompact ? 12 : 16;
    const featureSectionMargin = Math.max(needsCompact ? 20 : 28, availableHeight * 0.03);
    const buttonHeight = needsCompact ? 48 : 52;
    const buttonFontSize = needsCompact ? 15 : 16;
    const buttonGap = needsCompact ? 10 : 12;
    const iconSize = ultraCompact ? 56 : needsCompact ? 64 : 80;
    const titleSize = ultraCompact ? 26 : needsCompact ? 28 : 32;
    const subtitleSize = needsCompact ? 14 : 16;
    const featureIconSize = needsCompact ? 18 : 20;
    const featureTextSize = needsCompact ? 14 : 15;
    const footerSpacing = Math.max(needsCompact ? 16 : 20, Math.min(availableHeight * 0.05, 36));
    const footerFontSize = needsCompact ? 13 : 14;

    return {
      needsCompact,
      horizontalPadding,
      topSpacing,
      footerSpacing,
      cardPadding,
      cardMaxWidth,
      bottomPadding,
      sectionSpacing,
      featuresGap,
      featureSectionMargin,
      buttonHeight,
      buttonFontSize,
      buttonGap,
      iconSize,
      titleSize,
      subtitleSize,
      featureIconSize,
      featureTextSize,
      footerFontSize,
    };
  }, [height, insets.bottom, insets.top, width]);

  const goGuest = () => nav.replace('Reader', { initialUrl: GUEST_URL });

  const goLoginOrFeed = () => {
    // ✅ 세션이 있으면 로그인 페이지 건너뛰고 바로 피드로
    if (hasSession === 'yes') {
      nav.replace('Reader', { initialUrl: FEED_URL });
    } else {
      nav.replace('Reader', { initialUrl: LOGIN_URL });
    }
  };

  const openWebVersion = async () => {
    if (!webVersionUrl) {
      Alert.alert('알림', '웹버전 주소가 설정되어 있지 않습니다.');
      return;
    }

    try {
      const canOpen = await Linking.canOpenURL(webVersionUrl);
      if (!canOpen) {
        throw new Error('URL을 열 수 없습니다.');
      }
      await Linking.openURL(webVersionUrl);
    } catch {
      Alert.alert('알림', '웹버전을 열 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
  };

  React.useEffect(() => {
    console.log('LoginDecisionScreen hasSession', hasSession);
  }, [hasSession]);

  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor="#1e293b" />
      <SafeAreaView style={S.wrap}>
        {/* 숨김 세션 체크 */}
        <SessionProbe onResult={(v)=> setHasSession(v ? 'yes' : 'no')} />

        <View
          style={[
            S.content,
            {
              paddingTop: layout.topSpacing,
              paddingBottom: layout.bottomPadding,
              paddingHorizontal: layout.horizontalPadding,
            },
          ]}
        >
          {/* 헤더 영역 */}
          <View style={[S.header, { marginBottom: layout.sectionSpacing }]}>
            <View
              style={[
                S.iconContainer,
                {
                  width: layout.iconSize,
                  height: layout.iconSize,
                  borderRadius: layout.iconSize / 2,
                  marginBottom: layout.needsCompact ? 12 : 16,
                },
              ]}
            >
              <Text style={[S.icon, { fontSize: layout.iconSize * 0.45 }]}>🔍</Text>
            </View>
            <Text style={[S.title, { fontSize: layout.titleSize }]}>댓글 필터</Text>
            <Text style={[S.subtitle, { fontSize: layout.subtitleSize }]}>
              네이버 블로그 댓글을 깔끔하게
            </Text>
          </View>

          {/* 메인 카드 */}
          <View style={{ width: '100%', alignItems: 'center', marginBottom: layout.sectionSpacing }}>
            <View
              style={[
                S.mainCard,
                {
                  padding: layout.cardPadding,
                  maxWidth: layout.cardMaxWidth,
                },
              ]}
            >
              <View style={S.cardHeader}>
                <Text style={S.cardTitle}>시작하기</Text>
                <View style={[S.statusBadge, hasSession === 'yes' && S.statusActive]}>
                  <View style={[S.statusDot, hasSession === 'yes' && S.statusDotActive]} />
                  <Text style={[S.statusText, hasSession === 'yes' && S.statusTextActive]}>
                    {hasSession === 'unknown' ? '확인 중...' : hasSession === 'yes' ? '로그인됨' : '로그아웃'}
                  </Text>
                </View>
              </View>

              <View style={[S.features, { marginBottom: layout.featureSectionMargin }]}>
                {[
                  { icon: '👥', text: '이웃 블로그 피드 이용' },
                  { icon: '🎯', text: '댓글 필터링 & 차단 기능' },
                  { icon: '🔒', text: '로그인 없이도 열람 가능' },
                ].map((item, idx, arr) => (
                  <View
                    key={item.text}
                    style={[
                      S.feature,
                      idx < arr.length - 1 && { marginBottom: layout.featuresGap },
                    ]}
                  >
                    <Text style={[S.featureIcon, { fontSize: layout.featureIconSize }]}>{item.icon}</Text>
                    <Text style={[S.featureText, { fontSize: layout.featureTextSize }]}>{item.text}</Text>
                  </View>
                ))}
              </View>

              <View style={S.buttonContainer}>
                <Pressable 
                  style={[
                    S.btn,
                    S.btnSecondary,
                    { height: layout.buttonHeight, marginBottom: layout.buttonGap },
                  ]} 
                  onPress={goGuest}
                  android_ripple={{ color: '#e2e8f0' }}
                >
                  <Text style={[S.btnSecondaryText, { fontSize: layout.buttonFontSize }]}>
                    둘러보기
                  </Text>
                </Pressable>

                <Pressable 
                  style={[S.btn, S.btnPrimary, { height: layout.buttonHeight }]} 
                  onPress={goLoginOrFeed}
                  android_ripple={{ color: '#1e40af' }}
                >
                  <Text style={[S.btnPrimaryText, { fontSize: layout.buttonFontSize }]}>
                    {hasSession === 'yes' ? '피드 보기 →' : '로그인하고 시작'}
                  </Text>
                </Pressable>

                {!!webVersionUrl && (
                  <Pressable
                    style={[
                      S.btn,
                      S.btnLink,
                      {
                        height: layout.buttonHeight,
                        marginTop: layout.buttonGap,
                      },
                    ]}
                    onPress={openWebVersion}
                    android_ripple={{ color: '#e2e8f0' }}
                  >
                    <Text style={[S.btnLinkText, { fontSize: layout.buttonFontSize }]}>
                      웹버전 사용하기
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>

          {/* 푸터 */}
          <Text style={[S.footer, { marginTop: layout.footerSpacing, fontSize: layout.footerFontSize }]}>
            네이버 블로그 댓글을 더 편리하게 ✨
          </Text>
        </View>
      </SafeAreaView>
    </>
  );
}

const S = StyleSheet.create({
  wrap: { 
    flex: 1, 
    backgroundColor: '#667eea', // 모던한 블루 배경
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  
  // 헤더 영역
  header: {
    width: '100%',
    alignItems: 'center',
  },
  iconContainer: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    textAlign: 'center',
  },
  title: { 
    fontWeight: '800',
    color: '#ffffff',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
  },

  // 메인 카드
  mainCard: { 
    width: '100%', 
    backgroundColor: '#ffffff',
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
    alignSelf: 'center',
  },
  
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  cardTitle: { 
    fontSize: 20, 
    fontWeight: '700',
    color: '#1f2937',
  },
  
  // 상태 배지
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f3f4f6',
  },
  statusActive: {
    backgroundColor: '#dcfce7',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#9ca3af',
    marginRight: 6,
  },
  statusDotActive: {
    backgroundColor: '#22c55e',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6b7280',
  },
  statusTextActive: {
    color: '#16a34a',
  },

  // 기능 소개
  features: {
    gap: 16,
    marginBottom: 32,
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  featureText: {
    fontSize: 15,
    color: '#4b5563',
    fontWeight: '500',
  },

  // 버튼 컨테이너
  buttonContainer: {
    width: '100%',
  },
  btn: { 
    borderRadius: 16, 
    alignItems: 'center', 
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  btnPrimary: { 
    backgroundColor: '#2563eb',
  },
  btnPrimaryText: { 
    color: '#ffffff', 
    fontWeight: '600' 
  },
  btnSecondary: { 
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
  btnSecondaryText: { 
    color: '#475569', 
    fontWeight: '500' 
  },
  btnLink: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
  },
  btnLinkText: {
    color: '#2563eb',
    fontWeight: '600',
  },

  // 푸터
  footer: {
    width: '100%',
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    fontWeight: '500',
  },
});
