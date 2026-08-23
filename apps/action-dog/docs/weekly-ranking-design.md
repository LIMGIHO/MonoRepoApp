# 주간 랭킹 설계

작성일: 2026-08-10
근거: `action_dog_rankings` 프로덕션 테이블 실측 + `gameEngine.ts` / `supabaseRankingApi.ts` 코드 실측

---

## 1. 실측 현황

### 데이터

Supabase `tpmnxbvhcebwlunfayll` / `public.action_dog_rankings` 전수 조회 결과.

| 월 | 행 수 | 유저 수 | 최고점 | 최저점 | 마지막 갱신 |
|---|---|---|---|---|---|
| 2026-08 | 2 | 2 | 1,229,000 | 978,000 | 08-01 |
| 2026-07 | 3 | 3 | 1,264,000 | 1,138,000 | 07-17 |
| 2026-06 | 7 | 7 | 1,364,000 | 9,000 | 06-25 |
| 2026-05 | 3 | 3 | 1,072,000 | 144,000 | 05-11 |
| 2026-04 | 6 | 6 | 1,221,000 | 63,000 | 04-29 |
| 2026-03 | 10 | 10 | 1,403,000 | 790 | 03-29 |
| 2026-02 | 1 | 1 | 1,000,000 | 1,000,000 | 03-15 |

- **테이블 전체가 32행, 누적 유저 17명.**
- 이번 달 참가자 2명, 마지막 기록 갱신이 8월 1일(9일 전).
- 주 단위로 쪼개면 **주당 기록 갱신 유저가 중앙값 1명, 최대 3명.**

### 스키마

```
action_dog_rankings(id uuid pk, month_key text, user_id uuid → auth.users,
                    nickname text, avatar_url text, score int check(>=0),
                    updated_at timestamptz)
unique index (month_key, user_id)
index (month_key, score desc, updated_at)
RLS: select=public / insert=auth.uid()=user_id / update=auth.uid()=user_id
```

### 엔진

`gameEngine.ts`의 모든 랜덤 소비 지점이 `random: () => number`를 주입받는 구조고,
게임 루프는 `setInterval(TICK_MS=50)` 고정 타임스텝으로 `stepGame(prev, TICK_MS, Math.random)`을
호출한다. **시드 PRNG만 끼우면 결정론적 재현이 그대로 성립한다.** 고스트·데일리 챌린지의
가장 비싼 전제 조건이 이미 충족돼 있다.

---

## 2. 발견된 문제 2개 (주간 랭킹과 별개로 선행 처리 대상)

### 문제 A — 상위 10위 밖의 기록은 아예 저장되지 않는다

`uploadRankingToSupabase`는 이 순서로 동작한다.

1. 내 기존 기록 조회 → 기존 점수 ≥ 새 점수면 종료
2. **10위 점수(cutoff) 조회 → 신규 유저이면서 cutoff 이하면 저장하지 않고 종료**
3. upsert
4. 10위 밖 행 delete

2번 때문에, 이미 10명이 찬 달에 새로 들어온 사람이 5만 점을 내면 **그 기록은 어디에도 남지 않는다.**
2026-03이 정확히 10행에서 멈춘 게 이 동작의 결과다.

결과적으로 **"몇 명이 실제로 플레이했는가"를 DB로 알 수 없다.** 랭킹 설계 이전에
이게 더 큰 문제다. 유입 실험(커뮤니티 시딩, ASO)의 효과를 측정할 근거가 사라진다.

### 문제 B — 4번의 delete는 실행되지 않는다 (조용히 실패)

RLS가 켜져 있고(`relrowsecurity = true`) 정책은 select / insert / update 3개뿐이다.
**DELETE 정책이 없다.** PostgREST의 delete는 정책에 막혀 0행에 적용되고 **에러 없이 성공으로 반환된다.**

즉 4번 블록(overflow 조회 + delete)은 매 업로드마다 쿼리 2회를 낭비하는 죽은 코드다.
지금 테이블이 10행을 넘지 않는 건 delete 덕분이 아니라 문제 A의 cutoff 가드 때문이다.

---

## 3. 핵심 판단: 주간 랭킹을 지금 형태 그대로 넣으면 안 된다

월간 보드에 2명이 있다. 이걸 주 단위로 나누면 **주당 0~1명**이 된다.
"이번 주 랭킹" 탭을 열었을 때 자기 이름 하나만 있거나, 아무것도 없다.

주간 랭킹의 목적은 "매주 리셋되니 지금 도전하면 1위를 노려볼 만하다"는 동기 부여인데,
참가자가 1명이면 1위가 상시 보장되므로 그 동기가 성립하지 않는다. 오히려
**월간 보드보다 더 비어 보인다** — 현재 상태에서는 순손실이다.

