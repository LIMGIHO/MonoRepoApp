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
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { isDevice } from 'expo-device';
import useAuth from '../hooks/useAuth';
import useAppContext from '../hooks/useAppContext';
import { RootStackParamList } from '../navigation/types';

type Coordinates = {
  latitude: number;
  longitude: number;
};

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

const EntryEditorScreen: React.FC = () => {
  const navigation = useNavigation<Navigation>();
  const { user } = useAuth();
  const {
    useCases: { createDiaryEntry },
  } = useAppContext();

  const templatePrompts = useMemo<string[]>(
    () => [
      '오늘의 사진은 어떤 순간인가요?',
      '그 순간에 느낀 감정은 무엇인가요?',
      '앞으로 기억하고 싶은 메시지를 남겨보세요.',
    ],
    []
  );

  const [title, setTitle] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [requestingLocation, setRequestingLocation] = useState<boolean>(false);

  const applyExifLocation = useCallback((asset: ImagePicker.ImagePickerAsset) => {
    const coordinates = extractCoordinatesFromExif(asset.exif);
    if (coordinates) {
      setLocation(`${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`);
    }
  }, []);

  useEffect(() => {
    const now = new Date();
    setTitle(now.toLocaleString('ko-KR', { month: 'long', day: 'numeric' }) + '의 기록');
  }, [applyExifLocation]);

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
    void requestLocation();
  }, [requestLocation]);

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
    // if (!isDevice) {
    //   Alert.alert('카메라 사용 불가', '시뮬레이터/에뮬레이터에서는 카메라를 사용할 수 없습니다.');
    //   return;
    // }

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

    if (!photoUri) {
      Alert.alert('사진을 추가해주세요.');
      return;
    }

    if (!content.trim()) {
      Alert.alert('내용을 입력해주세요.');
      return;
    }

    setSaving(true);
    try {
      const entry = await createDiaryEntry.execute({
        userId: user.id,
        title: title.trim(),
        content: content.trim(),
        photoUri,
        location,
      });

      navigation.replace('EntryDetail', { entryId: entry.id });
    } catch (err) {
      const message = err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.';
      Alert.alert('일기를 저장하지 못했습니다.', message);
    } finally {
      setSaving(false);
    }
  }, [user, photoUri, content, createDiaryEntry, navigation, location, title]);

  useLayoutEffect(() => {
    navigation.setOptions({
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
            {saving ? '저장중...' : '저장'}
          </Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, handleSave, saving]);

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
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.photoPreview} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Text style={styles.photoPlaceholderText}>사진을 선택하거나 촬영하세요</Text>
              </View>
            )}
            <View style={styles.photoActions}>
              <TouchableOpacity style={styles.actionButton} onPress={captureImage}>
                <Text style={styles.actionButtonText}>카메라</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={pickImage}>
                <Text style={styles.actionButtonText}>앨범</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.sectionTitle}>일기 템플릿</Text>
          <View style={styles.promptContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.promptChips}
              keyboardShouldPersistTaps="handled"
            >
              {templatePrompts.map((prompt) => (
                <View key={prompt} style={styles.promptChip}>
                  <Text style={styles.promptChipText}>{prompt}</Text>
                </View>
              ))}
            </ScrollView>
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
                placeholder={`예) ${templatePrompts[0]}\n${templatePrompts[1]}\n${templatePrompts[2]}`}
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
    backgroundColor: '#f3f4f6',
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
  },
  photoPlaceholder: {
    height: 160,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPlaceholderText: {
    color: '#6b7280',
  },
  photoPreview: {
    height: 160,
    borderRadius: 12,
  },
  photoActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  promptContainer: {
    backgroundColor: '#eef2ff',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  actionButton: {
    flex: 1,
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    borderRadius: 10,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  actionButtonText: {
    color: '#ffffff',
    fontWeight: '600',
  },
  promptChips: {
    paddingVertical: 0,
  },
  promptChip: {
    backgroundColor: '#eef2ff',
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginRight: 8,
  },
  promptChipText: {
    color: '#312e81',
    fontSize: 13,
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
