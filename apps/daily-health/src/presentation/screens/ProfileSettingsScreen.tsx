import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, ActivityIndicator } from 'react-native';

import { useProfileContext } from '../../application/contexts/ProfileContext';
import { useAuthContext } from '../../application/contexts/AuthContext';
import { usePremiumContext } from '../../application/contexts/PremiumContext';
import { supabase } from '../../infrastructure/supabase/supabase';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { useWorkoutLogContext } from '../../application/contexts/WorkoutLogContext';
import { useProgramContext } from '../../application/contexts/ProgramContext';
import { importGihoWorkoutLogsFromJson } from '../../dev/gihoHistoryImporter';
import giho3SplitHistory from '../../../backups/giho-3split-history.json';
import { RevenueCatService } from '@packages/lib/payment';
import { SupabaseProfileService } from '../../application/services/supabaseProfileService';
import { derivePremiumStateFromCustomerInfo } from '../../application/services/premiumStatus';
import type { TrainingEquipment, TrainingExperience, TrainingGoal } from '../../domain/entities/trainingProfile';

const ADMIN_HISTORY_UPLOAD_EMAIL = 'lasid84@gmail.com';
const PREMIUM_PRICE_TEXT = '2,900';

const EQUIPMENT_OPTIONS: Array<{ value: TrainingEquipment; label: string }> = [
  { value: 'barbell', label: '랙·바벨' },
  { value: 'dumbbell', label: '덤벨' },
  { value: 'machine', label: '머신' },
  { value: 'cable', label: '케이블' },
  { value: 'kettlebell', label: '케틀벨' },
  { value: 'bodyweight', label: '맨몸' },
];

const GOAL_OPTIONS: Array<{ value: TrainingGoal; label: string }> = [
  { value: 'hypertrophy', label: '근비대' },
  { value: 'strength', label: '근력' },
  { value: 'endurance', label: '근지구력' },
  { value: 'fatLoss', label: '체지방 감량' },
];

const EXPERIENCE_OPTIONS: Array<{ value: TrainingExperience; label: string }> = [
  { value: 'beginner', label: '초급' },
  { value: 'intermediate', label: '중급' },
  { value: 'advanced', label: '고급' },
];

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const addDateKeyDays = (dateKey: string, amount: number): string => {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};

// 임시: 누락 구간(3분할 기록)만 업로드
const GIHO_MISSING_RANGE_START = '2023-07-20';
const GIHO_MISSING_RANGE_END = '2024-07-28';

