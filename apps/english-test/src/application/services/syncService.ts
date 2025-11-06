// import { api } from '@application/api';
// import { WordData } from '@application/api/types';
// import { storage } from '@shared/utils/storage';
// import { localCalendar } from '@shared/utils/localCalendar';

// interface SyncMetadata {
//   calendarVersion: string;
//   lastSyncAt: string;
//   lastSyncSuccess: boolean;
// }

// interface DeltaResponse {
//   upserts: WordData[];
//   deletes: string[]; // 삭제할 날짜들
//   newVersion: string;
// }

// /**
//  * 델타 동기화 서비스
//  * 서버와 로컬 데이터 간의 차이점을 동기화합니다
//  */
// export class SyncService {
//   private static instance: SyncService;
//   private syncInProgress = false;

//   private constructor() {}

//   static getInstance(): SyncService {
//     if (!SyncService.instance) {
//       SyncService.instance = new SyncService();
//     }
//     return SyncService.instance;
//   }

//   /**
//    * 동기화 메타데이터를 가져옵니다
//    */
//   private async getSyncMetadata(): Promise<SyncMetadata | null> {
//     try {
//       return await storage.get<SyncMetadata>('syncMetadata');
//     } catch (error) {
//       console.error('Failed to get sync metadata:', error);
//       return null;
//     }
//   }

//   /**
//    * 동기화 메타데이터를 저장합니다
//    */
//   private async setSyncMetadata(metadata: SyncMetadata): Promise<void> {
//     try {
//       await storage.set('syncMetadata', metadata);
//     } catch (error) {
//       console.error('Failed to set sync metadata:', error);
//     }
//   }

//   /**
//    * 서버 버전을 확인합니다
//    */
//   async checkServerVersion(): Promise<string | null> {
//     try {
//       // TODO: 실제 API 엔드포인트 구현 필요
//       // const response = await api.get('/meta/version');
//       // return response.calendarVersion;
      
//       // 현재는 모의 구현
//       return 'v2025.1.0';
//     } catch (error) {
//       console.error('Failed to check server version:', error);
//       return null;
//     }
//   }

//   /**
//    * 델타 데이터를 가져옵니다
//    */
//   private async fetchDelta(fromVersion: string, toVersion: string): Promise<DeltaResponse | null> {
//     try {
//       // TODO: 실제 API 엔드포인트 구현 필요
//       // const response = await api.get('/meta/delta', { from: fromVersion, to: toVersion });
//       // return response;

//       // 현재는 모의 구현
//       console.log(`Fetching delta from ${fromVersion} to ${toVersion}`);
      
//       // 실제 구현에서는 서버에서 변경된 데이터를 받아옴
//       return {
//         upserts: [], // 새로 추가되거나 수정된 단어들
//         deletes: [], // 삭제된 날짜들
//         newVersion: toVersion,
//       };
//     } catch (error) {
//       console.error('Failed to fetch delta:', error);
//       return null;
//     }
//   }

//   /**
//    * 델타를 로컬에 적용합니다
//    */
//   private async applyDelta(delta: DeltaResponse): Promise<boolean> {
//     try {
//       // 현재 로컬 캘린더는 JSON 파일 기반이므로 실제 적용은 제한적
//       // 실제 구현에서는 SQLite나 다른 방법으로 동적 업데이트 가능
      
//       console.log(`Applying delta: ${delta.upserts.length} upserts, ${delta.deletes.length} deletes`);
      
//       // TODO: 실제 로컬 데이터 업데이트 로직
//       // 1. delta.upserts를 로컬 저장소에 추가/업데이트
//       // 2. delta.deletes에 해당하는 데이터를 로컬에서 삭제
//       // 3. localCalendar.reload() 호출하여 메모리 갱신
      
//       return true;
//     } catch (error) {
//       console.error('Failed to apply delta:', error);
//       return false;
//     }
//   }

//   /**
//    * 동기화를 수행합니다
//    */
//   async performSync(force: boolean = false): Promise<{
//     success: boolean;
//     message: string;
//     hasUpdates?: boolean;
//   }> {
//     if (this.syncInProgress) {
//       return {
//         success: false,
//         message: '이미 동기화가 진행 중입니다.',
//       };
//     }

//     this.syncInProgress = true;

//     try {
//       const metadata = await this.getSyncMetadata();
//       const serverVersion = await this.checkServerVersion();

