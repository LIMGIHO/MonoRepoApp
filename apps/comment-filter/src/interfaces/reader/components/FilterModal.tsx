import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  DEFAULT_FILTER_SETTINGS,
  FilterSettings,
  normalizeFilterSettings,
} from '../../../domain/reader/filterSettings';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSettingsChange: (settings: FilterSettings) => void;
  currentSettings: FilterSettings;
};

const toUniqueList = (list?: string[]) =>
  Array.from(new Set((list ?? []).map((item) => item.trim()).filter(Boolean)));

export default function FilterModal({
  visible,
  onClose,
  onSettingsChange,
  currentSettings,
}: Props) {
  const [settings, setSettings] = useState<FilterSettings>(() =>
    normalizeFilterSettings(currentSettings)
  );
  const [minLikesInput, setMinLikesInput] = useState(
    String(currentSettings.minLikes ?? DEFAULT_FILTER_SETTINGS.minLikes)
  );
  const [searchInput, setSearchInput] = useState(
    currentSettings.searchKeyword ?? DEFAULT_FILTER_SETTINGS.searchKeyword
  );
  const [favoriteInput, setFavoriteInput] = useState('');
  const [showScrollHint, setShowScrollHint] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const layoutHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const scrollOffsetRef = useRef(0);
  const scrollViewRef = useRef<ScrollView | null>(null);

  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const layoutMetrics = useMemo(() => {
    const paddingTop = 20 + insets.top;
    const paddingBottom = 20 + insets.bottom;
    const paddingLeft = 20 + insets.left;
    const paddingRight = 20 + insets.right;

    const availableWidth = Math.max(0, screenWidth - (paddingLeft + paddingRight));
    // 키보드가 올라오면 사용 가능한 높이에서 키보드 높이만큼 뺌
    const availableHeight = Math.max(0, screenHeight - (paddingTop + paddingBottom) - keyboardHeight);

    const modalMaxWidth = availableWidth > 0 ? Math.min(440, availableWidth) : 440;
    const modalMaxHeight = availableHeight > 0 ? Math.min(640, availableHeight) : 640;

    let scrollMaxHeight = modalMaxHeight > 0 ? Math.max(160, modalMaxHeight - 160) : 480;
    if (scrollMaxHeight > modalMaxHeight) {
      scrollMaxHeight = modalMaxHeight;
    }

    return {
      overlayStyle: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop,
        paddingBottom,
        paddingLeft,
        paddingRight,
      } as ViewStyle,
      modalMaxWidth,
      modalMaxHeight,
      scrollMaxHeight,
    };
  }, [insets.bottom, insets.left, insets.right, insets.top, keyboardHeight, screenHeight, screenWidth]);

  useEffect(() => {
    const normalized = normalizeFilterSettings(currentSettings);
    setSettings(normalized);
    setMinLikesInput(String(normalized.minLikes));
    setSearchInput(normalized.searchKeyword);
  }, [currentSettings]);

  const favoriteSummary = useMemo(
    () => toUniqueList(settings.favoriteUsers),
    [settings.favoriteUsers]
  );
  const blockedSummary = useMemo(
    () => toUniqueList(settings.blockedUsers),
    [settings.blockedUsers]
  );

  const updateSettings = useCallback(
    (draft: Partial<FilterSettings>) => {
      const next = normalizeFilterSettings({ ...settings, ...draft });
      setSettings(next);
      setMinLikesInput(String(next.minLikes));
      setSearchInput(next.searchKeyword);
      onSettingsChange(next);
    },
    [onSettingsChange, settings]
  );

  const reset = useCallback(() => {
    updateSettings({
      ...DEFAULT_FILTER_SETTINGS,
      blockedUsers: blockedSummary,
      favoriteUsers: favoriteSummary,
    });
    setFavoriteInput('');
  }, [blockedSummary, favoriteSummary, updateSettings]);

  const updateScrollHint = useCallback(() => {
    const overflowing =
      contentHeightRef.current > layoutHeightRef.current + 12;
    const atBottom =
      scrollOffsetRef.current >=
      Math.max(0, contentHeightRef.current - layoutHeightRef.current - 12);
    setShowScrollHint(overflowing && !atBottom);
  }, []);

  const handleLayout = useCallback(
    (event: any) => {
      layoutHeightRef.current = event.nativeEvent.layout.height ?? 0;
      updateScrollHint();
    },
    [updateScrollHint]
  );

  const handleContentSizeChange = useCallback(
    (_: number, height: number) => {
      contentHeightRef.current = height;
      updateScrollHint();
    },
    [updateScrollHint]
  );

  const handleScroll = useCallback(
    (event: any) => {
      scrollOffsetRef.current = event.nativeEvent.contentOffset?.y ?? 0;
      updateScrollHint();
    },
    [updateScrollHint]
  );

  const onToggleOwnerOnly = (value: boolean) => updateSettings({ ownerOnly: value });
  const onToggleLike = (value: boolean) => updateSettings({ enableLikeFilter: value });
  const onMinLikesChange = (value: string) => {
    setMinLikesInput(value);
    const parsed = Math.max(0, parseInt(value || '0', 10) || 0);
    updateSettings({ minLikes: parsed });
  };
  const onToggleSearch = (value: boolean) =>
    updateSettings({ enableSearchFilter: value });
  const onSearchKeywordChange = (value: string) => {
    setSearchInput(value);
    updateSettings({ searchKeyword: value });
  };
  const onToggleFavorite = (value: boolean) =>
    updateSettings({ enableFavoriteFilter: value });
  const onToggleBlock = (value: boolean) =>
    updateSettings({ enableUserFilter: value });

  const addFavorite = () => {
    const trimmed = favoriteInput.trim();
    if (!trimmed) return;
    const combined = new Set(favoriteSummary);
    combined.add(trimmed);
    setFavoriteInput('');
    updateSettings({
      enableFavoriteFilter: true,
      favoriteUsers: Array.from(combined),
    });
  };

  const removeFavorite = (name: string) => {
    updateSettings({
      favoriteUsers: favoriteSummary.filter((item) => item !== name),
    });
  };

  const removeBlocked = (name: string) => {
    updateSettings({
      blockedUsers: blockedSummary.filter((item) => item !== name),
    });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={layoutMetrics.overlayStyle}>
        <View
          style={{
            backgroundColor: '#fff',
            borderRadius: 12,
            padding: 20,
            width: '100%',
            maxWidth: layoutMetrics.modalMaxWidth,
            maxHeight: layoutMetrics.modalMaxHeight,
            flexShrink: 1,
          }}
          onLayout={handleLayout}
        >
          <Text style={{ fontSize: 18, fontWeight: '700', marginBottom: 12 }}>
            필터 설정
          </Text>

          <View style={{ position: 'relative' }}>
            <ScrollView
              ref={scrollViewRef}
              style={{ maxHeight: layoutMetrics.scrollMaxHeight }}
              contentContainerStyle={{ paddingBottom: 24 }}
              showsVerticalScrollIndicator
              onContentSizeChange={handleContentSizeChange}
              onScroll={handleScroll}
              scrollEventThrottle={32}
              keyboardShouldPersistTaps="handled"
            >
              {/* 주인장 댓글 우선 */}
              <View style={{ marginBottom: 24 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <Switch value={settings.ownerOnly} onValueChange={onToggleOwnerOnly} />
                  <Text style={{ marginLeft: 8, fontSize: 16, fontWeight: '600' }}>
                    주인장 대화 항상 보기
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: '#6b7280' }}>
                  블로그 주인의 댓글과 그 대댓글은 항상 표시돼요. 다른 필터와 함께 써도 주인장 대화는 유지됩니다.
                </Text>
              </View>

              {/* 좋아요 필터 */}
              <View style={{ marginBottom: 24 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <Switch value={settings.enableLikeFilter} onValueChange={onToggleLike} />
                  <Text style={{ marginLeft: 8, fontSize: 16, fontWeight: '600' }}>
                    좋아요 수 필터
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>
                  설정한 수 이상만 보기
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <TextInput
                    value={minLikesInput}
                    onChangeText={onMinLikesChange}
                    keyboardType="numeric"
                    placeholder="20"
                    style={{
                      borderWidth: 1,
                      borderColor: '#ddd',
                      borderRadius: 6,
                      paddingHorizontal: 8,
                      paddingVertical: 6,
                      width: 64,
                      textAlign: 'center',
                      backgroundColor: settings.enableLikeFilter ? '#fff' : '#f3f4f6',
                      color: settings.enableLikeFilter ? '#111827' : '#9ca3af',
                    }}
                    editable={settings.enableLikeFilter}
                  />
                  <Text style={{ marginLeft: 8, color: '#6b7280' }}>개 이상</Text>
                </View>
              </View>

              {/* 검색 필터 */}
              <View style={{ marginBottom: 24 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <Switch value={settings.enableSearchFilter} onValueChange={onToggleSearch} />
                  <Text style={{ marginLeft: 8, fontSize: 16, fontWeight: '600' }}>
                    댓글 키워드 검색
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>
                  댓글 내용과 작성자 이름에서 쉼표나 공백 기준 키워드를 찾아요.
                </Text>
                <TextInput
                  value={searchInput}
                  onChangeText={onSearchKeywordChange}
                  placeholder="예: 이벤트, 감사"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    borderWidth: 1,
                    borderColor: '#ddd',
                    borderRadius: 6,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    backgroundColor: settings.enableSearchFilter ? '#fff' : '#f3f4f6',
                    color: settings.enableSearchFilter ? '#111827' : '#9ca3af',
                  }}
                />
              </View>

              {/* 선호 작성자 */}
              <View style={{ marginBottom: 24 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <Switch value={settings.enableFavoriteFilter} onValueChange={onToggleFavorite} />
                  <Text style={{ marginLeft: 8, fontSize: 16, fontWeight: '600' }}>
                    선호 작성자만 보기
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>
                  작성자 이름을 길게 누르면 차단/선호 메뉴가 열립니다. 아래에서 직접 추가할 수도 있어요.
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                  <TextInput
                    value={favoriteInput}
                    onChangeText={setFavoriteInput}
                    placeholder="선호 작성자 추가"
                    style={{
                      flex: 1,
                      borderWidth: 1,
                      borderColor: '#ddd',
                      borderRadius: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      marginRight: 8,
                    }}
                  />
                  <Pressable
                    onPress={addFavorite}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 8,
                      backgroundColor: '#0ea5e9',
                    }}
                  >
                    <Text style={{ color: '#fff', fontWeight: '600' }}>추가</Text>
                  </Pressable>
                </View>

                {favoriteSummary.length ? (
                  <View style={{ backgroundColor: '#f0f9ff', borderRadius: 6, padding: 8 }}>
                    <Text style={{ fontSize: 12, color: '#0284c7', marginBottom: 4 }}>
                      선호 작성자 ({favoriteSummary.length}명)
                    </Text>
                    {favoriteSummary.map((name) => (
                      <View
                        key={`favorite-${name}`}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingVertical: 4,
                        }}
                      >
                        <Text style={{ fontSize: 14 }}>{name}</Text>
                        <Pressable
                          onPress={() => removeFavorite(name)}
                          style={{ paddingHorizontal: 8, paddingVertical: 2 }}
                        >
                          <Text style={{ color: '#ef4444', fontSize: 12 }}>제거</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, color: '#9ca3af', fontStyle: 'italic' }}>
                    등록된 선호 작성자가 없습니다
                  </Text>
                )}
              </View>

              {/* 사용자 차단 */}
              <View style={{ marginBottom: 24 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <Switch value={settings.enableUserFilter} onValueChange={onToggleBlock} />
                  <Text style={{ marginLeft: 8, fontSize: 16, fontWeight: '600' }}>
                    사용자 차단
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>
                  댓글 작성자 이름을 <Text style={{ fontWeight: '700' }}>길게 눌러</Text> 차단 목록에 추가할 수 있어요.
                </Text>

                {blockedSummary.length ? (
                  <View style={{ backgroundColor: '#f9fafb', borderRadius: 6, padding: 8 }}>
                    <Text style={{ fontSize: 12, color: '#6b7280', marginBottom: 4 }}>
                      차단된 사용자 ({blockedSummary.length}명)
                    </Text>
                    {blockedSummary.map((name) => (
                      <View
                        key={`blocked-${name}`}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingVertical: 4,
                        }}
                      >
                        <Text style={{ fontSize: 14 }}>{name}</Text>
                        <Pressable
                          onPress={() => removeBlocked(name)}
                          style={{ paddingHorizontal: 8, paddingVertical: 2 }}
                        >
                          <Text style={{ color: '#dc2626', fontSize: 12 }}>제거</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, color: '#9ca3af', fontStyle: 'italic' }}>
                    차단된 사용자가 없습니다
                  </Text>
                )}
              </View>
            </ScrollView>

            {showScrollHint && (
              <Pressable
                pointerEvents="auto"
                onPress={() => {
                  // Scroll to bottom when user taps the hint
                  try {
                    const scrollNode = scrollViewRef.current;
                    scrollNode?.scrollToEnd({ animated: true });
                  } catch (e) {
                    console.warn('[FilterModal] scroll hint failed', e);
                  }
                }}
                style={{
                  position: 'absolute',
                  bottom: 8,
                  left: 0,
                  right: 0,
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    backgroundColor: '#e2e8f0',
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: '#94a3b8',
                  }}
                >
                  <Text style={{ color: '#1f2937', fontSize: 12, fontWeight: '600' }}>
                    아래로 스크롤해서 더 보기 ▾
                  </Text>
                </View>
              </Pressable>
            )}
          </View>

          <View style={{ flexDirection: 'row', marginTop: 16 }}>
            <Pressable
              onPress={reset}
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: '#dc2626',
                borderRadius: 8,
                paddingVertical: 10,
                alignItems: 'center',
                marginRight: 10,
              }}
            >
              <Text style={{ color: '#dc2626', fontWeight: '600' }}>초기화</Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              style={{
                flex: 1,
                backgroundColor: '#3b82f6',
                borderRadius: 8,
                paddingVertical: 10,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>닫기</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
