-- transactions.category: 가계부 카테고리 키 저장용 컬럼.
-- food, cafe, transport, shopping, mart, utility, telecom, medical, culture,
-- salary, transfer, etc 중 하나. null 이면 클라이언트에서 키워드 기반으로 분류.

alter table public.transactions
  add column if not exists category text;

comment on column public.transactions.category is
  '가계부 카테고리 키(food, cafe, transport 등). null 이면 클라이언트에서 키워드 분류로 폴백.';