const filterHistoryByDateRange = (history: unknown, startInclusive: string, endInclusive: string) => {
  if (!Array.isArray(history)) return [];
  return history.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const date = (item as any).date;
    if (typeof date !== 'string' || !DATE_KEY_REGEX.test(date)) return false;
    return date >= startInclusive && date <= endInclusive;
  });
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
  const { user, signIn, signOut } = useAuthContext();
  const { isActivePremium, isPremiumFlag, premiumUntil, loadingPremium, refreshPremium } = usePremiumContext();
  const { reloadSessions, startSession, updateSession } = useWorkoutLogContext();
  const { programs } = useProgramContext();
  const [height, setHeight] = useState(formatNumber(profile.heightCm));
  const [weight, setWeight] = useState(formatNumber(profile.weightKg));
  const [bodyFat, setBodyFat] = useState(formatNumber(profile.bodyFatPercent));

  // Premium & Nickname state
  const [nickname, setNickname] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [remoteProfileData, setRemoteProfileData] = useState<Record<string, unknown> | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatus, setDownloadStatus] = useState('');
  const [gihoUploadDone, setGihoUploadDone] = useState(false);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [blockedUserNicknames, setBlockedUserNicknames] = useState<Record<string, string>>({});

  const updateTrainingProfile = useCallback((patch: Partial<typeof profile.trainingProfile>) => {
    updateProfile({
      trainingProfile: {
        ...profile.trainingProfile,
        ...patch,
      },
    });
  }, [profile.trainingProfile, updateProfile]);

  const toggleEquipment = useCallback((equipment: TrainingEquipment) => {
    const selected = profile.trainingProfile.equipment;
    updateTrainingProfile({
      equipment: selected.includes(equipment)
        ? selected.filter((value) => value !== equipment)
        : [...selected, equipment],
    });
  }, [profile.trainingProfile.equipment, updateTrainingProfile]);

  const parseRemoteUpdatedAt = useCallback((value: unknown): number | null => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }, []);

  useEffect(() => {
    const initBlockedData = async () => {
      const ids = await AppStorage.getBlockedUserIds();
      const nicknames = await AppStorage.getBlockedUserNicknames();
      setBlockedUserIds(ids);
      setBlockedUserNicknames(nicknames);
    };
    initBlockedData();
  }, []);

  useEffect(() => {
    const fetchNicknames = async () => {
      // 로컬 맵에 이름이 없는 ID만 추출
      const missingIds = blockedUserIds.filter(id => !blockedUserNicknames[id]);

      // UUID 형시기 아닌 ID가 섞여있으면 Supabase 쿼리가 실패하므로 필터링 (22P02 에러 방지)
      const validUUIDs = missingIds.filter(id =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
      );

      if (validUUIDs.length === 0) {
        return;
      }

      try {
        const { data, error } = await (supabase as any)
          .from('profiles')
          .select('user_id, data')
          .in('user_id', validUUIDs);

        if (error) throw error;

        if (data) {
          setBlockedUserNicknames(prev => {
            const next = { ...prev };
            (data as any[]).forEach((item) => {
              next[item.user_id] = item.data?.nickname || '알 수 없는 사용자';
            });
            return next;
          });
        }
      } catch (e) {
        console.warn('[Profile] Failed to fetch blocked nicknames:', e);
      }
    };

    if (blockedUserIds.length > 0) {
      fetchNicknames();
    }
  }, [blockedUserIds]);

  const handleUnblockUser = useCallback(async (targetId: string) => {
    await AppStorage.removeBlockedUserId(targetId);
    setBlockedUserIds(prev => prev.filter(id => id !== targetId));
    setBlockedUserNicknames(prev => {
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    Alert.alert('차단 해제', '해당 사용자의 차단이 해제되었습니다. 커뮤니티에서 콘텐츠를 다시 볼 수 있습니다.');
  }, []);
  const [gihoUploading, setGihoUploading] = useState(false);
  const [gihoUploadStatus, setGihoUploadStatus] = useState('');

  // Load user profile from Supabase
  useEffect(() => {
    if (user) {
      loadUserProfile();
    } else {
      setLoading(false);
    }
    AppStorage.getPreference('giho_3split_history_uploaded')
      .then((value) => setGihoUploadDone(value === 'true'))
      .catch(() => null);
    // 로컬에 저장된 닉네임을 초기에 불러와서 UI에 반영
    AppStorage.getPreference('nickname').then((saved) => {
      if (saved) {
        setNickname(saved);
      }
    }).catch(() => { });
  }, [user, isActivePremium, loadingPremium]);


  const loadUserProfile = async () => {
    // 기본값 초기화 후 로컬 스토리지 기반으로 설정 (로그인 시 저장된 값 사용)
    setRemoteProfileData({});

    if (!user) {
      setLoading(false);
      return;
    }

    try {
      const [storedNickname] = await Promise.all([
        AppStorage.getPreference('nickname'),
      ]);

      if (storedNickname) {
        setNickname(storedNickname);
      }

      const localProfileData = {
        nickname: storedNickname ?? nickname.trim(),
        heightCm: profile.heightCm ?? null,
        weightKg: profile.weightKg ?? null,
        bodyFatPercent: profile.bodyFatPercent ?? null,
        restingHeartRate: profile.restingHeartRate ?? null,
      };

      if (!isActivePremium || loadingPremium) {
        setRemoteProfileData(localProfileData);
        setHeight(formatNumber(profile.heightCm));
        setWeight(formatNumber(profile.weightKg));
        setBodyFat(formatNumber(profile.bodyFatPercent));
        return;
      }

      const snapshot = await SupabaseProfileService.fetchProfile();
      const remoteProfile = snapshot.profile;
      if (!remoteProfile) {
        setRemoteProfileData(localProfileData);
        return;
      }

      const remoteUpdatedAt = parseRemoteUpdatedAt(remoteProfile.updated_at);
      const localUpdatedAt = profile.updatedAt ?? 0;
      const remoteData = (remoteProfile.data ?? {}) as Record<string, unknown>;
      const remoteNickname = typeof remoteData.nickname === 'string' ? remoteData.nickname : null;

      if (!remoteUpdatedAt || localUpdatedAt >= remoteUpdatedAt) {
        const merged = { ...remoteData, ...localProfileData };
        try {
          await SupabaseProfileService.upsertProfile(user.id, {
            data: merged,
            updated_at: localUpdatedAt,
          });
        } catch (syncErr) {
          console.warn('[Profile] Local profile sync failed', syncErr);
        }
        setRemoteProfileData(merged);
      } else {
        const nextHeight = (remoteData.heightCm as number | null) ?? profile.heightCm ?? null;
        const nextWeight = (remoteData.weightKg as number | null) ?? profile.weightKg ?? null;
        const nextBodyFat = (remoteData.bodyFatPercent as number | null) ?? profile.bodyFatPercent ?? null;
        const nextResting = (remoteData.restingHeartRate as number | null) ?? profile.restingHeartRate ?? null;

        updateProfile({
          heightCm: nextHeight,
          weightKg: nextWeight,
          bodyFatPercent: nextBodyFat,
          restingHeartRate: nextResting,
        });
        if (remoteNickname) {
          setNickname(remoteNickname);
          await AppStorage.setPreference('nickname', remoteNickname);
        }
        setHeight(formatNumber(nextHeight));
        setWeight(formatNumber(nextWeight));
        setBodyFat(formatNumber(nextBodyFat));
        setRemoteProfileData(remoteData);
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
    // Supabase에 프로필 상시 반영 (프리미엄 여부와 상관없이 기본 정보 저장)
    (async () => {
      try {
        const { data: { user: supaUser } } = await supabase.auth.getUser();
        if (supaUser?.id) {
          const nextRemote = {
            ...(remoteProfileData ?? {}),
            nickname: nickname.trim() || '사용자',
            heightCm: nextProfile.heightCm,
            weightKg: nextProfile.weightKg,
            bodyFatPercent: nextProfile.bodyFatPercent,
          };
          try {
            await SupabaseProfileService.upsertProfile(supaUser.id, {
              data: nextRemote,
              updated_at: Date.now(),
            });
            console.log('Supabase profile upsert success');
            setRemoteProfileData((prev) => ({
              ...(prev ?? {}),
              ...nextRemote,
            }));
          } catch (error) {
            console.warn('Supabase profile upsert failed', error);
          }
        }
      } catch (e) {
        console.warn('Supabase profile sync error', e);
      }
    })();
    Alert.alert('프로필 저장', '신체 지표 정보를 업데이트했어요.');
  }, [bodyFat, height, isActivePremium, nickname, parseValue, remoteProfileData, updateProfile, weight]);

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

      // Supabase 프로필 상시 반영
      try {
        const { data: { user: supaUser } } = await supabase.auth.getUser();
        if (supaUser?.id) {
          const payload = {
            user_id: supaUser.id,
            data: { ...(remoteProfileData ?? {}), nickname: normalizedNickname },
            updated_at: Date.now(),
          };
          const { error } = await (supabase as any)
            .from('profiles')
            .upsert(payload);
          if (error) {
            console.warn('Supabase nickname upsert failed', error);
          } else {
            console.log('Supabase nickname upsert success');
            setRemoteProfileData((prev) => ({ ...(prev ?? {}), nickname: normalizedNickname }));
          }
        }
      } catch (syncErr) {
        console.warn('Supabase nickname update error', syncErr);
      }

      Alert.alert('닉네임 저장', '닉네임이 업데이트되었습니다.');
    } catch (e) {
      console.error('Failed to save nickname:', e);
      Alert.alert('오류', '닉네임 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  }, [isActivePremium, nickname, signIn, user, remoteProfileData]);

  const handleSubscribePremium = useCallback(async () => {
    Alert.alert(
      '프리미엄 구독',
      `프리미엄 구독 시 운동 기록이 클라우드에 자동 백업됩니다.\n\n월 구독: ₩${PREMIUM_PRICE_TEXT}`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '구독',
          onPress: async () => {
            setSaving(true);
            try {
              if (!user) {
                Alert.alert('오류', '로그인이 필요합니다.');
                setSaving(false);
                return;
              }

              // 결제 시도 전 사용자 ID 식별 (계정 꼬임 방지)
              try {
                await RevenueCatService.getInstance().logIn(user.id);
              } catch (rcLoginErr) {
                console.warn('[ProfileSettings] RC logIn failed before purchase', rcLoginErr);
              }

              // RevenueCat 상품 가져오기
              const offering = await RevenueCatService.getInstance().getOfferings();

              if (!offering) {
                Alert.alert('오류', '진열대(Offering)가 설정되어 있지 않거나 불러올 수 없습니다. RevenueCat 대시보드에서 "Current" 설정을 확인해주세요.');
                setSaving(false);
                return;
              }

              const pkg = offering.monthly || offering.annual || offering.lifetime;

              if (!pkg) {
                Alert.alert('오류', '사용 가능한 패키지(Monthly/Yearly/Lifetime)가 없습니다. 대시보드 설정을 확인해주세요.');
                setSaving(false);
                return;
              }

              // 결제 요청
              console.log('[ProfileSettings] Requesting purchase for:', pkg.product.identifier);
              const customerInfo = await RevenueCatService.getInstance().purchasePackage(pkg);
              console.log('[ProfileSettings] Purchase result entitlements:', Object.keys(customerInfo.entitlements.active));

              // 1. 권한(premium)이 있거나, 2. 방금 결제한 상품 목록에 우리 프리미엄 상품이 있는지 확인
              const { isPremium, expirationDate } = derivePremiumStateFromCustomerInfo(customerInfo);

              if (isPremium) {

                // 수파베이스 프로필 즉시 업데이트
                try {
                  const { data: { user: supaUser } } = await supabase.auth.getUser();
                  if (supaUser?.id) {
                    const storedNickname = await AppStorage.getPreference('nickname');
                    const resolvedNickname = nickname.trim() || storedNickname || user?.name || '사용자';
                    if (supaUser.email) {
                      try {
                        await SupabaseProfileService.updateEmail(supaUser.id, supaUser.email);
                      } catch (emailUpsertError) {
                        console.warn('[ProfileSettings] Email upsert failed', emailUpsertError);
                      }
                    }
                    await SupabaseProfileService.updatePremiumStatus(
                      supaUser.id,
                      true,
                      expirationDate,
                      { ...(remoteProfileData ?? {}), nickname: resolvedNickname }
                    );
                  }
                } catch (syncErr) {
                  console.warn('[ProfileSettings] Immediate Supabase sync failed', syncErr);
                }

                // 캐시 무효화 및 상태 동기화
                await SyncService.invalidatePremiumCache();
                await refreshPremium();
                Alert.alert('구독 완료', '✨ 프리미엄 혜택이 활성화되었습니다!');
              } else {
                const hasActiveSubscription = customerInfo.activeSubscriptions?.some(id =>
                  id.toLowerCase().includes('premium') || id.toLowerCase().includes('subscription')
                ) || (customerInfo.activeSubscriptions?.length ?? 0) > 0;

                if (hasActiveSubscription) {
                  Alert.alert(
                    '⛔️ 권한 활성화 실패',
                    '결제 내역은 확인되나 프리미엄 권한을 가져오지 못했습니다.\n\n[원인]\n이 기기의 구글 계정으로 구매한 내역이 이미 다른 헬스독 계정(A)에 연결되어 있습니다.\n\n[해결 방법]\n1. 원래 사용하던 계정(A)으로 로그인해주세요.\n2. 혹은 다른 구글 플레이스토어 계정으로 결제를 다시 진행해주세요.'
                  );
                } else {
                  Alert.alert('결제 확인 실패', '결제는 완료되었지만 프리미엄 권한을 확인하지 못했습니다. 잠시 후 구매 기록 복원을 시도해주세요.');
                }
              }

              setSaving(false);
            } catch (e: any) {
              if (e.message !== 'USER_CANCELLED') {
                console.error('Failed to request purchase:', e);
                const message = typeof e?.message === 'string' ? e.message : '';
                if (
                  message.includes('ReceiptAlreadyInUseError') ||
                  message.includes('another active subscriber using the same receipt')
                ) {
                  Alert.alert(
                    '권한 활성화 실패',
                    '이 기기의 구글 플레이 결제 내역이 이미 다른 헬스독 계정에 연결되어 있어요.\n\n다음 중 하나를 선택해주세요.\n1) 결제에 사용한 계정으로 로그인\n2) 다른 구글 플레이 계정으로 결제'
                  );
                } else if (
                  message.includes('ProductAlreadyPurchasedError') ||
                  message.includes('ITEM_ALREADY_OWNED')
                ) {
                  Alert.alert(
                    '이미 구독 중',
                    '이 계정은 이미 구독이 활성화되어 있어요.\n[구매 기록 복원]을 눌러 상태를 동기화해주세요.'
                  );
                } else {
                  Alert.alert('결제 오류', `에러 내용: ${e.message}`);
                }
              }
              setSaving(false);
            }
          },
        },
      ]
    );
  }, [user]);

  const handleRestorePurchase = useCallback(async () => {
    setSaving(true);
    try {
      // 복원 전 사용자 ID 다시 식별 (ID 불일치 방지)
      const { data: { user: supaUser } } = await supabase.auth.getUser();
      if (!supaUser?.id) {
        Alert.alert('로그인이 필요합니다.');
        return;
      }
      await RevenueCatService.getInstance().logIn(supaUser.id);

      const customerInfo = await RevenueCatService.getInstance().restorePurchases();
      console.log('[ProfileSettings] Restore result - Active Entitlements:', Object.keys(customerInfo.entitlements.active));
      console.log('[ProfileSettings] Restore result - All Entitlements:', Object.keys(customerInfo.entitlements.all));

      const { isPremium, expirationDate } = derivePremiumStateFromCustomerInfo(customerInfo);

      console.log('[ProfileSettings] isActuallyPremium calculation:', {
        result: isPremium
      });

      if (isPremium) {

        // Supabase 동기화 (복원 시에도 보장)
        let restoredUserId: string | undefined;
        try {
          const { data: { user: supaUser } } = await supabase.auth.getUser();
          if (supaUser?.id) {
            restoredUserId = supaUser.id;
            const storedNickname = await AppStorage.getPreference('nickname');
            const resolvedNickname = nickname.trim() || storedNickname || user?.name || '사용자';
            if (supaUser.email) {
              try {
                await SupabaseProfileService.updateEmail(supaUser.id, supaUser.email);
              } catch (emailUpsertError) {
                console.warn('[ProfileSettings] Email upsert failed', emailUpsertError);
              }
            }
            await SupabaseProfileService.updatePremiumStatus(
              supaUser.id,
              true,
              expirationDate || null,
              { ...(remoteProfileData ?? {}), nickname: resolvedNickname }
            );
            console.log('[ProfileSettings] Restore Upsert success');
          }
        } catch (syncErr) {
          console.warn('[ProfileSettings] Restore Supabase sync failed', syncErr);
        }

        // 캐시 무효화 및 상태 동기화
        await SyncService.invalidatePremiumCache(restoredUserId);
        await refreshPremium();
        Alert.alert('복원 완료', '구매 기록이 확인되어 프리미엄이 활성화되었습니다.');
      } else {
        Alert.alert(
          '기록 없음',
          '활성화된 프리미엄 구독 정보를 찾을 수 없습니다. 만약 결제하셨다면 잠시 후 다시 복원을 시도해주세요.'
        );
      }
    } catch (e: any) {
      console.error('Failed to restore purchases:', e);
      const message = typeof e?.message === 'string' ? e.message : '';
      if (
        message.includes('ReceiptAlreadyInUseError') ||
        message.includes('another active subscriber using the same receipt')
      ) {
        Alert.alert(
          '복원 실패',
          '이 기기의 구글 플레이 결제 내역이 이미 다른 헬스독 계정에 연결되어 있어요.\n\n결제에 사용한 계정으로 로그인하거나 다른 구글 플레이 계정으로 결제해주세요.'
        );
      } else {
        Alert.alert('복원 오류', `에러 내용: ${e.message}`);
      }
    } finally {
      setSaving(false);
    }
  }, [refreshPremium]);

  const handleDownloadAllWorkoutLogs = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id ?? null;
      if (!userId) {
        Alert.alert('로그인이 필요합니다.');
        return;
      }
      if (!isActivePremium) {
        Alert.alert('프리미엄 전용', '프리미엄 구독자만 전체 내려받기를 사용할 수 있습니다.');
        return;
      }
      setDownloadingAll(true);
      setDownloadProgress(0);
      setDownloadStatus('준비 중');
      const result = await SyncService.downloadAllWorkoutLogs(userId, (value, label) => {
        setDownloadProgress(value);
        if (label) setDownloadStatus(label);
      });
      if (!result.ok) {
        Alert.alert('내려받기 실패', '다시 시도해주세요.');
        return;
      }
      await reloadSessions();
      Alert.alert('내려받기 완료', `클라우드 운동 기록 ${result.total ?? 0}개를 내려받았어요.`);
    } catch (error) {
      console.warn('[Profile] Full download failed', error);
      Alert.alert('내려받기 실패', '다시 시도해주세요.');
    } finally {
      setDownloadingAll(false);
      setTimeout(() => {
        setDownloadProgress(0);
        setDownloadStatus('');
      }, 800);
    }
  }, [isActivePremium, reloadSessions]);

  const handleAdminUploadGihoHistory = useCallback(async () => {
    if (!user?.email || user.email.toLowerCase() !== ADMIN_HISTORY_UPLOAD_EMAIL) {
      return;
    }
    if (gihoUploading) {
      return;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id ?? null;
      if (!userId) {
        Alert.alert('로그인이 필요합니다.');
        return;
      }

      const ok = await new Promise<boolean>((resolve) => {
        Alert.alert(
          '전체 업로드(주의)',
          'giho-3split-history.json 전체 기록을 로컬/클라우드 운동기록(workout_logs)에 업로드할까요?\n\n(관리자 계정 전용)',
          [
            { text: '취소', style: 'cancel', onPress: () => resolve(false) },
            { text: '업로드', style: 'destructive', onPress: () => resolve(true) },
          ]
        );
      });
      if (!ok) return;

      setGihoUploading(true);
      setGihoUploadStatus('로컬로 기록 생성 중...');
      const jsonText = JSON.stringify(giho3SplitHistory);
      const report = await importGihoWorkoutLogsFromJson({
        jsonText,
        programs,
        startSession,
        updateSession,
      } as any);

      const dates = (giho3SplitHistory as any[])
        .map((item) => (item && typeof item === 'object' ? (item as any).date : null))
        .filter((value): value is string => typeof value === 'string' && DATE_KEY_REGEX.test(value))
        .sort();
      const minDate = dates[0] ?? null;
      const maxDate = dates.length ? dates[dates.length - 1] : null;

      if (minDate && maxDate) {
        setGihoUploadStatus('클라우드 업로드 중...');
        await SyncService.syncWorkoutLogsForRange(userId, minDate, addDateKeyDays(maxDate, 1));
      }

      await AppStorage.setPreference('giho_3split_history_uploaded', 'true');
      setGihoUploadDone(true);
      await reloadSessions();
      Alert.alert('업로드 완료', `imported=${report.imported}, skipped=${report.skipped}`);
    } catch (error) {
      console.warn('[Profile] Admin history upload failed', error);
      Alert.alert('업로드 실패', error instanceof Error ? error.message : '알 수 없는 오류');
    } finally {
      setGihoUploading(false);
      setGihoUploadStatus('');
    }
  }, [gihoUploading, programs, reloadSessions, startSession, updateSession, user?.email]);

  const handleAdminUploadGihoHistoryMissingRange = useCallback(async () => {
    if (!user?.email || user.email.toLowerCase() !== ADMIN_HISTORY_UPLOAD_EMAIL) {
      return;
    }
    if (gihoUploading) {
      return;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id ?? null;
      if (!userId) {
        Alert.alert('로그인이 필요합니다.');
        return;
      }

      const filtered = filterHistoryByDateRange(
        giho3SplitHistory as any,
        GIHO_MISSING_RANGE_START,
        GIHO_MISSING_RANGE_END
      );
      if (filtered.length === 0) {
        Alert.alert('업로드할 데이터 없음', '누락 구간 데이터가 없습니다.');
        return;
      }

      const ok = await new Promise<boolean>((resolve) => {
        Alert.alert(
          '누락 구간 업로드(임시)',
          `누락 구간(${GIHO_MISSING_RANGE_START} ~ ${GIHO_MISSING_RANGE_END})만 업로드할까요?\n\n세션 ${filtered.length}개`,
          [
            { text: '취소', style: 'cancel', onPress: () => resolve(false) },
            { text: '업로드', style: 'destructive', onPress: () => resolve(true) },
          ]
        );
      });
      if (!ok) return;

      setGihoUploading(true);
      setGihoUploadStatus('로컬로 기록 생성 중...');
      const jsonText = JSON.stringify(filtered);
      const report = await importGihoWorkoutLogsFromJson({
        jsonText,
        programs,
        startSession,
        updateSession,
      } as any);

      setGihoUploadStatus('클라우드 업로드 중...');
      await SyncService.syncWorkoutLogsForRange(
        userId,
        GIHO_MISSING_RANGE_START,
        addDateKeyDays(GIHO_MISSING_RANGE_END, 1)
      );

      await reloadSessions();
      Alert.alert('업로드 완료', `imported=${report.imported}, skipped=${report.skipped}`);
    } catch (error) {
      console.warn('[Profile] Admin missing-range upload failed', error);
      Alert.alert('업로드 실패', error instanceof Error ? error.message : '알 수 없는 오류');
    } finally {
      setGihoUploading(false);
      setGihoUploadStatus('');
    }
  }, [gihoUploading, programs, reloadSessions, startSession, updateSession, user?.email]);

  const handleCloudDataReset = useCallback(() => {
    if (!user) return;
    Alert.alert(
      '클라우드 데이터 삭제',
      '클라우드(서버)에 저장된 모든 운동 기록과 프로그램 데이터가 즉시 삭제됩니다. 로컬 기기의 데이터는 삭제되지 않습니다.\n\n정말 삭제하시겠습니까?',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '데이터 삭제',
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            try {
              // 1. Delete user data from cloud tables
              const { error: pErr } = await supabase.from('programs').delete().eq('user_id', user.id);
              const { error: wErr } = await supabase.from('workout_logs').delete().eq('user_id', user.id);

              if (pErr || wErr) {
                console.error('[DeleteData] Failed:', pErr || wErr);
                throw new Error('일부 데이터를 삭제하지 못했습니다.');
              }

              Alert.alert('삭제 완료', '클라우드 데이터가 모두 삭제되었습니다.');
            } catch (e: any) {
              Alert.alert('오류', e.message || '데이터 삭제 중 오류가 발생했습니다.');
            } finally {
              setSaving(false);
            }
          }
        }
      ]
    );
  }, [user]);

  const handleAccountDeletion = useCallback(() => {
    if (!user) return;
    Alert.alert(
      '계정 탈퇴',
      '탈퇴 시 클라우드에 저장된 모든 데이터(신체 지표, 운동 기록, 프로그램)가 즉시 삭제되며 절대 복구가 불가능합니다.\n\n정말 탈퇴하시겠습니까?',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '탈퇴하기',
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            try {
              // 1. Delete all user data (manual cascade for safety)
              await supabase.from('programs').delete().eq('user_id', user.id);
              await supabase.from('workout_logs').delete().eq('user_id', user.id);
              await supabase.from('profiles').delete().eq('user_id', user.id);

              // 2. Clear Local Sensitive Data Cache
              await AppStorage.setPreference('is_premium', 'false');
              await AppStorage.setPreference('premium_until', '');
              await AppStorage.setPreference('nickname', '');

              // 3. RevenueCat logout (if initialized)
              try {
                await RevenueCatService.getInstance().logOut();
              } catch (rcErr) {
                console.warn('[AccountDelete] RC Logout failed', rcErr);
              }

              // 4. Sign Out & Alert
              signOut();
              Alert.alert('탈퇴 완료', '회원 탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.');
            } catch (e: any) {
              console.error('[AccountDelete] Error:', e);
              Alert.alert('오류', '탈퇴 처리 중 문제가 발생했습니다. 잠시 후 다시 시도해주세요.');
            } finally {
              setSaving(false);
            }
          }
        }
      ]
    );
  }, [user, signOut]);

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
    if (!isActivePremium) {
      return '무료 플랜';
    }
    if (!premiumUntil) {
      return '평생 프리미엄';
    }
    return `프리미엄 (${premiumUntil.toLocaleDateString()}까지)`;
  }, [isActivePremium, premiumUntil]);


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

  if (loading || loadingPremium) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#27AE60" />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={[styles.card, isActivePremium && styles.premiumCard]}>
        <View style={styles.premiumHeader}>
          <View>
            <Text style={styles.headerTitle}>
              {isActivePremium ? '✨ 프리미엄 회원' : '무료 플랜'}
            </Text>
            {isActivePremium ? (
              <Text style={styles.headerHelper}>{premiumStatusText}</Text>
            ) : null}
          </View>
          {isActivePremium && <View style={styles.premiumBadge}>
            <Text style={styles.premiumBadgeText}>PREMIUM</Text>
          </View>}
        </View>
        <View style={styles.premiumBenefits}>
          <Text style={styles.premiumBenefitsTitle}>프리미엄 혜택</Text>
          <Text style={styles.premiumBenefitItem}>- 모든 광고 제거 (앱 전체)</Text>
          <Text style={styles.premiumBenefitItem}>- 운동 기록 클라우드 무제한 자동 백업</Text>
          <Text style={styles.premiumBenefitItem}>- 운동 완료 즉시 클라우드 동기화</Text>
          <Text style={styles.premiumBenefitItem}>- 여러 기기에서 기록 실시간 동기화</Text>
          <Text style={styles.premiumBenefitsNote}>※ 월 동기화는 과도한 트래픽 방지를 위해 일일 1회 제한이 있어요.</Text>
        </View>
        {isActivePremium ? (
          <View style={styles.premiumDownloadSection}>
            <Pressable
              style={[styles.primaryButton, styles.downloadButton, downloadingAll && styles.disabledButton]}
              onPress={handleDownloadAllWorkoutLogs}
              disabled={downloadingAll}
            >
              {downloadingAll ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>전체 운동 기록 내려받기</Text>
              )}
            </Pressable>
            {downloadingAll || downloadProgress > 0 ? (
              <Text style={styles.downloadHint}>
                {downloadStatus || '내려받는 중...'} ({Math.round(downloadProgress * 100)}%)
              </Text>
            ) : (
              <Text style={styles.downloadHint}>클라우드에 저장된 모든 운동 기록을 내려받아요.</Text>
            )}
          </View>
        ) : (
          <View style={styles.premiumDownloadSection}>
            <Pressable
              style={[styles.premiumButton, saving && styles.disabledButton]}
              onPress={handleSubscribePremium}
              disabled={saving}
            >
              <Text style={styles.premiumButtonText}>프리미엄 시작하기 (월 ₩{PREMIUM_PRICE_TEXT}원)</Text>
            </Pressable>
            <Pressable
              style={[styles.secondaryButton, { paddingVertical: 10, borderRadius: 12, alignItems: 'center', marginTop: 8 }]}
              onPress={handleRestorePurchase}
              disabled={saving}
            >
              <Text style={styles.secondaryButtonText}>구매 기록 복원</Text>
            </Pressable>
          </View>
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

      <View style={styles.card}>
        <Text style={styles.headerTitle}>AI 운동 도우미 설정</Text>
        <Text style={styles.headerHelper}>운동 프로그램 생성과 수정에만 사용되며, 통증·질환 정보는 저장하지 않아요.</Text>

        <Text style={styles.inputLabel}>사용 가능한 장비</Text>
        <View style={styles.optionGrid}>
          {EQUIPMENT_OPTIONS.map((option) => (
            <Pressable
              key={option.value}
              style={[
                styles.optionChip,
                profile.trainingProfile.equipment.includes(option.value) && styles.optionChipSelected,
              ]}
              onPress={() => toggleEquipment(option.value)}
            >
              <Text style={[
                styles.optionChipText,
                profile.trainingProfile.equipment.includes(option.value) && styles.optionChipTextSelected,
              ]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.inputLabel}>목표</Text>
        <View style={styles.optionGrid}>
          {GOAL_OPTIONS.map((option) => (
            <Pressable
              key={option.value}
              style={[styles.optionChip, profile.trainingProfile.goal === option.value && styles.optionChipSelected]}
              onPress={() => updateTrainingProfile({ goal: option.value })}
            >
              <Text style={[styles.optionChipText, profile.trainingProfile.goal === option.value && styles.optionChipTextSelected]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.inputLabel}>주당 운동 횟수</Text>
        <View style={styles.optionGrid}>
          {[2, 3, 4, 5, 6].map((sessionsPerWeek) => (
            <Pressable
              key={sessionsPerWeek}
              style={[styles.optionChip, profile.trainingProfile.sessionsPerWeek === sessionsPerWeek && styles.optionChipSelected]}
              onPress={() => updateTrainingProfile({ sessionsPerWeek })}
            >
              <Text style={[styles.optionChipText, profile.trainingProfile.sessionsPerWeek === sessionsPerWeek && styles.optionChipTextSelected]}>{sessionsPerWeek}회</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.inputLabel}>1회 운동 시간</Text>
        <View style={styles.optionGrid}>
          {[45, 60, 70, 90].map((sessionMinutes) => (
            <Pressable
              key={sessionMinutes}
              style={[styles.optionChip, profile.trainingProfile.sessionMinutes === sessionMinutes && styles.optionChipSelected]}
              onPress={() => updateTrainingProfile({ sessionMinutes })}
            >
              <Text style={[styles.optionChipText, profile.trainingProfile.sessionMinutes === sessionMinutes && styles.optionChipTextSelected]}>{sessionMinutes}분</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.inputLabel}>운동 경험</Text>
        <View style={styles.optionGrid}>
          {EXPERIENCE_OPTIONS.map((option) => (
            <Pressable
              key={option.value}
              style={[styles.optionChip, profile.trainingProfile.experience === option.value && styles.optionChipSelected]}
              onPress={() => updateTrainingProfile({ experience: option.value })}
            >
              <Text style={[styles.optionChipText, profile.trainingProfile.experience === option.value && styles.optionChipTextSelected]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* 커뮤니티 관리 */}
      {blockedUserIds.length > 0 && (
        <View style={[styles.card, { marginTop: 20 }]}>
          <Text style={styles.headerTitle}>커뮤니티 관리</Text>
          <Text style={styles.headerHelper}>차단한 사용자의 리스트를 관리합니다.</Text>

          <View style={{ marginTop: 12 }}>
            {blockedUserIds.map((id) => (
              <View key={id} style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: '#1F2937'
              }}>
                <View>
                  <Text style={{ color: '#E5E7EB', fontSize: 14 }}>
                    {blockedUserNicknames[id] || '차단된 사용자'}
                  </Text>
                  <Text style={{ color: '#6B7280', fontSize: 11, marginTop: 2 }}>ID: {id.slice(0, 8)}...</Text>
                </View>
                <Pressable
                  onPress={() => handleUnblockUser(id)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 6,
                    backgroundColor: '#374151'
                  }}
                >
                  <Text style={{ color: '#E5E7EB', fontSize: 12 }}>차단 해제</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={[styles.card, styles.dangerCard, { marginTop: 24 }]}>
        <Text style={styles.headerTitle}>계정 및 데이터 관리</Text>
        <Text style={styles.headerHelper}>서버에 저장된 개인정보를 영구적으로 삭제하거나 계정을 탈퇴할 수 있습니다.</Text>

        <View style={styles.dangerActions}>
          <Pressable
            style={[styles.secondaryButton, styles.dangerButton]}
            onPress={handleCloudDataReset}
            disabled={saving}
          >
            <Text style={styles.dangerButtonText}>클라우드 데이터만 삭제</Text>
          </Pressable>

          <Pressable
            style={[styles.secondaryButton, styles.dangerButton]}
            onPress={handleAccountDeletion}
            disabled={saving}
          >
            <Text style={styles.dangerButtonText}>회원 탈퇴 (계정 삭제)</Text>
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
  dangerCard: {
    borderColor: '#3D1C1C',
    backgroundColor: '#1A1010',
  },
  dangerActions: {
    gap: 10,
    marginTop: 6,
  },
  dangerButton: {
    borderColor: '#522',
    backgroundColor: '#2A1A1A',
  },
  dangerButtonText: {
    color: '#FF6B6B',
    fontSize: 14,
    fontWeight: '600',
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
  premiumBenefits: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1F2B40',
    backgroundColor: '#0C1424',
    gap: 6,
  },
  premiumBenefitsTitle: {
    color: '#93C5FD',
    fontSize: 12,
    fontWeight: '800',
  },
  premiumBenefitItem: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '600',
  },
  premiumBenefitsNote: {
    color: '#9CA3AF',
    fontSize: 11,
    marginTop: 2,
  },
  premiumDownloadSection: {
    gap: 8,
  },
  downloadButton: {
    backgroundColor: '#2563EB',
  },
  adminButton: {
    backgroundColor: '#7C3AED',
  },
  downloadHint: {
    color: '#93C5FD',
    fontSize: 12,
    fontWeight: '600',
  },
  premiumButton: {
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#F59E0B',
    borderWidth: 1,
    borderColor: '#FCD34D',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  premiumButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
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
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    backgroundColor: '#0C1424',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  optionChipSelected: {
    borderColor: '#27AE60',
    backgroundColor: '#123525',
  },
  optionChipText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  optionChipTextSelected: {
    color: '#86EFAC',
  },
});
