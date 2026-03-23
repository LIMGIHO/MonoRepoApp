import { ActionDogAuthUser } from './auth';

export type RankingEntry = {
  userId: string;
  nickname: string;
  score: number;
  avatarUrl?: string | null;
};

export type RankingRow = {
  userId: string;
  rank: number;
  nickname: string;
  score: number;
  isMe: boolean;
  avatarUrl?: string | null;
};

const compareRanking = (a: RankingEntry, b: RankingEntry): number => {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  return a.nickname.localeCompare(b.nickname, 'ko');
};

export const resolveRankingNickname = (
  user: Pick<ActionDogAuthUser, 'name' | 'email'> | null,
): string | null => {
  if (!user) {
    return null;
  }

  const trimmedName = user.name?.trim();
  if (trimmedName) {
    return trimmedName;
  }

  const trimmedEmail = user.email?.trim();
  if (trimmedEmail) {
    return trimmedEmail.split('@')[0] || '플레이어';
  }

  return '플레이어';
};

export const buildRankingRows = (
  remoteEntries: RankingEntry[],
  myNickname: string | null,
): { rows: RankingRow[]; myRow: RankingRow | null } => {
  const rows = [...remoteEntries]
    .sort(compareRanking)
    .map((entry, index) => ({
      userId: entry.userId,
      rank: index + 1,
      nickname: entry.nickname,
      score: entry.score,
      isMe: myNickname !== null && entry.nickname === myNickname,
      avatarUrl: entry.avatarUrl ?? null,
    }));

  const myRow = myNickname ? rows.find((row) => row.nickname === myNickname) ?? null : null;

  return { rows, myRow };
};