//       if (!serverVersion) {
//         return {
//           success: false,
//           message: '서버 버전을 확인할 수 없습니다.',
//         };
//       }

//       // 첫 동기화이거나 강제 동기화인 경우
//       if (!metadata || force) {
//         await this.setSyncMetadata({
//           calendarVersion: serverVersion,
//           lastSyncAt: new Date().toISOString(),
//           lastSyncSuccess: true,
//         });

//         return {
//           success: true,
//           message: '초기 동기화가 완료되었습니다.',
//           hasUpdates: false,
//         };
//       }

//       // 버전이 같으면 동기화 불필요
//       if (metadata.calendarVersion === serverVersion) {
//         return {
//           success: true,
//           message: '이미 최신 버전입니다.',
//           hasUpdates: false,
//         };
//       }

//       // 델타 동기화 수행
//       const delta = await this.fetchDelta(metadata.calendarVersion, serverVersion);
      
//       if (!delta) {
//         return {
//           success: false,
//           message: '델타 데이터를 가져올 수 없습니다.',
//         };
//       }

//       const applySuccess = await this.applyDelta(delta);

//       if (!applySuccess) {
//         return {
//           success: false,
//           message: '델타 적용 중 오류가 발생했습니다.',
//         };
//       }

//       // 메타데이터 업데이트
//       await this.setSyncMetadata({
//         calendarVersion: serverVersion,
//         lastSyncAt: new Date().toISOString(),
//         lastSyncSuccess: true,
//       });

//       const hasUpdates = delta.upserts.length > 0 || delta.deletes.length > 0;

//       return {
//         success: true,
//         message: hasUpdates 
//           ? `${delta.upserts.length + delta.deletes.length}개 항목이 업데이트되었습니다.`
//           : '동기화가 완료되었습니다.',
//         hasUpdates,
//       };

//     } catch (error) {
//       console.error('Sync failed:', error);
      
//       // 실패한 동기화 기록
//       const metadata = await this.getSyncMetadata();
//       if (metadata) {
//         await this.setSyncMetadata({
//           ...metadata,
//           lastSyncAt: new Date().toISOString(),
//           lastSyncSuccess: false,
//         });
//       }

//       return {
//         success: false,
//         message: '동기화 중 오류가 발생했습니다.',
//       };
//     } finally {
//       this.syncInProgress = false;
//     }
//   }

//   /**
//    * 자동 동기화를 수행합니다 (백그라운드)
//    */
//   async performBackgroundSync(): Promise<void> {
//     try {
//       const metadata = await this.getSyncMetadata();
      
//       // 마지막 동기화로부터 1시간이 지나지 않았으면 스킵
//       if (metadata?.lastSyncAt) {
//         const lastSync = new Date(metadata.lastSyncAt);
//         const now = new Date();
//         const hoursSinceLastSync = (now.getTime() - lastSync.getTime()) / (1000 * 60 * 60);
        
//         if (hoursSinceLastSync < 1) {
//           console.log('Background sync skipped: too recent');
//           return;
//         }
//       }

//       console.log('Performing background sync...');
//       const result = await this.performSync();
      
//       if (result.success && result.hasUpdates) {
//         console.log('Background sync completed with updates');
//         // TODO: 필요시 앱 상태 갱신 알림
//       }
//     } catch (error) {
//       console.error('Background sync failed:', error);
//     }
//   }

//   /**
//    * 동기화 상태를 확인합니다
//    */
//   async getSyncStatus(): Promise<{
//     lastSyncAt: string | null;
//     lastSyncSuccess: boolean;
//     currentVersion: string | null;
//     syncInProgress: boolean;
//   }> {
//     const metadata = await this.getSyncMetadata();
    
//     return {
//       lastSyncAt: metadata?.lastSyncAt || null,
//       lastSyncSuccess: metadata?.lastSyncSuccess ?? true,
//       currentVersion: metadata?.calendarVersion || null,
//       syncInProgress: this.syncInProgress,
//     };
//   }

//   /**
//    * 동기화 메타데이터를 초기화합니다
//    */
//   async resetSync(): Promise<void> {
//     try {
//       await storage.remove('syncMetadata');
//       console.log('Sync metadata reset');
//     } catch (error) {
//       console.error('Failed to reset sync metadata:', error);
//     }
//   }
// }

// // 싱글톤 인스턴스 export
// export const syncService = SyncService.getInstance();
