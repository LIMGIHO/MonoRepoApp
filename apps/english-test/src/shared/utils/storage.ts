import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * AsyncStorage의 안전한 래퍼 클래스
 * JSON 직렬화/역직렬화와 에러 처리를 자동으로 수행합니다
 */
class Storage {
  private prefix: string;

  constructor(prefix: string = 'EnglishApp_') {
    this.prefix = prefix;
  }

  /**
   * 키에 접두사를 추가합니다
   */
  private getKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  /**
   * 값을 저장합니다 (JSON 직렬화)
   */
  async set<T>(key: string, value: T): Promise<void> {
    try {
      const serializedValue = JSON.stringify(value);
      await AsyncStorage.setItem(this.getKey(key), serializedValue);
    } catch (error) {
      console.error(`Storage set error for key "${key}":`, error);
      throw new Error(`값을 저장하는데 실패했습니다: ${key}`);
    }
  }

  /**
   * 값을 조회합니다 (JSON 역직렬화)
   */
  async get<T>(key: string, defaultValue?: T): Promise<T | null> {
    try {
      const serializedValue = await AsyncStorage.getItem(this.getKey(key));
      
      if (serializedValue === null) {
        return defaultValue ?? null;
      }

      return JSON.parse(serializedValue) as T;
    } catch (error) {
      console.error(`Storage get error for key "${key}":`, error);
      return defaultValue ?? null;
    }
  }

  /**
   * 값을 제거합니다
   */
  async remove(key: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(this.getKey(key));
    } catch (error) {
      console.error(`Storage remove error for key "${key}":`, error);
      throw new Error(`값을 제거하는데 실패했습니다: ${key}`);
    }
  }

  /**
   * 여러 값을 한번에 조회합니다
   */
  async getMultiple<T>(keys: string[]): Promise<Record<string, T | null>> {
    try {
      const prefixedKeys = keys.map(key => this.getKey(key));
      const keyValuePairs = await AsyncStorage.multiGet(prefixedKeys);
      
      const result: Record<string, T | null> = {};
      
      keyValuePairs.forEach(([prefixedKey, value], index) => {
        const originalKey = keys[index];
        try {
          result[originalKey] = value ? JSON.parse(value) : null;
        } catch (error) {
          console.error(`Parse error for key "${originalKey}":`, error);
          result[originalKey] = null;
        }
      });

      return result;
    } catch (error) {
      console.error('Storage getMultiple error:', error);
      // 실패 시 빈 객체 반환
      return keys.reduce((acc, key) => {
        acc[key] = null;
        return acc;
      }, {} as Record<string, T | null>);
    }
  }

  /**
   * 여러 값을 한번에 저장합니다
   */
  async setMultiple<T>(data: Record<string, T>): Promise<void> {
    try {
      const keyValuePairs: [string, string][] = Object.entries(data).map(([key, value]) => [
        this.getKey(key),
        JSON.stringify(value),
      ] as [string, string]);

      await AsyncStorage.multiSet(keyValuePairs);
    } catch (error) {
      console.error('Storage setMultiple error:', error);
      throw new Error('여러 값을 저장하는데 실패했습니다');
    }
  }

  /**
   * 여러 값을 한번에 제거합니다
   */
  async removeMultiple(keys: string[]): Promise<void> {
    try {
      const prefixedKeys = keys.map(key => this.getKey(key));
      await AsyncStorage.multiRemove(prefixedKeys);
    } catch (error) {
      console.error('Storage removeMultiple error:', error);
      throw new Error('여러 값을 제거하는데 실패했습니다');
    }
  }

  /**
   * 모든 키를 조회합니다 (접두사 기준)
   */
  async getAllKeys(): Promise<string[]> {
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      return allKeys
        .filter(key => key.startsWith(this.prefix))
        .map(key => key.replace(this.prefix, ''));
    } catch (error) {
      console.error('Storage getAllKeys error:', error);
      return [];
    }
  }

  /**
   * 저장소를 완전히 비웁니다 (접두사 기준)
   */
  async clear(): Promise<void> {
    try {
      const keys = await this.getAllKeys();
      if (keys.length > 0) {
        await this.removeMultiple(keys);
      }
    } catch (error) {
      console.error('Storage clear error:', error);
      throw new Error('저장소를 비우는데 실패했습니다');
    }
  }

  /**
   * 저장소 사용량을 확인합니다 (대략적인 크기, 바이트)
   */
  async getStorageSize(): Promise<number> {
    try {
      const keys = await this.getAllKeys();
      const data = await this.getMultiple<any>(keys);
      
      let totalSize = 0;
      Object.entries(data).forEach(([key, value]) => {
        if (value !== null) {
          totalSize += key.length + JSON.stringify(value).length;
        }
      });

      return totalSize;
    } catch (error) {
      console.error('Storage getStorageSize error:', error);
      return 0;
    }
  }
}

// 기본 스토리지 인스턴스
export const storage = new Storage();

// 특정 도메인별 스토리지 인스턴스들
export const userStorage = new Storage('User_');
export const cacheStorage = new Storage('Cache_');
export const settingsStorage = new Storage('Settings_');

// Storage 클래스도 export (커스텀 접두사 사용 시)
export { Storage };
