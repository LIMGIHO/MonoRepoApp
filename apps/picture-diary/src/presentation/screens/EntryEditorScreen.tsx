import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import useAuth from '../hooks/useAuth';
import useAppContext from '../hooks/useAppContext';
import useDiaryEntry from '../hooks/useDiaryEntry';
import { RootStackParamList } from '../navigation/types';
import { CareMetricKey, CareMetricSelections, CareQuickNoteId } from '../../domain/entities/DiaryEntry';
import {
  CARE_METRIC_OPTION_MAP,
  CARE_METRIC_PRESETS,
  CARE_QUICK_NOTE_MAP,
  CARE_QUICK_NOTE_PRESETS,
  CareMetricOption,
  CareQuickNoteOption,
} from '../constants/carePresets';

type Coordinates = {
  latitude: number;
  longitude: number;
};

const CARE_METRICS = CARE_METRIC_PRESETS;
const QUICK_NOTES = CARE_QUICK_NOTE_PRESETS;

type CareStatInput = {
  id: string;
  label: string;
  unit?: string;
  value: string;
};

const createEmptyCareStat = (): CareStatInput => ({
  id: `stat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  label: '',
  unit: '',
  value: '',
});

const DEFAULT_CARE_STATS: CareStatInput[] = [
  { id: 'stat-temperature', label: '체온', unit: '℃', value: '' },
  { id: 'stat-meal', label: '식사량', unit: '%', value: '' },
  { id: 'stat-water', label: '물 섭취', unit: 'ml', value: '' },
];

const CARE_STATS_STORAGE_KEY = 'pictureDiary.careStatsPreset';

const parseExifRational = (value: unknown): number | null => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'string') {
    const parts = value.split('/');
    if (parts.length === 2) {
      const numerator = Number(parts[0]);
      const denominator = Number(parts[1]);
      if (!Number.isNaN(numerator) && !Number.isNaN(denominator) && denominator !== 0) {
        return numerator / denominator;
      }
    }
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }

  if (typeof value === 'object' && value !== null) {
    const rational = value as { numerator?: number; denominator?: number };
    if (
      typeof rational.numerator === 'number' &&
      typeof rational.denominator === 'number' &&
      rational.denominator !== 0
    ) {
      return rational.numerator / rational.denominator;
    }
  }

  return null;
};

const toDecimalDegrees = (coordinate: unknown, ref: unknown): number | null => {
  let decimal: number | null = null;

  if (Array.isArray(coordinate)) {
    const [degRaw, minRaw, secRaw] = coordinate;
    const degrees = parseExifRational(degRaw);
    if (degrees === null) {
      return null;
    }
    const minutes = minRaw !== undefined ? parseExifRational(minRaw) : 0;
    const seconds = secRaw !== undefined ? parseExifRational(secRaw) : 0;
    decimal = degrees;
    if (typeof minutes === 'number') {
      decimal += minutes / 60;
    }
    if (typeof seconds === 'number') {
      decimal += seconds / 3600;
    }
  } else {
    decimal = parseExifRational(coordinate);
  }

  if (decimal === null) {
    return null;
  }

  const refChar = typeof ref === 'string' ? ref.toUpperCase() : '';
  if (refChar === 'S' || refChar === 'W') {
    return -Math.abs(decimal);
  }

  return decimal;
};

const getExifValue = (exif: Record<string, unknown>, keys: string[]): unknown => {
  for (const key of keys) {
    if (key in exif) {
      return exif[key];
    }
  }
  return undefined;
};

const extractCoordinatesFromExif = (exif?: ImagePicker.ImagePickerAsset['exif']): Coordinates | null => {
  if (!exif || typeof exif !== 'object') {
    return null;
  }

  const record = exif as Record<string, unknown>;
  const latitude = toDecimalDegrees(
    getExifValue(record, ['GPSLatitude', 'gpsLatitude', 'Latitude']),
    getExifValue(record, ['GPSLatitudeRef', 'gpsLatitudeRef', 'LatitudeRef'])
  );
  const longitude = toDecimalDegrees(
    getExifValue(record, ['GPSLongitude', 'gpsLongitude', 'Longitude']),
    getExifValue(record, ['GPSLongitudeRef', 'gpsLongitudeRef', 'LongitudeRef'])
  );

  if (typeof latitude === 'number' && typeof longitude === 'number') {
    return { latitude, longitude };
  }

  return null;
};

type Navigation = NativeStackNavigationProp<RootStackParamList>;
type EntryEditorRoute = RouteProp<RootStackParamList, 'EntryEditor'>;

const EntryEditorScreen: React.FC = () => {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<EntryEditorRoute>();
  const editingEntryId = route.params?.entryId ?? null;
  const isEditing = Boolean(editingEntryId);
  const { entry, loading: entryLoading, error: entryError } = useDiaryEntry(editingEntryId);
  const { user } = useAuth();
  const {
    useCases: { createDiaryEntry, updateDiaryEntry },
  } = useAppContext();

  const [title, setTitle] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [requestingLocation, setRequestingLocation] = useState<boolean>(false);
  const [selectedMetrics, setSelectedMetrics] = useState<Record<CareMetricKey, CareMetricOption | null>>(() =>
    CARE_METRICS.reduce((acc, metric) => {
      acc[metric.key] = null;
      return acc;
    }, {} as Record<CareMetricKey, CareMetricOption | null>)
  );
  const [selectedQuickNotes, setSelectedQuickNotes] = useState<CareQuickNoteId[]>([]);
  const [careStats, setCareStats] = useState<CareStatInput[]>(DEFAULT_CARE_STATS);
  const [statsLoaded, setStatsLoaded] = useState(false);

  const applyExifLocation = useCallback((asset: ImagePicker.ImagePickerAsset) => {
    const coordinates = extractCoordinatesFromExif(asset.exif);
    if (coordinates) {
      setLocation(`${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`);
    }
  }, []);

  useEffect(() => {
    if (isEditing) {
      return;
    }
    const now = new Date();
    setTitle(now.toLocaleString('ko-KR', { month: 'long', day: 'numeric' }) + ' 반려케어 일지');
  }, [isEditing]);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const raw = await SecureStore.getItemAsync(CARE_STATS_STORAGE_KEY);
        if (raw && isMounted) {
          const parsed = JSON.parse(raw) as Array<{ id: string; label: string; unit?: string }>;
          if (Array.isArray(parsed) && parsed.length > 0) {
            setCareStats(parsed.map((item) => ({ ...item, value: '' })));
          }
        }
      } catch (error) {
        console.warn('[EntryEditor] Failed to load care stats preset', error);
      } finally {
        if (isMounted) {
          setStatsLoaded(true);
        }
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!entry) {
      return;
    }
    setTitle(entry.title ?? '');
    setContent(entry.content ?? '');
    setPhotoUri(entry.photoUri ?? null);
    setLocation(entry.location ?? null);
    setSelectedMetrics(() =>
      CARE_METRICS.reduce((acc, metric) => {
        const optionId = entry.careMetrics?.[metric.key];
        acc[metric.key] = optionId ? CARE_METRIC_OPTION_MAP[optionId] ?? null : null;
        return acc;
      }, {} as Record<CareMetricKey, CareMetricOption | null>)
    );
    setSelectedQuickNotes(entry.careQuickNotes ?? []);
    if (entry.careStats?.length) {
      setCareStats(
        entry.careStats.map((stat, index) => ({
          id: stat.id || `stat-${index}`,
          label: stat.label || '',
          unit: stat.unit ?? '',
          value: stat.value || '',
        }))
      );
    }
  }, [entry]);

  useEffect(() => {
    if (!statsLoaded) {
      return;
    }
    const payload = careStats.map((stat) => ({
      id: stat.id,
      label: stat.label.trim(),
      unit: stat.unit?.trim() || '',
    }));
    (async () => {
      try {
        await SecureStore.setItemAsync(CARE_STATS_STORAGE_KEY, JSON.stringify(payload));
      } catch (error) {
        console.warn('[EntryEditor] Failed to persist care stats preset', error);
      }
    })();
  }, [careStats, statsLoaded]);

  const toggleMetricOption = useCallback((metricKey: CareMetricKey, option: CareMetricOption) => {
    setSelectedMetrics((prev) => {
      const isSelected = prev[metricKey]?.id === option.id;
      return {
        ...prev,
        [metricKey]: isSelected ? null : option,
      };
    });
  }, []);

  const toggleQuickNote = useCallback((noteId: CareQuickNoteId) => {
    setSelectedQuickNotes((prev) => {
      if (prev.includes(noteId)) {
        return prev.filter((id) => id !== noteId);
      }
      return [...prev, noteId];
    });
  }, []);

  const handleChangeStatLabel = useCallback((id: string, label: string) => {
    setCareStats((prev) =>
      prev.map((stat) => (stat.id === id ? { ...stat, label } : stat))
    );
  }, []);

  const handleChangeStatValue = useCallback((id: string, value: string) => {
    setCareStats((prev) =>
      prev.map((stat) => (stat.id === id ? { ...stat, value } : stat))
    );
  }, []);

  const handleChangeStatUnit = useCallback((id: string, unit: string) => {
    setCareStats((prev) =>
      prev.map((stat) => (stat.id === id ? { ...stat, unit } : stat))
    );
  }, []);

  const handleAddCareStat = useCallback(() => {
    setCareStats((prev) => [...prev, createEmptyCareStat()]);
  }, []);

  const handleRemoveCareStat = useCallback((id: string) => {
    setCareStats((prev) => (prev.length <= 1 ? prev : prev.filter((stat) => stat.id !== id)));
  }, []);

  const selectedMetricOptions = useMemo(() => {
    return CARE_METRICS.map((metric) => selectedMetrics[metric.key]).filter(
      (option): option is CareMetricOption => Boolean(option)
    );
  }, [selectedMetrics]);

  const careScore = useMemo(() => {
    if (selectedMetricOptions.length === 0) {
      return null;
    }
    const totalWeight = selectedMetricOptions.reduce((sum, option) => sum + option.scoreWeight, 0);
    return Math.round((totalWeight / selectedMetricOptions.length) * 100);
  }, [selectedMetricOptions]);

  const careStatLines = useMemo(() => {
    return careStats
      .map((stat, index) => {
        const label = stat.label.trim();
        const value = stat.value.trim();
        const unit = stat.unit?.trim() ?? '';
        if (!value) {
          return null;
        }
        const displayLabel = label || `항목${index + 1}`;
        const unitSuffix = unit ? ` ${unit}` : '';
        return `• ${displayLabel}: ${value}${unitSuffix}`;
      })
      .filter((line): line is string => Boolean(line));
  }, [careStats]);

  const careSummary = useMemo(() => {
    const metricLines = CARE_METRICS.map((metric) => {
      const selected = selectedMetrics[metric.key];
      if (!selected) {
        return null;
      }
      return `• ${metric.label}: ${selected.emoji} ${selected.note}`;
    }).filter((line): line is string => Boolean(line));

    const quickNoteLines = selectedQuickNotes
      .map((noteId) => CARE_QUICK_NOTE_MAP[noteId])
      .filter((note): note is CareQuickNoteOption => Boolean(note))
      .map((note) => `• ${note.emoji} ${note.note}`);

    const lines = [...metricLines, ...quickNoteLines, ...careStatLines];
    return lines.join('\n').trim();
  }, [careStatLines, selectedMetrics, selectedQuickNotes]);

  const [lastAppliedSummary, setLastAppliedSummary] = useState<string | null>(null);

  const handleApplySummary = useCallback(() => {
    if (!careSummary) {
      return;
    }

    setContent((prev) => {
      let next = prev.trim();
      if (lastAppliedSummary && next.includes(lastAppliedSummary)) {
        next = next.replace(lastAppliedSummary, '').trim();
      }
      if (!next) {
        next = careSummary;
      } else if (!next.includes(careSummary)) {
        next = `${next}\n\n${careSummary}`;
      }
      setLastAppliedSummary(careSummary);
      return next;
    });
  }, [careSummary, lastAppliedSummary]);

  const requestLocation = useCallback(async (): Promise<void> => {
    try {
      setRequestingLocation(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== Location.PermissionStatus.GRANTED) {
        Alert.alert('위치 권한이 필요합니다', '설정에서 위치 권한을 허용해주세요.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = position.coords;
      setLocation(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
    } catch (err) {
      Alert.alert('위치 정보를 가져오지 못했습니다.');
    } finally {
      setRequestingLocation(false);
    }
  }, []);

  useEffect(() => {
    if (!isEditing) {
      void requestLocation();
      return;
    }
    if (entry && !entry.location) {
      void requestLocation();
    }
  }, [isEditing, entry, requestLocation]);

  const pickImage = useCallback(async (): Promise<void> => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('사진 라이브러리 접근 권한이 필요합니다.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      exif: true,
    });

    if (!result.canceled && result.assets?.length) {
      const [asset] = result.assets;
      setPhotoUri(asset.uri ?? null);
      applyExifLocation(asset);
    }
  }, [applyExifLocation]);

  const captureImage = useCallback(async (): Promise<void> => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('카메라 접근 권한이 필요합니다.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.85,
        exif: true,
      });

      if (!result.canceled && result.assets?.length) {
        const [asset] = result.assets;
        setPhotoUri(asset.uri ?? null);
        applyExifLocation(asset);
      }
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : '카메라를 실행하지 못했습니다. 실제 기기에서 다시 시도해주세요.';
      Alert.alert('카메라 사용 실패', message);
    }
  }, [applyExifLocation]);

  const handleSave = useCallback(async (): Promise<void> => {
    if (!user?.id) {
      Alert.alert('로그인이 필요합니다.');
      return;
    }
    if (isEditing && entryLoading) {
      Alert.alert('잠시만요', '기존 일기를 불러오는 중입니다.');
      return;
    }
    if (isEditing && !editingEntryId) {
      Alert.alert('일기 정보를 찾지 못했습니다.');
      return;
    }

    const trimmedContent = content.trim();
    const summaryBlock = (careSummary ?? '').trim();

    if (!trimmedContent && !summaryBlock) {
      Alert.alert('내용을 입력해주세요.');
      return;
    }

    const careMetricsPayload = Object.entries(selectedMetrics).reduce((acc, [key, option]) => {
      if (option) {
        acc[key as CareMetricKey] = option.id;
      }
      return acc;
    }, {} as CareMetricSelections);
    const hasCareMetrics = Object.keys(careMetricsPayload).length > 0;

    const quickNotesPayload = selectedQuickNotes.length > 0 ? selectedQuickNotes : null;

    const statsPayload = careStats
      .map((stat, index) => {
        const label = stat.label.trim();
        const value = stat.value.trim();
        const unit = stat.unit?.trim() || null;
        if (!label && !value) {
          return null;
        }
        return {
          id: stat.id,
          label: label || `항목${index + 1}`,
          unit,
          value,
        };
      })
      .filter((stat): stat is { id: string; label: string; unit: string | null; value: string } => Boolean(stat));

    let finalContent = trimmedContent;
    if (summaryBlock && !trimmedContent.includes(summaryBlock)) {
      finalContent = trimmedContent ? `${trimmedContent}\n\n${summaryBlock}` : summaryBlock;
    }

    setSaving(true);
    try {
      const entry = isEditing && editingEntryId
        ? await updateDiaryEntry.execute({
            entryId: editingEntryId,
            userId: user.id,
            changes: {
              title: title.trim(),
              content: finalContent,
              photoUri: photoUri ?? null,
              location,
              careMetrics: hasCareMetrics ? careMetricsPayload : null,
              careQuickNotes: quickNotesPayload,
              careSummary: summaryBlock || null,
              careStats: statsPayload.length > 0 ? statsPayload : null,
              careScore: careScore ?? null,
            },
          })
        : await createDiaryEntry.execute({
            userId: user.id,
            title: title.trim(),
            content: finalContent,
            photoUri: photoUri ?? null,
            location,
            careMetrics: hasCareMetrics ? careMetricsPayload : null,
            careQuickNotes: quickNotesPayload,
            careSummary: summaryBlock || null,
            careStats: statsPayload.length > 0 ? statsPayload : null,
            careScore: careScore ?? null,
          });

      navigation.replace('EntryDetail', { entryId: entry.id });
    } catch (err) {
      const message = err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.';
      Alert.alert('일기를 저장하지 못했습니다.', message);
    } finally {
      setSaving(false);
    }
  }, [
    user,
    photoUri,
    content,
    careSummary,
    selectedMetrics,
    selectedQuickNotes,
    careStats,
    careScore,
    createDiaryEntry,
    navigation,
    location,
    title,
    isEditing,
    editingEntryId,
    updateDiaryEntry,
    entryLoading,
  ]);

  useLayoutEffect(() => {
    const buttonLabel = saving ? '저장중...' : '저장';
    navigation.setOptions({
      title: isEditing ? '일기 수정' : '새 일기 작성',
      headerRight: () => (
        <TouchableOpacity
          onPress={handleSave}
          disabled={saving}
          style={[styles.headerSaveButton, saving && styles.headerButtonDisabled]}
        >
          <Text
            style={[
              styles.headerSaveButtonText,
              saving && styles.headerSaveButtonTextDisabled,
            ]}
          >
            {buttonLabel}
          </Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, handleSave, saving, isEditing]);

  if (isEditing && entryLoading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>기존 일기를 불러오는 중입니다...</Text>
      </View>
    );
  }

  if (isEditing && !entry && !entryLoading) {
    return (
      <View style={styles.loaderContainer}>
        <Text style={styles.loaderText}>일기를 불러오지 못했습니다.</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.container}>
        <ScrollView
          style={styles.editorScroll}
          contentContainerStyle={styles.editorContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.sectionTitle, styles.sectionTitleFirst]}>사진 추가</Text>
          <View style={styles.photoSection}>
            <View style={styles.photoCard}>
              <View style={styles.photoPreviewWrapper}>
                {photoUri ? (
                  <>
                    <Image source={{ uri: photoUri }} style={styles.photoPreviewImage} />
                    <View style={styles.photoOverlay}>
                      <Text style={styles.photoOverlayText}>오늘의 돌봄 순간</Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Text style={styles.photoPlaceholderTitle}>반려동물의 오늘을 사진으로 남겨보세요</Text>
                    <Text style={styles.photoPlaceholderSubtitle}>사진은 타임라인과 캘린더에서 하루를 떠올리는 단서가 돼요.</Text>
                  </View>
                )}
              </View>
              <View style={styles.photoActionColumn}>
                <TouchableOpacity style={styles.photoActionButton} onPress={captureImage}>
                  <Text style={styles.photoActionEmoji}>📷</Text>
                  <Text style={styles.photoActionLabel}>즉시 촬영</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.photoActionButton} onPress={pickImage}>
                  <Text style={styles.photoActionEmoji}>🖼</Text>
                  <Text style={styles.photoActionLabel}>앨범에서</Text>
                </TouchableOpacity>
              </View>
            </View>
            <Text style={styles.photoHint}>최근 7일의 사진은 건강 추이와 함께 타임라인 상단 갤러리에도 표시됩니다.</Text>
          </View>

          <Text style={styles.sectionTitle}>반려동물 컨디션</Text>
          <View style={styles.careSection}>
            {CARE_METRICS.map((metric) => {
              const selected = selectedMetrics[metric.key];
              return (
                <View key={metric.key} style={styles.metricCard}>
                  <View style={styles.metricHeader}>
                    <Text style={styles.metricTitle}>{metric.label}</Text>
                    {selected ? (
                      <Text style={styles.metricSelectedLabel}>{selected.label}</Text>
                    ) : (
                      <Text style={styles.metricPlaceholder}>선택해주세요</Text>
                    )}
                  </View>
                  <View style={styles.metricOptionsRow}>
                    {metric.options.map((option) => {
                      const isSelected = selected?.id === option.id;
                      return (
                        <TouchableOpacity
                          key={option.id}
                          style={[styles.metricOptionButton, isSelected && styles.metricOptionSelected]}
                          onPress={() => toggleMetricOption(metric.key, option)}
                        >
                          <Text style={styles.metricOptionEmoji}>{option.emoji}</Text>
                          <Text style={[styles.metricOptionLabel, isSelected && styles.metricOptionLabelSelected]}>
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>돌봄 메모</Text>
          <View style={styles.quickNoteContainer}>
            {QUICK_NOTES.map((note) => {
              const isActive = selectedQuickNotes.includes(note.id);
              return (
                <TouchableOpacity
                  key={note.id}
                  style={[styles.quickNoteChip, isActive && styles.quickNoteChipActive]}
                  onPress={() => toggleQuickNote(note.id)}
                >
                  <Text style={styles.quickNoteEmoji}>{note.emoji}</Text>
                  <Text style={[styles.quickNoteLabel, isActive && styles.quickNoteLabelActive]}>{note.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <Text style={styles.summaryTitle}>자동 요약 & 기록</Text>
              <TouchableOpacity
                style={[styles.summaryActionButton, !careSummary && styles.summaryActionButtonDisabled]}
                onPress={handleApplySummary}
                disabled={!careSummary}
              >
                <Text
                  style={[
                    styles.summaryActionButtonText,
                    !careSummary && styles.summaryActionButtonTextDisabled,
                  ]}
                >
                  내용에 추가
                </Text>
              </TouchableOpacity>
            </View>
            {typeof careScore === 'number' ? (
              <View style={styles.careScoreSummary}>
                <View style={styles.careScoreBadge}>
                  <Text style={styles.careScoreBadgeText}>{careScore}점</Text>
                </View>
                <View style={styles.careScoreBar}>
                  <View style={[styles.careScoreBarFill, { width: `${Math.min(Math.max(careScore, 0), 100)}%` }]} />
                </View>
              </View>
            ) : (
              <Text style={styles.careScoreHint}>컨디션 이모티콘을 선택하면 자동으로 점수가 계산됩니다.</Text>
            )}

            <View style={styles.careStatsSection}>
              {careStats.map((stat, index) => (
                <View key={stat.id} style={styles.careStatRow}>
                  <TextInput
                    style={styles.careStatLabelInput}
                    value={stat.label}
                    onChangeText={(text) => handleChangeStatLabel(stat.id, text)}
                    placeholder="항목"
                  />
                  <TextInput
                    style={styles.careStatValueInput}
                    value={stat.value}
                    onChangeText={(text) => handleChangeStatValue(stat.id, text)}
                    keyboardType="numeric"
                    placeholder="0"
                  />
                  <TextInput
                    style={styles.careStatUnitInput}
                    value={stat.unit}
                    onChangeText={(text) => handleChangeStatUnit(stat.id, text)}
                    placeholder="단위"
                  />
                  <TouchableOpacity
                    style={[styles.careStatRemoveButton, careStats.length <= 1 && styles.careStatRemoveButtonDisabled]}
                    onPress={() => handleRemoveCareStat(stat.id)}
                    disabled={careStats.length <= 1}
                  >
                    <Text style={styles.careStatRemoveText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <TouchableOpacity style={styles.addStatButton} onPress={handleAddCareStat}>
                <Text style={styles.addStatButtonText}>+ 항목 추가</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.summaryPreviewBox}>
              <Text style={styles.summaryPreviewTitle}>생성된 요약</Text>
              <Text style={careSummary ? styles.summaryBody : styles.summaryBodyEmpty}>
                {careSummary ? careSummary : '선택한 항목과 수치를 입력하면 자동으로 문장이 생성됩니다.'}
              </Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>제목</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="일기의 제목을 입력하세요"
          />

          <View style={styles.contentSection}>
            <Text style={styles.sectionTitle}>내용</Text>
            <View style={styles.textAreaContainer}>
              <TextInput
                style={styles.textArea}
                value={content}
                onChangeText={setContent}
                placeholder={'돌봄 상황을 자유롭게 기록해보세요.\n예) 컨디션 변화, 투약 기록, 보호자 메모 등'}
                multiline
                textAlignVertical="top"
              />
            </View>
          </View>

          <Text style={styles.sectionTitle}>위치</Text>
          <View style={styles.locationRow}>
            <Text style={styles.locationValue}>
              {location ? location : '자동으로 위치를 가져오는 중...'}
            </Text>
            <TouchableOpacity style={styles.locationRefresh} onPress={requestLocation} disabled={requestingLocation}>
              {requestingLocation ? (
                <ActivityIndicator size="small" />
              ) : (
                <Text style={styles.locationRefreshText}>재요청</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loaderText: {
    marginTop: 8,
    color: '#4b5563',
    fontSize: 14,
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  editorScroll: {
    flex: 1,
  },
  editorContent: {
    paddingBottom: 28,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginTop: 16,
    marginBottom: 8,
  },
  sectionTitleFirst: {
    marginTop: 0,
  },
  contentSection: {
    flex: 1,
    marginTop: 8,
    marginBottom: 16,
  },
  photoSection: {
    marginBottom: 20,
  },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 12,
    gap: 12,
  },
  photoPreviewWrapper: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
    minHeight: 140,
    aspectRatio: 4 / 3,
    position: 'relative',
  },
  photoPreviewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  photoOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(17, 24, 39, 0.55)',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  photoOverlayText: {
    color: '#f9fafb',
    fontSize: 12,
    fontWeight: '600',
  },
  photoPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  photoPlaceholderTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
  },
  photoPlaceholderSubtitle: {
    marginTop: 6,
    fontSize: 13,
    color: '#6b7280',
    textAlign: 'center',
  },
  photoActionColumn: {
    width: 112,
    justifyContent: 'space-between',
    gap: 8,
  },
  photoActionButton: {
    flex: 1,
    backgroundColor: '#eef2ff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#c7d2fe',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
  },
  photoActionEmoji: {
    fontSize: 18,
  },
  photoActionLabel: {
    marginTop: 6,
    color: '#1d4ed8',
    fontWeight: '600',
    fontSize: 13,
  },
  photoHint: {
    marginTop: 10,
    fontSize: 12,
    color: '#6b7280',
  },
  careSection: {
    gap: 12,
    marginBottom: 12,
  },
  metricCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  metricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  metricTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  metricSelectedLabel: {
    fontSize: 13,
    color: '#2563eb',
    fontWeight: '600',
  },
  metricPlaceholder: {
    fontSize: 13,
    color: '#9ca3af',
  },
  metricOptionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricOptionButton: {
    flex: 1,
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  metricOptionSelected: {
    backgroundColor: '#dbeafe',
    borderColor: '#2563eb',
  },
  metricOptionEmoji: {
    fontSize: 20,
    marginBottom: 4,
  },
  metricOptionLabel: {
    fontSize: 13,
    color: '#4b5563',
    fontWeight: '500',
  },
  metricOptionLabelSelected: {
    color: '#1d4ed8',
  },
  quickNoteContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  quickNoteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#ffffff',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  quickNoteChipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#1d4ed8',
  },
  quickNoteEmoji: {
    fontSize: 16,
    marginRight: 6,
  },
  quickNoteLabel: {
    fontSize: 13,
    color: '#374151',
    fontWeight: '500',
  },
  quickNoteLabelActive: {
    color: '#ffffff',
  },
  summaryCard: {
    backgroundColor: '#f9fafb',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 14,
    marginBottom: 12,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  summaryTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  careScoreSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  careScoreBadge: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  careScoreBadgeText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  careScoreBar: {
    flex: 1,
    height: 10,
    borderRadius: 999,
    backgroundColor: '#e2e8f0',
    overflow: 'hidden',
  },
  careScoreBarFill: {
    height: '100%',
    backgroundColor: '#60a5fa',
  },
  careScoreHint: {
    marginTop: 12,
    fontSize: 12,
    color: '#6b7280',
  },
  careStatsSection: {
    marginTop: 16,
    gap: 10,
  },
  careStatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  careStatLabelInput: {
    flex: 0.8,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#111827',
  },
  careStatValueInput: {
    flex: 0.6,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#111827',
  },
  careStatUnitInput: {
    flex: 0.5,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#111827',
  },
  careStatRemoveButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  careStatRemoveButtonDisabled: {
    opacity: 0.4,
  },
  careStatRemoveText: {
    color: '#b91c1c',
    fontWeight: '700',
  },
  addStatButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#c7d2fe',
    backgroundColor: '#eef2ff',
  },
  addStatButtonText: {
    color: '#4338ca',
    fontSize: 13,
    fontWeight: '600',
  },
  summaryBody: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
  },
  summaryBodyEmpty: {
    fontSize: 14,
    color: '#9ca3af',
    lineHeight: 20,
  },
  summaryActionButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#2563eb',
  },
  summaryActionButtonDisabled: {
    backgroundColor: '#e5e7eb',
  },
  summaryActionButtonText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 13,
  },
  summaryActionButtonTextDisabled: {
    color: '#9ca3af',
  },
  summaryPreviewBox: {
    marginTop: 16,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  summaryPreviewTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6b7280',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111827',
  },
  textAreaContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingHorizontal: 14,
    paddingVertical: 12,
    flex: 1,
    minHeight: 140,
  },
  textArea: {
    flex: 1,
    fontSize: 16,
    color: '#111827',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
  },
  locationValue: {
    color: '#4b5563',
    flex: 1,
    marginRight: 12,
  },
  locationRefresh: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#2563eb',
    borderRadius: 8,
  },
  locationRefreshText: {
    color: '#ffffff',
    fontWeight: '600',
  },
  headerSaveButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#2563eb',
  },
  headerButtonDisabled: {
    opacity: 0.6,
  },
  headerSaveButtonText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 14,
  },
  headerSaveButtonTextDisabled: {
    color: '#dbeafe',
  },
});

export default EntryEditorScreen;
