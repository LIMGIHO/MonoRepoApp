-- 내계좌이체 자동 페어링 트리거 제거.
--
-- 과거 라이브 DB에 직접 만들어져 있던(레포 미반영) 트리거로,
-- INSERT 시 "같은 사용자 · 같은 금액 · 다른 계좌 · 반대 방향(in/out) · 10분 이내"
-- 거래를 찾으면 양쪽 모두 category='internal'(내계좌이체/합산 제외)로 자동 분류했다.
-- 오매칭(짝이 아닌 거래까지 제외)이 잦아 사용자 요청으로 제거한다.
-- 내계좌이체는 이제 수동 변경 / 개별 규칙으로 처리한다.

drop trigger if exists auto_match_internal_transfer_trigger on public.transactions;
drop function if exists public.auto_match_internal_transfer();
