-- 가계부별 월 기준일. 1이면 일반 달력월, 25이면 "7월 = 6/25 ~ 7/24"로 집계한다.
alter table public.ledgers
  add column if not exists anchor_day smallint not null default 1
  check (anchor_day between 1 and 31);

comment on column public.ledgers.anchor_day is
  '월별 집계 기준일(1~31). 종료월 기준으로 라벨링한다.';
