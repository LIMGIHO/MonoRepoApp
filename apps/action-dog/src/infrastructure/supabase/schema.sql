create table if not exists public.action_dog_rankings (
  id uuid primary key default gen_random_uuid(),
  month_key text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null,
  avatar_url text,
  score integer not null default 0 check (score >= 0),
  updated_at timestamptz not null default now()
);

alter table public.action_dog_rankings
  add column if not exists month_key text;

update public.action_dog_rankings
set month_key = to_char(timezone('Asia/Seoul', now()), 'YYYY-MM')
where month_key is null or month_key = '';

alter table public.action_dog_rankings
  alter column month_key set not null;

create index if not exists action_dog_rankings_score_idx
  on public.action_dog_rankings (month_key, score desc, updated_at asc);

create index if not exists action_dog_rankings_user_id_idx
  on public.action_dog_rankings (month_key, user_id);

drop index if exists action_dog_rankings_user_id_unique_idx;

create unique index if not exists action_dog_rankings_month_user_unique_idx
  on public.action_dog_rankings (month_key, user_id);

alter table public.action_dog_rankings enable row level security;

create policy "Public can read action dog rankings."
  on public.action_dog_rankings
  for select
  using (true);

create policy "Authenticated users can insert their own action dog ranking."
  on public.action_dog_rankings
  for insert
  with check (auth.uid() = user_id);

create policy "Authenticated users can update their own action dog ranking."
  on public.action_dog_rankings
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
