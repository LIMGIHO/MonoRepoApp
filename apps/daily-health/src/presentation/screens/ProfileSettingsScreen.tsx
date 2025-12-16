import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, ActivityIndicator } from 'react-native';

import { useProfileContext } from '../../application/contexts/ProfileContext';
import { useAuthContext } from '../../application/contexts/AuthContext';
import { supabase } from '../../infrastructure/supabase/supabase';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { AppStorage } from '../../infrastructure/storage/appStorage';

// Placeholder payment processor: replace with real billing SDK later.
const processMockSubscriptionPayment = async (): Promise<{ success: boolean }> => {
  // simulate network/payment latency
  await new Promise((resolve) => setTimeout(resolve, 600));
  return { success: true };
};

const formatNumber = (value: number | null): string => (value ?? '').toString();

const normalizeUserIdToUuid = (userId: string): string => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(userId)) return userId;
  // Fallback: deterministic pseudo-UUID derived from userId (no external deps)
  const bytes = new Array<number>(16).fill(0);
  for (let i = 0; i < userId.length; i += 1) {
    const code = userId.charCodeAt(i);
    bytes[i % 16] = (bytes[i % 16] + code + i) & 0xff;
    bytes[(i * 7) % 16] ^= (code << 3) & 0xff;
  }
  // Set variant and version bits
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5 style
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  const hex = bytes.map(toHex).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
};

