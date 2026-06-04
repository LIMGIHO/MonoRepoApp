-- category_rules 를 텍스트 카테고리 키 기반 + 매칭방식/사용여부로 확장.
-- category_id(uuid FK) 는 사용하지 않고 category_key(text) 로 카테고리를 가리킨다.

alter table public.category_rules
  alter column category_id drop not null;

alter table public.category_rules
  add column if not exists category_key text,
  add column if not exists match_type text not null default 'contains',
  add column if not exists enabled boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'category_rules_match_type_chk'
  ) then
    alter table public.category_rules
      add constraint category_rules_match_type_chk
      check (match_type in ('exact','contains'));
  end if;
end $$;

create index if not exists category_rules_enabled_idx
  on public.category_rules(user_id, enabled);
