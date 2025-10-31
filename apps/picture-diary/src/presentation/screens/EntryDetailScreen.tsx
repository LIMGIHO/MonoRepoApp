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
import useDiaryEntry from '../hooks/useDiaryEntry';
import useAppContext from '../hooks/useAppContext';
import { RootStackParamList } from '../navigation/types';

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
  const { entry, loading } = useDiaryEntry(entryId);
  const {
    useCases: { deleteDiaryEntry },
  } = useAppContext();
  const [deleting, setDeleting] = useState(false);
  const [address, setAddress] = useState<string | null>(null);
  const [addressLoading, setAddressLoading] = useState(false);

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
            <TouchableOpacity
              style={styles.headerButton}
              onPress={handleDelete}
              disabled={deleting}
            >
              <Text style={[styles.headerButtonText, deleting && styles.headerButtonDisabled]}>삭제</Text>
            </TouchableOpacity>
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
      {entry.photoUri ? <Image source={{ uri: entry.photoUri }} style={styles.heroImage} /> : null}
      <View style={styles.titleSection}>
        <Text style={styles.titleText}>{entry.title || '제목 없음'}</Text>
      </View>
      <View style={styles.metaSection}>
        <Text style={styles.metaLabel}>기록 시각</Text>
        <Text style={styles.metaValue}>{formatDateTime(entry.createdAt)}</Text>
      </View>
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
  heroImage: {
    width: '100%',
    height: 280,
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