export const ProfileSettingsScreen: React.FC = () => {
  const { profile, updateProfile, resetProfile } = useProfileContext();
  const { user, signIn } = useAuthContext();
  const [height, setHeight] = useState(formatNumber(profile.heightCm));
  const [weight, setWeight] = useState(formatNumber(profile.weightKg));
  const [bodyFat, setBodyFat] = useState(formatNumber(profile.bodyFatPercent));

  // Premium & Nickname state
  const [nickname, setNickname] = useState('');
  const [isPremium, setIsPremium] = useState(false);
  const [premiumUntil, setPremiumUntil] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [remoteProfileData, setRemoteProfileData] = useState<Record<string, unknown> | null>(null);

  // Load user profile from Supabase
  useEffect(() => {
    if (user) {
      loadUserProfile();
    } else {
      setLoading(false);
    }
    // 로컬에 저장된 닉네임을 초기에 불러와서 UI에 반영
    AppStorage.getPreference('nickname').then((saved) => {
      if (saved) {
        setNickname(saved);
      }
    }).catch(() => { });
  }, [user]);


  const loadUserProfile = async () => {
    // 기본값 초기화 후 로컬 스토리지 기반으로 설정 (로그인 시 저장된 값 사용)
    setRemoteProfileData({});
    setIsPremium(false);
    setPremiumUntil(null);

    if (!user) {
      setLoading(false);
      return;
    }

    try {
      const [storedNickname, storedIsPremium, storedPremiumUntil] = await Promise.all([
        AppStorage.getPreference('nickname'),
        AppStorage.getPreference('is_premium'),
        AppStorage.getPreference('premium_until'),
      ]);

      if (storedNickname) {
        setNickname(storedNickname);
      }

      const premiumFlag = storedIsPremium === 'true';
      setIsPremium(premiumFlag);

      if (storedPremiumUntil) {
        const parsed = new Date(storedPremiumUntil);
        if (!Number.isNaN(parsed.getTime())) {
          setPremiumUntil(parsed);
        }
      }
    } catch (e) {
      console.error('Error loading profile:', e);
    } finally {
      setLoading(false);
    }
  };

  const parseValue = useCallback((value: string) => {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) {
      return null;
    }
    return parsed;
  }, []);

  const handleSave = useCallback(() => {
    const nextProfile = {
      heightCm: parseValue(height),
      weightKg: parseValue(weight),
      bodyFatPercent: parseValue(bodyFat),
    };
    updateProfile(nextProfile);
    // 프리미엄이면 Supabase에 바디 지표도 반영
    if (isPremium) {
      (async () => {
        try {
          const { data: { user: supaUser } } = await supabase.auth.getUser();
          if (supaUser?.id) {
            const payload = {
              data: {
                ...(remoteProfileData ?? {}),
                nickname: nickname.trim(),
                heightCm: nextProfile.heightCm,
                weightKg: nextProfile.weightKg,
                bodyFatPercent: nextProfile.bodyFatPercent,
              },
              updated_at: Date.now(),
            };
            const { error } = await (supabase as any)
              .from('profiles')
              .update(payload)
              .eq('user_id', supaUser.id);
            if (error) {
              console.warn('Supabase body metrics update failed', error);
            } else {
              setRemoteProfileData((prev) => ({
                ...(prev ?? {}),
                nickname: nickname.trim(),
                heightCm: nextProfile.heightCm,
                weightKg: nextProfile.weightKg,
                bodyFatPercent: nextProfile.bodyFatPercent,
              }));
            }
          }
        } catch (e) {
          console.warn('Supabase body metrics update error', e);
        }
      })();
    }
    Alert.alert('프로필 저장', '신체 지표 정보를 업데이트했어요.');
  }, [bodyFat, height, isPremium, nickname, parseValue, remoteProfileData, updateProfile, weight]);

  const handleSaveNickname = useCallback(async () => {
    if (!nickname.trim()) {
      Alert.alert('닉네임 입력', '닉네임을 입력해주세요.');
      return;
    }

    setSaving(true);
    try {
      if (!user) {
        Alert.alert('오류', '로그인이 필요합니다.');
        return;
      }

      const normalizedNickname = nickname.trim();
      // 로컬 저장소 캐시
      await AppStorage.setPreference('nickname', normalizedNickname);
      // AuthContext 표시 이름 갱신
      signIn({ ...user, name: normalizedNickname });

      // 프리미엄일 때만 Supabase 프로필도 업데이트 (닉네임만)
      if (isPremium) {
        try {
          const { data: { user: supaUser } } = await supabase.auth.getUser();
          if (supaUser?.id) {
            const payload = {
              data: { ...(remoteProfileData ?? {}), nickname: normalizedNickname },
              updated_at: Date.now(),
            };
            const { error } = await (supabase as any)
              .from('profiles')
              .update(payload)
              .eq('user_id', supaUser.id);
            if (error) {
              console.warn('Supabase nickname update failed', error);
            } else {
              setRemoteProfileData((prev) => ({ ...(prev ?? {}), nickname: normalizedNickname }));
            }
          }
        } catch (syncErr) {
          console.warn('Supabase nickname update error', syncErr);
        }
      }

      Alert.alert('닉네임 저장', '닉네임이 업데이트되었습니다.');
    } catch (e) {
      console.error('Failed to save nickname:', e);
      Alert.alert('오류', '닉네임 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  }, [isPremium, nickname, signIn, user, remoteProfileData]);

  const handleSubscribePremium = useCallback(async () => {
    Alert.alert(
      '프리미엄 구독',
      '프리미엄 구독 시 운동 기록이 클라우드에 자동 백업됩니다.\n\n월 구독: ₩4,900',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '구독하기',
          onPress: async () => {
            setSaving(true);
            try {
              if (!user) {
                Alert.alert('오류', '로그인이 필요합니다.');
                return;
              }

              const paymentResult = await processMockSubscriptionPayment();
              if (!paymentResult.success) {
                Alert.alert('결제 실패', '결제를 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.');
                return;
              }

              // Calculate premium_until (1 month from now)
              const premiumUntilDate = new Date();
              premiumUntilDate.setMonth(premiumUntilDate.getMonth() + 1);

              try {
                const { data: { session } } = await supabase.auth.getSession();
                if (!session) {
                  // Try to rebuild session using cached Google id_token
                  try {
                    const cachedIdToken = await AppStorage.getPreference('google_id_token');
                    if (cachedIdToken) {
                      const { data: signInData, error: signInError } = await supabase.auth.signInWithIdToken({
                        provider: 'google',
                        token: cachedIdToken,
                      });
                      if (signInError) {
                        console.warn('[Profile] Supabase re-signin failed', signInError);
                      } else {
                        console.log('[Profile] Supabase re-signin success', { userId: signInData.user?.id });
                      }
                    }
                  } catch (reSignError) {
                    console.warn('[Profile] Supabase re-signin error', reSignError);
                  }
                  const { data: { session: retrySession } } = await supabase.auth.getSession();
                  if (!retrySession) {
                    Alert.alert('구독 실패', 'Supabase 세션이 없습니다. 로그아웃 후 다시 로그인해 주세요.');
                    setSaving(false);
                    return;
                  }
                }
                const { data: { user: supaUser } } = await supabase.auth.getUser();
                if (!supaUser) {
                  Alert.alert('구독 실패', 'Supabase 세션을 찾을 수 없습니다. 다시 로그인한 후 시도해 주세요.');
                  setSaving(false);
                  return;
                }
                const supabaseUserId = supaUser?.id ?? normalizeUserIdToUuid(user.id);
                const fallbackNickname =
                  nickname.trim() ||
                  remoteProfileData?.nickname ||
                  (await AppStorage.getPreference('nickname')) ||
                  user.name ||
                  '익명';
                console.log('[Profile] supabase session user', { sessionUserId: supaUser?.id });
                const payload = {
                  user_id: supabaseUserId,
                  data: { ...(remoteProfileData ?? {}), nickname: fallbackNickname },
                  premium_until: premiumUntilDate.toISOString(),
                  is_premium: true,
                  updated_at: Date.now(),
                } as any;
                console.log('[Profile] premium upsert payload', payload);
                const { error } = await supabase
                  .from('profiles')
                  .upsert(payload, { onConflict: 'user_id' });

                if (error) {
                  console.error('[Profile] premium upsert error', JSON.stringify(error, null, 2));
                  throw error;
                }
                console.log('[Profile] premium upsert success');
                setPremiumUntil(premiumUntilDate);
                setIsPremium(false); // 월 구독
                // Clear cache to force re-check
                SyncService._isPremium = null;
                SyncService._lastCheck = 0;
                Alert.alert('구독 완료', '프리미엄 구독이 활성화되었습니다!');
              } catch (syncError) {
                console.warn('Supabase 구독 동기화 실패:', syncError);
                Alert.alert('구독 실패', '서버에 구독 상태를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
              }

              // Trigger initial sync
              SyncService.syncAll().catch(console.error);
            } catch (e) {
              console.error('Failed to subscribe:', e);
              Alert.alert('오류', '구독 처리에 실패했습니다.');
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  }, [nickname, user]);

  const handleReset = useCallback(() => {
    Alert.alert('프로필 초기화', '기록된 신체 지표를 초기화할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '초기화',
        style: 'destructive',
        onPress: () => {
          resetProfile();
          setHeight('');
          setWeight('');
          setBodyFat('');
        },
      },
    ]);
  }, [resetProfile]);

  const updatedAtText = useMemo(() => new Date(profile.updatedAt).toLocaleDateString(), [profile.updatedAt]);

  const premiumStatusText = useMemo(() => {
    if (isPremium) return '평생 프리미엄';
    if (premiumUntil && premiumUntil > new Date()) {
      return `프리미엄 (${premiumUntil.toLocaleDateString()}까지)`;
    }
    return '무료 플랜';
  }, [isPremium, premiumUntil]);

  const isActivePremium = useMemo(() => {
    return isPremium || (premiumUntil && premiumUntil > new Date());
  }, [isPremium, premiumUntil]);


  const renderInput = (
    label: string,
    value: string,
    setter: (text: string) => void,
    placeholder: string,
    suffix?: string,
    keyboardType: 'default' | 'numeric' = 'numeric'
  ) => (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.textInput}
          value={value}
          onChangeText={setter}
          keyboardType={keyboardType}
          placeholder={placeholder}
          placeholderTextColor="#6B7280"
        />
        {suffix ? <Text style={styles.inputSuffix}>{suffix}</Text> : null}
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#27AE60" />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Premium Status Card */}
      <View style={[styles.card, isActivePremium && styles.premiumCard]}>
        <View style={styles.premiumHeader}>
          <Text style={styles.headerTitle}>
            {isActivePremium ? '✨ 프리미엄 회원' : '무료 플랜'}
          </Text>
          {isActivePremium && <View style={styles.premiumBadge}>
            <Text style={styles.premiumBadgeText}>PREMIUM</Text>
          </View>}
        </View>
        <Text style={styles.headerHelper}>{premiumStatusText}</Text>
        {!isActivePremium && (
          <Pressable
            style={[styles.primaryButton, styles.premiumButton, saving && styles.disabledButton]}
            onPress={handleSubscribePremium}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>프리미엄 구독하기 (₩4,900/월)</Text>
            )}
          </Pressable>
        )}
      </View>

      {/* Nickname Card */}
      <View style={styles.card}>
        <Text style={styles.headerTitle}>닉네임</Text>
        <Text style={styles.headerHelper}>커뮤니티에서 사용될 닉네임을 설정하세요.</Text>
        {renderInput('닉네임', nickname, setNickname, '예: 운동왕김철수', undefined, 'default')}
        <Pressable
          style={[styles.primaryButton, saving && styles.disabledButton]}
          onPress={handleSaveNickname}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryButtonText}>닉네임 저장</Text>
          )}
        </Pressable>
      </View>

      {/* Body Metrics Card */}
      <View style={styles.card}>
        <Text style={styles.headerTitle}>기본 신체 지표</Text>
        <Text style={styles.headerHelper}>정확한 지표는 추천 무게와 통계 계산에 활용돼요.</Text>
        {renderInput('키', height, setHeight, '예: 175', 'cm')}
        {renderInput('체중', weight, setWeight, '예: 73.2', 'kg')}
        {renderInput('체지방률', bodyFat, setBodyFat, '예: 18', '%')}
        <Text style={styles.updatedAt}>최근 업데이트: {updatedAtText}</Text>
        <View style={styles.actions}>
          <Pressable style={[styles.secondaryButton, styles.actionButton]} onPress={handleReset}>
            <Text style={styles.secondaryButtonText}>초기화</Text>
          </Pressable>
          <Pressable style={[styles.primaryButton, styles.actionButton]} onPress={handleSave}>
            <Text style={styles.primaryButtonText}>저장</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 40,
    backgroundColor: '#050607',
    flexGrow: 1,
  },
  card: {
    backgroundColor: '#101826',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F2B40',
    padding: 20,
    gap: 14,
    marginBottom: 16,
  },
  premiumCard: {
    borderColor: '#FFD700',
    backgroundColor: '#1A1F2E',
  },
  premiumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  premiumBadge: {
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  premiumBadgeText: {
    color: '#000000',
    fontSize: 10,
    fontWeight: '700',
  },
  premiumButton: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  disabledButton: {
    opacity: 0.5,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  headerHelper: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0C1424',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1F2B40',
    paddingHorizontal: 12,
  },
  textInput: {
    flex: 1,
    color: '#F9FAFB',
    fontSize: 16,
    paddingVertical: 10,
  },
  inputSuffix: {
    color: '#94A3B8',
    fontSize: 14,
    marginLeft: 8,
  },
  updatedAt: {
    color: '#94A3B8',
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  actionButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryButton: {
    backgroundColor: '#27AE60',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryButtonText: {
    color: '#E2E8F0',
    fontSize: 15,
    fontWeight: '600',
  },
});
