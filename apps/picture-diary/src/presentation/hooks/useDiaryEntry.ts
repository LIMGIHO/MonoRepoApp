import { useCallback, useEffect, useState } from 'react';
import { DiaryEntry } from '../../domain/entities/DiaryEntry';
import useAppContext from './useAppContext';

type UseDiaryEntryResult = {
  entry: DiaryEntry | null;
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
};

const useDiaryEntry = (entryId: string | null | undefined): UseDiaryEntryResult => {
  const {
    useCases: { getDiaryEntry },
  } = useAppContext();

  const [entry, setEntry] = useState<DiaryEntry | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchEntry = useCallback(async () => {
    if (!entryId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getDiaryEntry.execute({ entryId });
      setEntry(result);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('알 수 없는 오류가 발생했습니다.'));
    } finally {
      setLoading(false);
    }
  }, [getDiaryEntry, entryId]);

  useEffect(() => {
    void fetchEntry();
  }, [fetchEntry]);

  return {
    entry,
    loading,
    error,
    refetch: fetchEntry,
  };
};

export default useDiaryEntry;