> 이건 `아이디어/액션독.md`의 P2 항목에 이미 적어둔 판단과 같다:
> "리그 단독은 참가자 3명이면 무의미. 반드시 고스트와 세트."

그래서 아래 설계는 **주간 랭킹이 N=1에서도 작동하도록** 만드는 것을 목표로 한다.

---

## 4. 설계

### 0단계 — 기록 손실 차단 (선행, 주간 랭킹의 전제)

랭킹 테이블(집계 결과)과 플레이 기록(원본)을 분리한다. 지금은 이 둘이 한 테이블이라
"상위 10위"라는 표시 정책이 데이터 보존 정책을 잡아먹고 있다.

```sql
create table public.action_dog_runs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  nickname    text not null,
  avatar_url  text,
  score       integer not null check (score >= 0),
  best_combo  integer not null default 0,
  duration_ms integer not null default 0,
  -- 클라이언트가 Asia/Seoul 기준으로 계산해 넣는다.
  -- timestamptz AT TIME ZONE은 STABLE이라 generated column에 못 쓴다.
  -- 기존 month_key가 이미 이 방식이라 규칙을 맞춘다.
  week_key    text not null,   -- '2026-W33' (ISO week, 월요일 00:00 KST 시작)
  month_key   text not null,   -- '2026-08'
  played_at   timestamptz not null default now()
);

create index action_dog_runs_week_idx  on public.action_dog_runs (week_key, score desc, played_at);
create index action_dog_runs_month_idx on public.action_dog_runs (month_key, score desc, played_at);
create index action_dog_runs_user_idx  on public.action_dog_runs (user_id, played_at desc);

alter table public.action_dog_runs enable row level security;
create policy "anyone can read runs"    on public.action_dog_runs for select using (true);
create policy "insert own run"          on public.action_dog_runs for insert with check (auth.uid() = user_id);
-- update/delete 정책 없음 = 기록은 append-only. 조작 경로를 원천 차단한다.
```

**모든 판을 무조건 1행 insert한다.** cutoff 가드 없음. 쿼리 1회로 끝나므로
현재의 (조회 → cutoff 조회 → upsert → overflow 조회 → delete) 5회보다 오히려 싸다.

기존 `action_dog_rankings`는 **건드리지 않는다.** 월간 랭킹은 당분간 그대로 두고,
runs 데이터가 쌓여 검증되면 그때 읽기 경로를 옮긴다. 라이브 테이블을 먼저 마이그레이션하면
문제 A·B를 고치는 것과 주간 랭킹을 넣는 것이 한 덩어리가 돼서 실패 시 원인 분리가 안 된다.

부수 효과로 문제 A가 사라진다 — **처음으로 "실제 플레이 수"를 셀 수 있게 된다.**
커뮤니티 시딩 효과 측정의 유일한 근거가 이 테이블이다.

### 1단계 — 주간 랭킹 조회

집계는 RPC로 내린다. 클라이언트에서 상위 10개를 받아 정렬하는 현재 방식은
"내 순위가 32위"를 알 수 없기 때문이다(상위 10위 밖이면 `myRow`가 항상 null).

```sql
create or replace function public.action_dog_weekly_ranking(p_week_key text, p_limit int default 10)
returns table (rank bigint, user_id uuid, nickname text, avatar_url text, score int, played_at timestamptz)
language sql stable as $$
  with best as (
    -- 유저당 그 주 최고 1건
    select distinct on (r.user_id)
           r.user_id, r.nickname, r.avatar_url, r.score, r.played_at
    from public.action_dog_runs r
    where r.week_key = p_week_key
    order by r.user_id, r.score desc, r.played_at asc
  ), ranked as (
    select rank() over (order by score desc, played_at asc) as rank, *
    from best
  )
  select rank, user_id, nickname, avatar_url, score, played_at
  from ranked where rank <= p_limit;
$$;
```

내 순위는 별도 RPC(`action_dog_weekly_my_rank`)로 상위 N 제한 없이 계산한다.
"10위 안에 없으면 안 보임"이 아니라 **"37명 중 12위"**를 보여준다 —
참가자가 적을 때는 이 표기가 오히려 "사람이 있다"는 신호가 된다.

### 2단계 — 고스트 (N=1에서 주간 랭킹을 성립시키는 장치)

엔진이 이미 결정론적이므로 리플레이 저장이 가능하다.

```
action_dog_run_replays(run_id uuid pk → action_dog_runs.id,
                       seed bigint not null,
                       inputs jsonb not null)   -- [[tickIndex, lane], ...]
```

