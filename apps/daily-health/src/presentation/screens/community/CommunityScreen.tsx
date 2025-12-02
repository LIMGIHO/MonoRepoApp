import React, { useMemo, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useProgramContext } from '../../../application/contexts/ProgramContext';
import SwipeableTabContainer from '../../components/SwipeableTabContainer';
import { communityStyles as styles } from './communityStyles';
import { CommunityFeedProvider } from '../../../application/contexts/CommunityFeedContext';
import { CommunityFeed } from './components/CommunityFeed';
import { CreatePostModal } from './components/CreatePostModal';

export const CommunityScreen: React.FC = () => {
  return (
    <CommunityFeedProvider>
      <CommunityScreenContent />
    </CommunityFeedProvider>
  );
};

const CommunityScreenContent: React.FC = () => {
  const { programs } = useProgramContext();
  const navigation = useNavigation();
  const resolveTabNavigation = (nav: any) => {
    let cursor = nav;
    for (let i = 0; i < 3; i += 1) {
      const routeNames = cursor?.getState?.()?.routeNames;
      if (Array.isArray(routeNames) && routeNames.includes('Home')) {
        return cursor;
      }
      cursor = cursor?.getParent?.();
    }
    return nav;
  };
  const tabNavigation = resolveTabNavigation(navigation as any);
  const [createPostVisible, setCreatePostVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const programOptions = useMemo(
    () =>
      programs
        .filter((program) => program.name !== '5x5 베이식 프로그램')
        .map((program) => ({ label: program.name, value: program.id, program })),
    [programs]
  );

  return (
    <SwipeableTabContainer currentTab="Community" navigation={tabNavigation}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.container}>
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 }}>
            <Text style={{ color: '#E5E7EB', fontSize: 18, fontWeight: '700', marginBottom: 8 }}>커뮤니티</Text>
            <TextInput
              placeholder="작성자나 내용을 검색하세요"
              placeholderTextColor="#6B7280"
              style={[styles.input, { backgroundColor: '#0B1220' }]}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>

          <CommunityFeed searchQuery={searchQuery} />

          <View style={styles.fabContainer}>
            <Pressable
              style={styles.fabButton}
              onPress={() => setCreatePostVisible(true)}
            >
              <Text style={styles.fabIcon}>+</Text>
            </Pressable>
          </View>

          {/* Create Post Modal */}
          <Modal
            visible={createPostVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setCreatePostVisible(false)}
          >
            <View style={styles.publishOverlay}>
              <Pressable style={styles.publishBackdrop} onPress={() => setCreatePostVisible(false)} />
              <View style={styles.publishCard}>
                <CreatePostModal
                  programOptions={programOptions}
                  onClose={() => setCreatePostVisible(false)}
                  onSuccess={() => setCreatePostVisible(false)}
                />
              </View>
            </View>
          </Modal>

        </View>
      </SafeAreaView>
    </SwipeableTabContainer>
  );
};
