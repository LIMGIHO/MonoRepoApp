import { useCallback, useEffect, useState } from 'react';
import { DiaryEntry } from '../../domain/entities/DiaryEntry';
import useAppContext from './useAppContext';

type UseDiaryEntriesResult = {
  entries: DiaryEntry[];
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
};

const useDiaryEntries = (userId: string | null | undefined): UseDiaryEntriesResult => {
  const {
    useCases: { listDiaryEntries },
  } = useAppContext();

  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await listDiaryEntries.execute({ userId });
      setEntries(result);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('알 수 없는 오류가 발생했습니다.'));
    } finally {
      setLoading(false);
    }
  }, [listDiaryEntries, userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    entries,
    loading,
    error,
    refresh,
  };
};

export default useDiaryEntries;
