import React, { useMemo, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { useProgramContext } from '../../../application/contexts/ProgramContext';
import { useProgramSharingContext } from '../../../application/contexts/ProgramSharingContext';
import { communityStyles as styles } from './communityStyles';
import { ProgramPublishSection } from './components/ProgramPublishSection';
import { MyPublishedList } from './components/MyPublishedList';
import { ProgramDiscoverySection } from './components/ProgramDiscoverySection';

export const CommunityScreen: React.FC = () => {
  const { programs } = useProgramContext();
  const {
    featured,
    myPublished,
    loading,
    discoveryFilter,
    setDiscoveryFilter,
    publishProgram,
    downloadProgram,
    refresh,
  } = useProgramSharingContext();
  const [publishVisible, setPublishVisible] = useState(false);

  const programOptions = useMemo(
    () =>
      programs
        .filter((program) => program.name !== '5x5 베이식 프로그램')
        .map((program) => ({ label: program.name, value: program.id })),
    [programs]
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 120 }]}>
          <ProgramDiscoverySection
            featured={featured}
            loading={loading}
            query={discoveryFilter.query ?? ''}
            difficulty={discoveryFilter.difficulty === 'all' ? undefined : discoveryFilter.difficulty}
            onChangeQuery={(text) =>
              setDiscoveryFilter((prev) => ({
                ...prev,
                query: text.length === 0 ? undefined : text,
              }))
            }
            onToggleDifficulty={(value) =>
              setDiscoveryFilter((prev) => ({
                ...prev,
                difficulty: prev.difficulty === value ? undefined : value,
              }))
            }
            onRefresh={refresh}
            onDownload={downloadProgram}
          />
          <MyPublishedList myPublished={myPublished} />
        </ScrollView>
        <View style={styles.fabContainer}>
          <Pressable style={styles.fabButton} onPress={() => setPublishVisible(true)}>
            <Text style={styles.fabIcon}>+</Text>
          </Pressable>
        </View>

        {/* Publish Modal */}
        <Modal
          visible={publishVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setPublishVisible(false)}
        >
          <View style={styles.publishOverlay}>
            <Pressable style={styles.publishBackdrop} onPress={() => setPublishVisible(false)} />
            <View style={styles.publishCard}>
              <ProgramPublishSection
                variant="modal"
                programOptions={programOptions}
                onClose={() => setPublishVisible(false)}
                onPublish={async (payload) => {
                  await publishProgram(payload);
                  setPublishVisible(false);
                }}
              />
            </View>
          </View>
        </Modal>

      </View>
    </SafeAreaView>
  );
};
