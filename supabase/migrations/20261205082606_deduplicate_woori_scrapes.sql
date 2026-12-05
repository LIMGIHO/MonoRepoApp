alter table public.transactions
  add column if not exists woori_has_seconds boolean,
  add column if not exists woori_minute_hash text;

create index if not exists transactions_scrape_account_time_idx
  on public.transactions (user_id, account_id, occurred_at)
  where source = 'scrape';

create index if not exists transactions_woori_minute_hash_idx
  on public.transactions (user_id, woori_minute_hash)
  where woori_minute_hash is not null;

create or replace function public.merge_woori_scrape()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  minute_start timestamptz := date_trunc('minute', new.occurred_at);
  candidates public.transactions[];
  candidate public.transactions%rowtype;
begin
  if new.source <> 'scrape'
    or nullif(btrim(new.counterparty), '') is null
    or not exists (select 1 from public.accounts a where a.id = new.account_id and a.bank = 'woori')
  then
    return new;
  end if;

  -- Serialize collection batches for this account, including overlapping retries.
  perform pg_advisory_xact_lock(hashtextextended('woori-scrape:' || new.account_id::text, 0));

  if new.woori_has_seconds is distinct from true and exists (
    select 1 from public.transactions t
    where t.user_id = new.user_id and t.account_id = new.account_id
      and t.woori_minute_hash = new.raw_hash
      and (to_jsonb(t)->>'ledger_id') is not distinct from (to_jsonb(new)->>'ledger_id')
  ) then
    return null;
  end if;
  if new.woori_has_seconds is null then
    return new;
  end if;

  if exists (
    select 1 from public.transactions t where t.user_id = new.user_id and t.raw_hash = new.raw_hash
  ) then
    return new; -- The existing unique constraint handles this exact replay.
  end if;

  select array(
    select t from public.transactions t
    where t.user_id = new.user_id and t.account_id = new.account_id
      and t.source = 'scrape' and t.amount = new.amount and t.direction = new.direction
      and t.counterparty = new.counterparty
      and t.occurred_at >= minute_start and t.occurred_at < minute_start + interval '1 minute'
      and (to_jsonb(t)->>'ledger_id') is not distinct from (to_jsonb(new)->>'ledger_id')
    limit 2
    for update
  ) into candidates;

  if cardinality(candidates) <> 1 then
    return new;
  end if;
  candidate := candidates[1];
  if candidate.woori_has_seconds is null or candidate.woori_has_seconds = new.woori_has_seconds
    or (candidate.balance_after is not null and new.balance_after is not null
      and candidate.balance_after <> new.balance_after)
  then
    return new;
  end if;

  if new.woori_has_seconds then
    update public.transactions
    set occurred_at = new.occurred_at,
        raw_hash = new.raw_hash,
        woori_has_seconds = true,
        woori_minute_hash = candidate.raw_hash,
        balance_after = coalesce(new.balance_after, candidate.balance_after),
        branch = coalesce(candidate.branch, new.branch)
    where id = candidate.id;
  else
    update public.transactions
    set woori_minute_hash = new.raw_hash,
        balance_after = coalesce(candidate.balance_after, new.balance_after)
    where id = candidate.id;
  end if;

  if found then
    return null;
  end if;
  return new;
end;
$$;

-- Run after trg_set_ledger so the matching uses the final ledger.
drop trigger if exists zz_merge_woori_scrape on public.transactions;
create trigger zz_merge_woori_scrape before insert on public.transactions
for each row execute function public.merge_woori_scrape();
