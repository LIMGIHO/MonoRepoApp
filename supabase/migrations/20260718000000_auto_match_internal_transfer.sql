-- 수집 저장 직후 내계좌이체를 자동 확정한다.
--
-- 두 번째 거래가 들어오는 시점에만 실행되므로, 우리은행을 먼저 수집하고
-- 신한은행을 나중에 수집해도 신한 거래 저장 직후 양쪽이 함께 처리된다.
-- 수동 분류(category가 null이 아님)는 절대 덮어쓰지 않는다.
-- 과거 10분 조건은 오매칭 위험이 있어, 같은 시각에 가까운 거래만 대상으로 2분으로 제한한다.

create or replace function public.auto_match_internal_transfer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  matched_transaction_id uuid;
  ledger_id_text text;
  auto_internal_transfer_enabled boolean := true;
begin
  -- 수동 분류된 신규 거래는 자동 분류 대상이 아니다.
  if new.category is not null or new.amount <= 0 then
    return new;
  end if;

  -- ledgers/ledger_id 는 초기 스키마 이후 추가된 구조다. 컬럼이 있는 배포본에서는
  -- 가계부별 자동 감지 설정을 따르고, 구형 스키마에서는 기존 사용자 단위로 동작한다.
  ledger_id_text := to_jsonb(new) ->> 'ledger_id';
  if ledger_id_text is not null
     and exists (
       select 1 from information_schema.columns
        where table_schema = 'public'
          and table_name = 'ledgers'
          and column_name = 'auto_internal_transfer'
     ) then
    execute 'select coalesce(auto_internal_transfer, true) from public.ledgers where id = $1::uuid'
      into auto_internal_transfer_enabled
      using ledger_id_text;
    if not coalesce(auto_internal_transfer_enabled, true) then
      return new;
    end if;
  end if;

  -- 같은 사용자·서로 다른 계좌·동일 금액·반대 방향·2분 이내의
  -- 아직 수동 분류되지 않은 거래 하나를 가장 가까운 시각 기준으로 찾는다.
  if ledger_id_text is not null then
    execute $query$
      select t.id
        from public.transactions t
       where t.ledger_id = $1::uuid
         and t.user_id = $2
         and t.id <> $3
         and t.account_id is distinct from $4
         and t.amount = $5
         and t.direction <> $6
         and t.category is null
         and abs(extract(epoch from (t.occurred_at - $7))) <= 120
       order by abs(extract(epoch from (t.occurred_at - $7))), t.created_at desc
       limit 1
       for update skip locked
    $query$
      into matched_transaction_id
      using ledger_id_text, new.user_id, new.id, new.account_id, new.amount, new.direction, new.occurred_at;
  else
    select t.id
      into matched_transaction_id
      from public.transactions t
     where t.user_id = new.user_id
       and t.id <> new.id
       and t.account_id is distinct from new.account_id
       and t.amount = new.amount
       and t.direction <> new.direction
       and t.category is null
       and abs(extract(epoch from (t.occurred_at - new.occurred_at))) <= 120
     order by abs(extract(epoch from (t.occurred_at - new.occurred_at))), t.created_at desc
     limit 1
     for update skip locked;
  end if;

  if matched_transaction_id is not null then
    update public.transactions
       set category = 'internal'
     where id in (new.id, matched_transaction_id)
       and category is null;
  end if;

  return new;
end;
$$;

drop trigger if exists auto_match_internal_transfer_trigger on public.transactions;

create trigger auto_match_internal_transfer_trigger
after insert on public.transactions
for each row
execute function public.auto_match_internal_transfer();
