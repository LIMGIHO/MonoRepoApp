// store/profile.ts
import { create } from 'zustand';

type Profile = { score: number /* ...다른 필드 */ };

type State = {
  profile: Profile | null;
  setProfile: (p: Profile) => void;
  addScoreLocal: (delta: number) => void; // 메모리에서만 가산
};

export const useProfileStore = create<State>((set, get) => ({
  profile: null,
  setProfile: (patch: Partial<Profile>) =>
    set((state) => {
      const base: Profile = state.profile ?? { score: 0 };
      return { profile: { ...base, ...patch } };
    }),
  addScoreLocal: (delta) => {
    const cur = get().profile;
    if (!cur) return;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const next = { ...cur, score: clamp(cur.score + delta, 0, 7) };
    set({ profile: next }); // UI는 즉시 반영
  },
}));