- `Math.random` 자리에 시드 PRNG(mulberry32 등)를 주입하고, `tapLane` 입력을
  `(tickIndex, lane)`으로 기록한다. `TICK_MS=50` 고정이라 재생 시 동일 상태가 나온다.
- 주간 보드에 실제 사람이 3명 미만이면 **내 과거 주의 기록을 고스트로 채운다.**
  "5일 전의 나"가 이번 주의 경쟁자가 된다.
- **고스트는 반드시 라벨을 붙인다**(`👻 3주 전의 나`). 사람인 척하면 그건 그냥 사기고,
  들통났을 때 잃는 신뢰가 얻는 리텐션보다 크다.
- 유저가 늘면 고스트 자리가 자연히 실제 사람으로 대체된다. 코드 분기 하나로 끝난다.

리플레이 저장은 판당 수백 바이트~수 KB. 현재 트래픽에서는 무시할 수준이다.

### UI

시작 화면 랭킹 카드에 탭 2개(`주간` / `월간`)를 얹는다. 기본 탭은 **주간**.

```
┌─────────────────────────────┐
│  [ 주간 ]   월간            │
│  8/10 ~ 8/16 · 3일 남음     │   ← 남은 시간이 주간의 핵심 동기
├─────────────────────────────┤
│  1  🐶 철봉왕      1,264,000│
│  2  👻 2주 전의 나 1,138,000│
│  3  🐶 나          978,000  │   ← isMe 하이라이트
├─────────────────────────────┤
│  지난주 1위: 근성독          │
└─────────────────────────────┘
```

"3일 남음"이 주간 랭킹이 월간 대비 갖는 유일한 실질 이점이다. 이게 빠지면
주간으로 나눌 이유가 없다.

---

## 5. 변경 파일

| 파일 | 변경 |
|---|---|
| Supabase 마이그레이션 | `action_dog_runs` + RLS + 인덱스 + RPC 2개 |
| `src/application/rankingPeriod.ts` (신규) | `getWeekKey` / `getMonthKey` / `getWeekRange` / `formatWeekLabel` — 순수 함수, 테스트 대상 |
| `src/application/ranking.ts` | `RankingRow`에 `isGhost`, `myRankOutsideTop` 추가 |
| `src/infrastructure/ranking/supabaseRankingApi.ts` | `insertRun` 신설, `fetchWeeklyRanking` 신설. 기존 월간 경로는 유지 |
| `src/presentation/screens/ActionDogStartScreen.tsx` | 랭킹 카드에 주간/월간 탭 + 남은 시간 |
| `App.tsx` | `handleSubmitScore`가 runs insert도 함께 호출 |

주 경계 계산(`rankingPeriod.ts`)은 반드시 순수 함수로 분리해 테스트를 붙인다.
연말 ISO 주차(12/29이 다음 해 W01이 되는 경우)와 KST 오프셋에서 실수가 나기 쉽고,
한 번 틀리면 잘못된 `week_key`로 저장된 기록을 되돌릴 수 없다.

---

## 6. 결정이 필요한 것

1. **주 경계** — 월요일 00:00 KST 제안. (일요일 리셋도 흔하지만, 한국 사용자에게는 월요일이 자연스럽다)
2. **집계 기준** — 그 주 *최고 1판*(제안) vs 상위 3판 합산. 후자는 플레이 횟수를 늘리지만
   기록 도전 게임의 성격과 어긋나고 "한 판에 몰입"을 깬다.
3. **고스트를 이번에 같이 할지** — 안 하면 주간 보드는 대부분의 주에 이름 1개다.
   이 상태로 릴리스할 가치가 있는지가 실질적인 갈림길.
4. **월간 랭킹 유지 여부** — 주간이 기본이 되면 월간 탭은 "명예의 전당" 성격으로 남길지,
   시즌 개념으로 통합할지.

---

## 7. 권장 순서

```
0단계(runs 테이블 + 전건 저장)  ← 주간 랭킹을 안 하더라도 지금 해야 함
   ↓  1~2주 데이터 관찰 (실제 플레이 수를 처음으로 알게 됨)
   ↓
관찰 결과 주당 활성 유저가 5명 이상  →  1단계만으로 주간 랭킹 릴리스
관찰 결과 여전히 1~2명            →  1+2단계(고스트)를 세트로, 아니면 보류
```

0단계는 되돌릴 필요가 없는 순수 추가(append-only 테이블)라 실패 위험이 거의 없고,
그 자체로 "유입 실험의 효과를 측정할 수단"이라는 독립적 가치가 있다.
반대로 1·2단계는 0단계가 만든 데이터를 보고 결정하는 게 맞다.
