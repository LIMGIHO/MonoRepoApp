import { RankingEntry, resolveRankingNickname } from '../../application/ranking';
import { ActionDogAuthUser } from '../../application/auth';
import { supabase } from '../supabase/supabase';

const TABLE_NAME = 'action_dog_rankings';
const supabaseClient = supabase as any;
const TOP_RANK_LIMIT = 10;

type RankingRowRecord = {
  id: string;
  month_key: string;
  user_id: string;
  nickname: string;
  score: number;
  avatar_url?: string | null;
  updated_at: string;
};

export type MonthlyRankingPayload = {
  currentMonthKey: string;
  previousMonthKey: string;
  currentMonthEntries: RankingEntry[];
  previousMonthChampion: RankingEntry | null;
};

const getMonthKey = (date: Date): string => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value ?? '0000';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  return `${year}-${month}`;
};

const getCurrentMonthKey = (): string => getMonthKey(new Date());

const getPreviousMonthKey = (): string => {
  const now = new Date();
  return getMonthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
};

const mapRankingEntry = (row: RankingRowRecord): RankingEntry => ({
  userId: row.user_id,
  nickname: row.nickname,
  score: row.score,
  avatarUrl: row.avatar_url ?? null,
});

export const fetchMonthlyRankingFromSupabase = async (): Promise<MonthlyRankingPayload> => {
  const currentMonthKey = getCurrentMonthKey();
  const previousMonthKey = getPreviousMonthKey();

  const { data, error } = await supabaseClient
    .from(TABLE_NAME)
    .select('id, month_key, user_id, nickname, score, avatar_url, updated_at')
    .eq('month_key', currentMonthKey)
    .order('score', { ascending: false })
    .order('updated_at', { ascending: true })
    .limit(TOP_RANK_LIMIT);

  if (error) {
    throw error;
  }

  const { data: previousChampionRows, error: previousChampionError } = await supabaseClient
    .from(TABLE_NAME)
    .select('id, month_key, user_id, nickname, score, avatar_url, updated_at')
    .eq('month_key', previousMonthKey)
    .order('score', { ascending: false })
    .order('updated_at', { ascending: true })
    .limit(1);

  if (previousChampionError) {
    throw previousChampionError;
  }

  return {
    currentMonthKey,
    previousMonthKey,
    currentMonthEntries: (data ?? []).map((row: RankingRowRecord) => mapRankingEntry(row)),
    previousMonthChampion:
      Array.isArray(previousChampionRows) && previousChampionRows.length > 0
        ? mapRankingEntry(previousChampionRows[0] as RankingRowRecord)
        : null,
  };
};

export const uploadRankingToSupabase = async (user: ActionDogAuthUser, score: number): Promise<boolean> => {
  if (score <= 0) {
    return false;
  }

  const currentMonthKey = getCurrentMonthKey();

  const { data: existing, error: existingError } = await supabaseClient
    .from(TABLE_NAME)
    .select('id, score')
    .eq('month_key', currentMonthKey)
    .eq('user_id', user.id)
    .maybeSingle();

  if (existingError) {
    throw existingError;
  }

  const previousScore = typeof existing?.score === 'number' ? existing.score : 0;
  if (existing && previousScore >= score) {
    return false;
  }

  const { data: cutoffRows, error: cutoffError } = await supabaseClient
    .from(TABLE_NAME)
    .select('id, score')
    .eq('month_key', currentMonthKey)
    .order('score', { ascending: false })
    .order('updated_at', { ascending: true })
    .range(TOP_RANK_LIMIT - 1, TOP_RANK_LIMIT - 1);

  if (cutoffError) {
    throw cutoffError;
  }

  const cutoffScore = Array.isArray(cutoffRows) && cutoffRows.length > 0 ? cutoffRows[0]?.score : null;
  if (!existing && typeof cutoffScore === 'number' && score <= cutoffScore) {
    return false;
  }

  const { error } = await supabaseClient.from(TABLE_NAME).upsert(
    {
      id: existing?.id,
      month_key: currentMonthKey,
      user_id: user.id,
      nickname: resolveRankingNickname(user) ?? '플레이어',
      avatar_url: user.avatar ?? null,
      score,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'month_key,user_id' },
  );

  if (error) {
    throw error;
  }

  const { data: overflowRows, error: overflowError } = await supabaseClient
    .from(TABLE_NAME)
    .select('id')
    .eq('month_key', currentMonthKey)
    .order('score', { ascending: false })
    .order('updated_at', { ascending: true })
    .range(TOP_RANK_LIMIT, TOP_RANK_LIMIT + 100);

  if (overflowError) {
    throw overflowError;
  }

  const overflowIds = (overflowRows ?? []).map((row: { id: string }) => row.id);
  if (overflowIds.length > 0) {
    const { error: deleteError } = await supabaseClient.from(TABLE_NAME).delete().in('id', overflowIds);
    if (deleteError) {
      throw deleteError;
    }
  }

  return true;
};
