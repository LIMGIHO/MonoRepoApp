-- transactions.user_note: 사용자가 각 거래에 직접 다는 메모.
-- 수집된 원본 memo(규칙 매칭에도 쓰임)와 분리해서, 규칙/분류에 영향 없이
-- 자유롭게 기록할 수 있는 별도 컬럼이다.

alter table public.transactions
  add column if not exists user_note text;

comment on column public.transactions.user_note is
  '사용자가 거래에 직접 단 메모. 원본 memo와 달리 규칙 매칭에 사용하지 않는다.';
