-- 공유 구성원도 월 기준일만 안전하게 변경할 수 있도록 전용 RPC를 제공한다.
-- ledgers 테이블 전체 UPDATE 권한을 열지 않아 이름·소유자 등 다른 설정은 변경할 수 없다.
create or replace function public.set_ledger_anchor_day(target_ledger_id uuid, new_anchor_day smallint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if new_anchor_day not between 1 and 31 then
    raise exception '기준일은 1일부터 31일 사이여야 합니다.';
  end if;

  if not exists (
    select 1
      from public.ledger_members
     where ledger_id = target_ledger_id
       and user_id = auth.uid()
  ) then
    raise exception '이 가계부의 구성원만 기준일을 변경할 수 있습니다.';
  end if;

  update public.ledgers
     set anchor_day = new_anchor_day
   where id = target_ledger_id;
end;
$$;

grant execute on function public.set_ledger_anchor_day(uuid, smallint) to authenticated;
