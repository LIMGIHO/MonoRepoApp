-- MoneyBook initial schema
-- 가계부 핵심 4테이블 + RLS. 모든 행은 user_id = auth.uid() 만 접근.

create extension if not exists "uuid-ossp";

-- ============================================================
-- Tables
-- ============================================================

create table public.accounts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bank text not null,
  account_no_masked text not null,
  type text not null check (type in ('bank','card','pay')),
  created_at timestamptz not null default now()
);
create index accounts_user_id_idx on public.accounts(user_id);

create table public.categories (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  parent_id uuid references public.categories(id) on delete set null,
  color text
);
create index categories_user_id_idx on public.categories(user_id);

create table public.transactions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.accounts(id) on delete set null,
  occurred_at timestamptz not null,
  amount numeric(18,2) not null,
  direction text not null check (direction in ('in','out')),
  counterparty text,
  memo text,
  balance_after numeric(18,2),
  branch text,
  category_id uuid references public.categories(id) on delete set null,
  source text not null check (source in ('scrape','upload','manual')),
  raw_hash text not null,
  created_at timestamptz not null default now(),
  unique (user_id, raw_hash)
);
create index transactions_user_occurred_idx
  on public.transactions(user_id, occurred_at desc);
create index transactions_category_idx
  on public.transactions(category_id);

create table public.category_rules (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pattern text not null,
  match_field text not null check (match_field in ('counterparty','memo')),
  category_id uuid not null references public.categories(id) on delete cascade,
  priority integer not null default 0
);
create index category_rules_user_id_idx on public.category_rules(user_id);

-- ============================================================
-- RLS
-- ============================================================

alter table public.accounts       enable row level security;
alter table public.categories     enable row level security;
alter table public.transactions   enable row level security;
alter table public.category_rules enable row level security;

create policy "accounts_owner_all" on public.accounts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "categories_owner_all" on public.categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "transactions_owner_all" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "category_rules_owner_all" on public.category_rules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- Grants (Data API에 노출하되, RLS 가 행 단위 게이트)
-- ============================================================

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.accounts,
  public.categories,
  public.transactions,
  public.category_rules
to authenticated;
