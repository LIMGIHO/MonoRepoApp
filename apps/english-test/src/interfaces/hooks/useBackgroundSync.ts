// import { useEffect, useRef } from 'react';
// import { AppState, AppStateStatus } from 'react-native';
// // import { syncService } from '@application/services/syncService';

// /**
//  * 백그라운드 동기화를 관리하는 커스텀 훅
//  * 앱이 포그라운드로 돌아올 때 자동으로 동기화를 시도합니다
//  */
// export const useBackgroundSync = (enabled: boolean = true) => {
//   const appState = useRef(AppState.currentState);
//   const lastSyncAttempt = useRef<number>(0);

//   useEffect(() => {
//     if (!enabled) {
//       return;
//     }

//     const handleAppStateChange = async (nextAppState: AppStateStatus) => {
//       const now = Date.now();
      
//       // 백그라운드에서 포그라운드로 돌아올 때
//       if (
//         appState.current.match(/inactive|background/) &&
//         nextAppState === 'active'
//       ) {
//         // 마지막 동기화 시도로부터 5분이 지났을 때만 시도
//         if (now - lastSyncAttempt.current > 5 * 60 * 1000) {
//           console.log('App became active, attempting background sync...');
//           lastSyncAttempt.current = now;
          
//           try {
//             await syncService.performBackgroundSync();
//           } catch (error) {
//             console.error('Background sync failed:', error);
//           }
//         }
//       }

//       appState.current = nextAppState;
//     };

//     // 앱 상태 변경 리스너 등록
//     const subscription = AppState.addEventListener('change', handleAppStateChange);

//     // 초기 동기화 (앱 시작 시)
//     const performInitialSync = async () => {
//       try {
//         console.log('Performing initial background sync...');
//         await syncService.performBackgroundSync();
//       } catch (error) {
//         console.error('Initial background sync failed:', error);
//       }
//     };

//     // 앱 시작 후 2초 뒤에 초기 동기화 수행
//     const initialSyncTimeout = setTimeout(performInitialSync, 2000);

//     return () => {
//       subscription?.remove();
//       clearTimeout(initialSyncTimeout);
//     };
//   }, [enabled]);

//   return {
//     // 필요시 수동 동기화 함수를 반환할 수 있음
//     performManualSync: () => syncService.performSync(true),
//     getSyncStatus: () => syncService.getSyncStatus(),
//   };
// };
