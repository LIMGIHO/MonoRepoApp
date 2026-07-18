-- 원본 거래일과 별도로 가계부 집계에 사용할 선택형 적용일.
-- NULL이면 앱에서 occurred_at(거래일)를 그대로 사용한다.
alter table public.transactions
  add column if not exists applied_at date;
