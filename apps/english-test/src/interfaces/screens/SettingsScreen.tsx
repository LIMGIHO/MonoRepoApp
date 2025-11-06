import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '@shared/constants/Colors';
import { Card, Button, LoadingSpinner, ErrorToast, LevelBadge, BannerAdSlot } from '@interfaces/components';
import { useAuthStore, useCheckinStore } from '@application/store';
import { storage, userStorage, cacheStorage } from '@shared/utils/storage';

export const SettingsScreen: React.FC = () => {
  const { user, signOut, isLoading: authLoading } = useAuthStore();
  const { resetStreak } = useCheckinStore();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignOut = async () => {
    Alert.alert(
      '로그아웃',
      '정말 로그아웃하시겠습니까?',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '로그아웃',
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              await signOut();
            } catch (error) {
              setError('로그아웃 중 오류가 발생했습니다.');
            } finally {
              setIsLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleClearCache = async () => {
    Alert.alert(
      '캐시 삭제',
      '저장된 캐시 데이터를 모두 삭제하시겠습니까?\n앱 성능이 일시적으로 느려질 수 있습니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              await cacheStorage.clear();
              Alert.alert('완료', '캐시가 삭제되었습니다.');
            } catch (error) {
              setError('캐시 삭제 중 오류가 발생했습니다.');
            } finally {
              setIsLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleResetProgress = async () => {
    Alert.alert(
      '학습 기록 초기화',
      '출석 기록과 학습 진도를 모두 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '초기화',
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              resetStreak();
              await userStorage.clear();
              Alert.alert('완료', '학습 기록이 초기화되었습니다.');
            } catch (error) {
              setError('초기화 중 오류가 발생했습니다.');
            } finally {
              setIsLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleOpenLink = async (url: string) => {
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        Alert.alert('오류', '링크를 열 수 없습니다.');
      }
    } catch (error) {
      Alert.alert('오류', '링크를 여는 중 오류가 발생했습니다.');
    }
  };

  const getProviderDisplayName = (provider: string) => {
    switch (provider) {
      case 'google':
        return 'Google';
      case 'apple':
        return 'Apple';
      case 'anonymous':
        return '익명 사용자';
      default:
        return provider;
    }
  };

  const renderSettingItem = (
    title: string,
    description?: string,
    onPress?: () => void,
    destructive?: boolean
  ) => (
    <TouchableOpacity
      style={styles.settingItem}
      onPress={onPress}
      disabled={!onPress}
    >
      <View style={styles.settingContent}>
        <Text style={[
          styles.settingTitle,
          destructive && styles.destructiveText,
        ]}>
          {title}
        </Text>
        {description && (
          <Text style={styles.settingDescription}>{description}</Text>
        )}
      </View>
      {onPress && (
        <Text style={styles.settingArrow}>›</Text>
      )}
    </TouchableOpacity>
  );

  if (authLoading || isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.levelContainer}>
          <LevelBadge variant="header" />
        </View>
        <LoadingSpinner text="처리 중..." overlay />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.levelContainer}>
        <LevelBadge variant="header" />
      </View>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <Text style={styles.title}>설정</Text>
        </View>

        {/* 계정 정보 */}
        <Card style={styles.section} padding={0}>
          <Text style={styles.sectionTitle}>계정</Text>
          
          <View style={styles.userInfo}>
            <Text style={styles.userName}>
              {user?.name || '사용자'}
            </Text>
            <Text style={styles.userProvider}>
              {getProviderDisplayName(user?.provider || 'anonymous')}로 로그인됨
            </Text>
            {user?.email && (
              <Text style={styles.userEmail}>{user.email}</Text>
            )}
          </View>

          {renderSettingItem(
            '로그아웃',
            '계정에서 로그아웃합니다',
            handleSignOut,
            true
          )}
        </Card>

        {/* 데이터 관리 */}
        <Card style={styles.section} padding={0}>
          <Text style={styles.sectionTitle}>데이터 관리</Text>
          
          {renderSettingItem(
            '캐시 삭제',
            '저장된 단어 데이터 캐시를 삭제합니다',
            handleClearCache
          )}
          
          {renderSettingItem(
            '학습 기록 초기화',
            '출석 기록과 학습 진도를 모두 삭제합니다',
            handleResetProgress,
            true
          )}
        </Card>

        {/* 정보 */}
        <Card style={styles.section} padding={0}>
          <Text style={styles.sectionTitle}>정보</Text>
          
          {renderSettingItem(
            '오픈소스 라이선스',
            '사용된 오픈소스 라이브러리 정보',
            () => handleOpenLink('https://github.com/example/licenses')
          )}
          
          {renderSettingItem(
            '개인정보 처리방침',
            '개인정보 수집 및 이용에 대한 정책',
            () => handleOpenLink('https://example.com/privacy')
          )}
          
          {renderSettingItem(
            '서비스 이용약관',
            '서비스 이용에 관한 약관',
            () => handleOpenLink('https://example.com/terms')
          )}
        </Card>

        {/* 데이터 출처 */}
        <Card style={styles.section} padding={16}>
          <Text style={styles.sectionTitle}>데이터 출처</Text>
          <Text style={styles.dataSourceText}>
            이 앱에서 사용되는 영어 단어 데이터는 Open English Wordnet (OWN)을 기반으로 하며, 
            Creative Commons Attribution 4.0 International License 하에 제공됩니다.
          </Text>
          <Button
            title="OWN 프로젝트 보기"
            onPress={() => handleOpenLink('https://en-word.net/')}
            variant="outline"
            size="small"
            style={styles.dataSourceButton}
          />
        </Card>

        {/* 앱 버전 */}
        <View style={styles.versionContainer}>
          <Text style={styles.versionText}>
            English Words v1.0.0
          </Text>
        </View>
      </ScrollView>

      <View style={styles.bannerContainer}>
        <BannerAdSlot provider="google" />
      </View>

      <ErrorToast
        visible={!!error}
        message={error || ''}
        type="error"
        onHide={() => setError(null)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    padding: 24,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.light.text,
  },
  
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.light.text,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  
  userInfo: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.tabIconDefault + '20',
  },
  userName: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: 4,
  },
  userProvider: {
    fontSize: 14,
    color: Colors.light.tint,
    marginBottom: 2,
  },
  userEmail: {
    fontSize: 14,
    color: Colors.light.tabIconDefault,
  },
  
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.tabIconDefault + '20',
  },
  settingContent: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    color: Colors.light.text,
    marginBottom: 2,
  },
  destructiveText: {
    color: '#EF4444',
  },
  settingDescription: {
    fontSize: 14,
    color: Colors.light.tabIconDefault,
    lineHeight: 20,
  },
  settingArrow: {
    fontSize: 20,
    color: Colors.light.tabIconDefault,
    fontWeight: '300',
  },
  levelContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  bannerContainer: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  
  dataSourceText: {
    fontSize: 14,
    color: Colors.light.tabIconDefault,
    lineHeight: 22,
    marginBottom: 16,
  },
  dataSourceButton: {
    alignSelf: 'flex-start',
  },
  
  versionContainer: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  versionText: {
    fontSize: 14,
    color: Colors.light.tabIconDefault,
  },
});
