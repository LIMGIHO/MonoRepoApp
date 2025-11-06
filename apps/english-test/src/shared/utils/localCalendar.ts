// import { WordData } from '@application/api/types';
// import { isValidDateString, getDateRange } from './date';

// /**
//  * 로컬 캘린더 데이터 관리 클래스
//  * 내장된 단어 데이터를 관리하고 폴백 기능을 제공합니다
//  */
// class LocalCalendar {
//   private wordsMap: Map<string, WordData>;

//   constructor() {
//     this.wordsMap = new Map();
//     this.loadLocalData();
//   }

//   /**
//    * 로컬 JSON 데이터를 메모리에 로드합니다
//    */
//   private loadLocalData(): void {
//     try {
//       (localWordsData as WordData[]).forEach(word => {
//         if (isValidDateString(word.date)) {
//           this.wordsMap.set(word.date, word);
//         }
//       });
//       console.log(`Loaded ${this.wordsMap.size} words from local calendar`);
//     } catch (error) {
//       console.error('Failed to load local calendar data:', error);
//     }
//   }

//   /**
//    * 특정 날짜의 단어를 조회합니다
//    */
//   getLocalWord(date: string): WordData | null {
//     if (!isValidDateString(date)) {
//       console.warn(`Invalid date format: ${date}`);
//       return null;
//     }

//     return this.wordsMap.get(date) || null;
//   }

//   /**
//    * 날짜 범위의 단어들을 조회합니다
//    */
//   getLocalRange(startDate: string, endDate: string): WordData[] {
//     if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
//       console.warn(`Invalid date format: ${startDate} - ${endDate}`);
//       return [];
//     }

//     if (startDate > endDate) {
//       console.warn(`Invalid date range: start (${startDate}) is after end (${endDate})`);
//       return [];
//     }

//     const dates = getDateRange(startDate, endDate);
//     const words: WordData[] = [];

//     dates.forEach(date => {
//       const word = this.wordsMap.get(date);
//       if (word) {
//         words.push(word);
//       }
//     });

//     return words.sort((a, b) => a.date.localeCompare(b.date));
//   }

//   /**
//    * 여러 날짜의 단어들을 조회합니다
//    */
//   getLocalBulk(dates: string[]): WordData[] {
//     const words: WordData[] = [];

//     dates.forEach(date => {
//       if (isValidDateString(date)) {
//         const word = this.wordsMap.get(date);
//         if (word) {
//           words.push(word);
//         }
//       }
//     });

//     // 중복 제거 및 날짜순 정렬
//     const uniqueWords = Array.from(
//       new Map(words.map(word => [word.date, word])).values()
//     );

//     return uniqueWords.sort((a, b) => a.date.localeCompare(b.date));
//   }

//   /**
//    * 사용 가능한 날짜 범위를 반환합니다
//    */
//   getAvailableDateRange(): { start: string; end: string } | null {
//     const dates = Array.from(this.wordsMap.keys()).sort();
    
//     if (dates.length === 0) {
//       return null;
//     }

//     return {
//       start: dates[0],
//       end: dates[dates.length - 1],
//     };
//   }

//   /**
//    * 로컬에서 사용 가능한 단어 개수를 반환합니다
//    */
//   getTotalWordsCount(): number {
//     return this.wordsMap.size;
//   }

//   /**
//    * 특정 날짜의 단어가 로컬에 존재하는지 확인합니다
//    */
//   hasLocalWord(date: string): boolean {
//     return isValidDateString(date) && this.wordsMap.has(date);
//   }

//   /**
//    * 로컬 데이터를 다시 로드합니다 (업데이트 시 사용)
//    */
//   reload(): void {
//     this.wordsMap.clear();
//     this.loadLocalData();
//   }
// }

// // 싱글톤 인스턴스
// export const localCalendar = new LocalCalendar();

// /**
//  * API 호출과 로컬 폴백을 결합한 헬퍼 함수들
//  */

// /**
//  * 서버 우선, 실패 시 로컬 폴백으로 단어를 조회합니다
//  */
// export async function getWordWithFallback(
//   date: string,
//   apiCall: () => Promise<WordData[]>
// ): Promise<{
//   data: WordData[];
//   fromCache: boolean;
//   error?: string;
// }> {
//   try {
//     // 서버에서 먼저 시도
//     const data = await apiCall();
//     return {
//       data,
//       fromCache: false,
//     };
//   } catch (error) {
//     console.warn('API call failed, falling back to local data:', error);
    
//     // 로컬 폴백
//     const localWord = localCalendar.getLocalWord(date);
//     if (localWord) {
//       return {
//         data: [localWord],
//         fromCache: true,
//         error: '오프라인 모드: 캐시된 데이터를 표시합니다',
//       };
//     }

//     // 로컬에도 없으면 에러
//     return {
//       data: [],
//       fromCache: true,
//       error: '데이터를 불러올 수 없습니다',
//     };
//   }
// }

// /**
//  * 서버 우선, 실패 시 로컬 폴백으로 범위 조회합니다
//  */
// export async function getWordsRangeWithFallback(
//   startDate: string,
//   endDate: string,
//   apiCall: () => Promise<WordData[]>
// ): Promise<{
//   data: WordData[];
//   fromCache: boolean;
//   error?: string;
// }> {
//   try {
//     // 서버에서 먼저 시도
//     const data = await apiCall();
//     return {
//       data,
//       fromCache: false,
//     };
//   } catch (error) {
//     console.warn('API call failed, falling back to local data:', error);
    
//     // 로컬 폴백
//     const localWords = localCalendar.getLocalRange(startDate, endDate);
//     if (localWords.length > 0) {
//       return {
//         data: localWords,
//         fromCache: true,
//         error: '오프라인 모드: 일부 데이터만 표시될 수 있습니다',
//       };
//     }

//     // 로컬에도 없으면 에러
//     return {
//       data: [],
//       fromCache: true,
//       error: '데이터를 불러올 수 없습니다',
//     };
//   }
// }

// /**
//  * 서버 우선, 실패 시 로컬 폴백으로 다건 조회합니다
//  */
// export async function getWordsBulkWithFallback(
//   dates: string[],
//   apiCall: () => Promise<WordData[]>
// ): Promise<{
//   data: WordData[];
//   fromCache: boolean;
//   error?: string;
// }> {
//   try {
//     // 서버에서 먼저 시도
//     const data = await apiCall();
//     return {
//       data,
//       fromCache: false,
//     };
//   } catch (error) {
//     console.warn('API call failed, falling back to local data:', error);
    
//     // 로컬 폴백
//     const localWords = localCalendar.getLocalBulk(dates);
//     if (localWords.length > 0) {
//       return {
//         data: localWords,
//         fromCache: true,
//         error: `오프라인 모드: ${localWords.length}/${dates.length}개 데이터를 표시합니다`,
//       };
//     }

//     // 로컬에도 없으면 에러
//     return {
//       data: [],
//       fromCache: true,
//       error: '데이터를 불러올 수 없습니다',
//     };
//   }
// }

// export { LocalCalendar };
