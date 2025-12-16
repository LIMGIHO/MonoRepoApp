import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import MapView, { Marker, Region } from 'react-native-maps';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import useDiaryEntry from '../hooks/useDiaryEntry';
import useAppContext from '../hooks/useAppContext';
import { RootStackParamList } from '../navigation/types';
import {
  CARE_METRIC_OPTION_MAP,
  CARE_METRIC_PRESETS,
  CARE_QUICK_NOTE_MAP,
  CareMetricOption,
} from '../constants/carePresets';
import { CareMetricKey, CareQuickNoteId } from '../../domain/entities/DiaryEntry';
import useAuth from '../hooks/useAuth';

const formatDateTime = (isoString: string): string => {
  try {
    const date = new Date(isoString);
    return date.toLocaleString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (e) {
    return isoString;
  }
};

type Navigation = NativeStackNavigationProp<RootStackParamList>;
type EntryDetailRoute = RouteProp<RootStackParamList, 'EntryDetail'>;

const EntryDetailScreen: React.FC = () => {
  const route = useRoute<EntryDetailRoute>();
  const navigation = useNavigation<Navigation>();
  const entryId = route.params?.entryId ?? null;
  const { entry, loading, refetch } = useDiaryEntry(entryId);
  const {
    useCases: { deleteDiaryEntry, updateDiaryEntry },
  } = useAppContext();
  const { user } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [address, setAddress] = useState<string | null>(null);
  const [addressLoading, setAddressLoading] = useState(false);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);

  const careMetricDetails = useMemo(() => {
    if (!entry?.careMetrics) {
      return [] as Array<{ key: CareMetricKey; label: string; option: CareMetricOption }>;
    }

    return CARE_METRIC_PRESETS.map((metric) => {
      const optionId = entry.careMetrics?.[metric.key];
      if (!optionId) {
        return null;
      }
      const option = CARE_METRIC_OPTION_MAP[optionId];
      if (!option) {
        return null;
      }
      return {
        key: metric.key,
        label: metric.label,
        option,
      };
    }).filter((value): value is { key: CareMetricKey; label: string; option: CareMetricOption } => Boolean(value));
  }, [entry?.careMetrics]);

  const careQuickNoteDetails = useMemo(() => {
    if (!entry?.careQuickNotes?.length) {
      return [] as Array<{ id: CareQuickNoteId; label: string; emoji: string; note: string }>;
    }

    return entry.careQuickNotes
      .map((noteId) => {
        const note = CARE_QUICK_NOTE_MAP[noteId];
        if (!note) {
          return null;
        }
        return {
          id: note.id,
          label: note.label,
          emoji: note.emoji,
          note: note.note,
        };
      })
      .filter((value): value is { id: CareQuickNoteId; label: string; emoji: string; note: string } => Boolean(value));
  }, [entry?.careQuickNotes]);

  const careStatsDetails = useMemo(() => {
    if (!entry?.careStats?.length) {
      return [] as Array<{ id: string; label: string; value: string; unit: string | null }>;
    }

    return entry.careStats
      .map((stat, index) => {
        if (!stat.value) {
          return null;
        }
        return {
          id: stat.id,
          label: stat.label || `항목${index + 1}`,
          value: stat.value,
          unit: stat.unit ?? null,
        };
      })
      .filter(
        (value): value is { id: string; label: string; value: string; unit: string | null } => Boolean(value)
      );
  }, [entry?.careStats]);

  const careSummaryText = useMemo(() => entry?.careSummary?.trim() ?? '', [entry?.careSummary]);

  const hasCareInsights =
    careMetricDetails.length > 0 ||
    careQuickNoteDetails.length > 0 ||
    careStatsDetails.length > 0 ||
    Boolean(careSummaryText) ||
    typeof entry?.careScore === 'number';

  const handleSelectPhoto = useCallback(async () => {
    if (!entry?.id || !user?.id) {
      return;
    }

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('사진 접근 권한이 필요합니다.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.85,
        exif: true,
      });

      if (!result.canceled && result.assets?.length) {
        const asset = result.assets[0];
        if (!asset.uri) {
          return;
        }
        setUpdatingPhoto(true);
        try {
          await updateDiaryEntry.execute({
            entryId: entry.id,
            userId: user.id,
            changes: { photoUri: asset.uri },
          });
          await refetch();
        } finally {
          setUpdatingPhoto(false);
        }
      }
    } catch (error) {
      Alert.alert('사진을 불러오지 못했습니다.', error instanceof Error ? error.message : '다시 시도해주세요.');
    }
  }, [entry?.id, refetch, updateDiaryEntry, user?.id]);

  const handleRemovePhoto = useCallback(() => {
    if (!entry?.id || !user?.id || !entry.photoUri || updatingPhoto) {
      return;
    }

    Alert.alert('사진 삭제', '현재 일기의 사진을 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          setUpdatingPhoto(true);
          try {
            await updateDiaryEntry.execute({
              entryId: entry.id,
              userId: user.id,
              changes: { photoUri: null },
            });
            await refetch();
          } catch (error) {
            Alert.alert('사진을 삭제하지 못했습니다.', error instanceof Error ? error.message : undefined);
          } finally {
            setUpdatingPhoto(false);
          }
        },
      },
    ]);
  }, [entry?.id, entry?.photoUri, refetch, updateDiaryEntry, updatingPhoto, user?.id]);

  const coordinates = useMemo(() => {
    if (!entry?.location) {
      return null;
    }
    const [latRaw, lonRaw] = entry.location.split(',').map((value) => value.trim());
    const latitude = Number.parseFloat(latRaw);
    const longitude = Number.parseFloat(lonRaw);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      return { latitude, longitude };
    }
    return null;
  }, [entry?.location]);

  const mapRegion = useMemo<Region | null>(() => {
    if (!coordinates) return null;
    return {
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    };
  }, [coordinates]);

  useEffect(() => {
    let isMounted = true;
    if (!coordinates) {
      setAddress(null);
      setAddressLoading(false);
      return () => {
        isMounted = false;
      };
    }
    setAddress(null);
    setAddressLoading(true);
    (async () => {
      try {
        const results = await Location.reverseGeocodeAsync(coordinates);
        if (!isMounted) {
          return;
        }
        const first = results?.[0];
        if (first) {
          const composed = [first.region, first.city, first.district, first.street, first.name]
            .filter(Boolean)
            .join(' ');
          setAddress(composed || null);
        } else {
          setAddress(null);
        }
      } catch (error) {
        if (isMounted) {
          setAddress(null);
        }
      } finally {
        if (isMounted) {
          setAddressLoading(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [coordinates]);

  const coordinatesLabel = useMemo(() => {
    if (coordinates) {
      return `${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`;
    }
    return entry?.location ?? null;
  }, [coordinates, entry?.location]);

  const handleDeleteConfirmed = useCallback(async () => {
    if (!entry?.id || deleting) {
      return;
    }
    try {
      setDeleting(true);
      await deleteDiaryEntry.execute({ entryId: entry.id });
      navigation.goBack();
    } catch (error) {
      const message = error instanceof Error ? error.message : '일기를 삭제하지 못했습니다.';
      Alert.alert('삭제 실패', message);
    } finally {
      setDeleting(false);
    }
  }, [deleteDiaryEntry, deleting, entry?.id, navigation]);

  const handleDelete = useCallback(() => {
    if (!entry?.id || deleting) {
      return;
    }
    Alert.alert('일기 삭제', '정말로 이 일기를 삭제하시겠어요? 삭제 후에는 복구할 수 없습니다.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          void handleDeleteConfirmed();
        },
      },
    ]);
  }, [deleting, entry?.id, handleDeleteConfirmed]);

  useEffect(() => {
    if (entry?.title) {
      navigation.setOptions({ title: entry.title });
    }
  }, [entry?.title, navigation]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: entry?.title ?? '일기 상세',
      headerRight: entry
        ? () => (
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={() => navigation.navigate('EntryEditor', { entryId: entry.id })}
                disabled={deleting}
              >
                <Text style={styles.headerEditText}>수정</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={handleDelete}
                disabled={deleting}
              >
                <Text style={[styles.headerButtonText, deleting && styles.headerButtonDisabled]}>삭제</Text>
              </TouchableOpacity>
            </View>
          )
        : undefined,
    });
  }, [navigation, entry, handleDelete, deleting]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!entry) {
    return (
      <View style={styles.centered}>
        <Text style={styles.missingText}>일기를 불러오지 못했습니다.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroSection}>
        {entry.photoUri ? (
          <View style={styles.heroImageWrapper}>
            <Image source={{ uri: entry.photoUri }} style={styles.heroImage} />
            <View style={styles.heroImageActions}>
              <TouchableOpacity
                style={styles.heroActionButton}
                onPress={handleSelectPhoto}
                disabled={updatingPhoto}
              >
                <Text style={styles.heroActionButtonText}>{updatingPhoto ? '변경 중...' : '사진 교체'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.heroActionButton, styles.heroActionButtonSecondary]}
                onPress={handleRemovePhoto}
                disabled={updatingPhoto}
              >
                <Text style={styles.heroActionButtonSecondaryText}>삭제</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.heroPlaceholder}>
            <Text style={styles.heroPlaceholderTitle}>등록된 사진이 없습니다.</Text>
            <Text style={styles.heroPlaceholderSubtitle}>사진을 추가하면 타임라인 갤러리에서도 확인할 수 있어요.</Text>
            <TouchableOpacity
              style={styles.heroActionButtonPrimary}
              onPress={handleSelectPhoto}
              disabled={updatingPhoto}
            >
              <Text style={styles.heroActionButtonPrimaryText}>{updatingPhoto ? '처리 중...' : '사진 추가'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      <View style={styles.titleSection}>
        <Text style={styles.titleText}>{entry.title || '제목 없음'}</Text>
      </View>
      <View style={styles.metaSection}>
        <Text style={styles.metaLabel}>기록 시각</Text>
        <Text style={styles.metaValue}>{formatDateTime(entry.createdAt)}</Text>
      </View>
      {hasCareInsights ? (
        <View style={styles.careCard}>
          <Text style={styles.careCardTitle}>돌봄 기록</Text>
          {typeof entry.careScore === 'number' ? (
            <View style={styles.detailCareScoreRow}>
              <Text style={styles.detailCareScoreLabel}>케어 점수</Text>
              <View style={styles.detailCareScoreBadge}>
                <Text style={styles.detailCareScoreBadgeText}>{entry.careScore}점</Text>
              </View>
            </View>
          ) : null}
          {careMetricDetails.length > 0 ? (
            <View style={styles.careMetricList}>
              {careMetricDetails.map((detail, index) => (
                <View
                  key={detail.key}
                  style={[styles.careMetricRow, index !== 0 && styles.careMetricRowSpacing]}
                >
                  <View style={styles.careMetricIcon}>
                    <Text style={styles.careMetricEmoji}>{detail.option.emoji}</Text>
                  </View>
                  <View style={styles.careMetricTexts}>
                    <Text style={styles.careMetricLabel}>{detail.label}</Text>
                    <Text style={styles.careMetricNote}>{detail.option.note}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {careQuickNoteDetails.length > 0 ? (
            <View style={styles.careNoteChips}>
              {careQuickNoteDetails.map((note) => (
                <View key={note.id} style={styles.careNoteChip}>
                  <Text style={styles.careNoteChipText}>
                    {note.emoji} {note.label}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {careStatsDetails.length > 0 ? (
            <View style={styles.careStatList}>
              {careStatsDetails.map((stat) => (
                <View key={stat.id} style={styles.careStatItem}>
                  <Text style={styles.careStatItemLabel}>{stat.label}</Text>
                  <Text style={styles.careStatItemValue}>
                    {stat.value}
                    {stat.unit ? stat.unit : ''}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {careSummaryText ? (
            <View style={styles.careSummaryBox}>
              {careSummaryText.split('\n').map((line, index) => (
                <Text key={`summary-${index}`} style={styles.careSummaryText}>
                  {line.trim()}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.contentSection}>
        <Text style={styles.subSectionTitle}>내용</Text>
        <Text style={styles.contentText}>{entry.content ?? ''}</Text>
      </View>
      {entry.location ? (
        <View style={styles.metaSection}>
          <Text style={styles.metaLabel}>위치</Text>
          {addressLoading ? (
            <Text style={styles.metaValue}>주소를 불러오는 중...</Text>
          ) : address ? (
            <Text style={styles.metaValue}>{address}</Text>
          ) : coordinatesLabel ? (
            <Text style={styles.metaValue}>{coordinatesLabel}</Text>
          ) : (
            <Text style={styles.metaValue}>위치 정보를 불러오지 못했습니다.</Text>
          )}
          {coordinatesLabel ? (
            <Text style={styles.metaSubValue}>좌표: {coordinatesLabel}</Text>
          ) : null}
          {mapRegion && coordinates ? (
            <View style={styles.mapWrapper}>
              <MapView
                key={entry.id}
                style={styles.map}
                initialRegion={mapRegion}
                scrollEnabled={false}
                zoomEnabled={false}
                rotateEnabled={false}
                pitchEnabled={false}
              >
                <Marker coordinate={coordinates} />
              </MapView>
            </View>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missingText: {
    color: '#ef4444',
    fontSize: 16,
  },
  container: {
    paddingBottom: 32,
  },
  heroSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
  },
  heroImageWrapper: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: 280,
  },
  heroImageActions: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    gap: 8,
  },
  heroActionButton: {
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  heroActionButtonText: {
    color: '#f9fafb',
    fontWeight: '600',
    fontSize: 13,
  },
  heroActionButtonSecondary: {
    backgroundColor: 'rgba(248, 113, 113, 0.8)',
  },
  heroActionButtonSecondaryText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 13,
  },
  heroPlaceholder: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
    paddingHorizontal: 20,
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  heroPlaceholderTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
  },
  heroPlaceholderSubtitle: {
    fontSize: 13,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 18,
  },
  heroActionButtonPrimary: {
    marginTop: 4,
    backgroundColor: '#2563eb',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  heroActionButtonPrimaryText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 14,
  },
  titleSection: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    backgroundColor: '#ffffff',
  },
  titleText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
  },
  metaSection: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#f3f4f6',
  },
  metaLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6b7280',
    marginTop: 12,
  },
  metaValue: {
    fontSize: 16,
    color: '#1f2937',
    marginTop: 4,
  },
  contentSection: {
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  careCard: {
    marginHorizontal: 20,
    marginTop: 12,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  careCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  detailCareScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  detailCareScoreLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  detailCareScoreBadge: {
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  detailCareScoreBadgeText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  careMetricList: {
    marginTop: 12,
  },
  careMetricRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  careMetricRowSpacing: {
    marginTop: 12,
  },
  careMetricIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#eef2ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  careMetricEmoji: {
    fontSize: 22,
  },
  careMetricTexts: {
    flex: 1,
  },
  careMetricLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  careMetricNote: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    color: '#4b5563',
  },
  careNoteChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
  },
  careNoteChip: {
    backgroundColor: '#dbeafe',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 8,
    marginTop: 8,
  },
  careNoteChipText: {
    color: '#1d4ed8',
    fontSize: 13,
    fontWeight: '600',
  },
  careStatList: {
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    paddingTop: 12,
    gap: 8,
  },
  careStatItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  careStatItemLabel: {
    fontSize: 13,
    color: '#4b5563',
  },
  careStatItemValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  careSummaryBox: {
    marginTop: 14,
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  careSummaryText: {
    fontSize: 13,
    lineHeight: 20,
    color: '#374151',
  },
  subSectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6b7280',
    marginBottom: 12,
  },
  contentText: {
    fontSize: 17,
    lineHeight: 26,
    color: '#111827',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  headerButtonText: {
    color: '#ef4444',
    fontWeight: '600',
  },
  headerButtonDisabled: {
    opacity: 0.4,
  },
  headerEditText: {
    color: '#2563eb',
    fontWeight: '600',
  },
  metaSubValue: {
    fontSize: 13,
    color: '#4b5563',
    marginTop: 4,
  },
  mapWrapper: {
    height: 220,
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 12,
  },
  map: {
    flex: 1,
  },
});

export default EntryDetailScreen;
