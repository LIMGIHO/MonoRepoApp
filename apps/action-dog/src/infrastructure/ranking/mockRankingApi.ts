import { RankingEntry } from '../../application/ranking';

const MOCK_SUPABASE_RANKING: RankingEntry[] = [
  { userId: 'u1', nickname: '헬스독마스터', score: 128_000 },
  { userId: 'u2', nickname: '철봉왕', score: 112_500 },
  { userId: 'u3', nickname: '근성독', score: 98_300 },
  { userId: 'u4', nickname: '루틴지킴이', score: 86_900 },
  { userId: 'u5', nickname: '덤벨러버', score: 77_100 },
];

export const fetchRankingFromSupabaseMock = async (): Promise<RankingEntry[]> => {
  await new Promise((resolve) => setTimeout(resolve, 180));
  return MOCK_SUPABASE_RANKING;
};
