// MoneyBook 수집기 유저스크립트 진입점 (라우터).
// 하나의 .user.js 가 머니북/은행/페이 페이지 모두에 주입되므로,
// 현재 호스트네임에 따라 알맞은 핸들러로 분기한다.
//   - 머니북 웹앱        → initMoneyBook()  (postMessage 트리거 수신 + Job 생성)
//   - 우리은행           → runWoori()
//   - 신한은행           → runShinhan()
//   - 네이버페이         → runNaverPay()
import { initMoneyBook } from './moneybook';
import { runWoori } from './banks/woori';
import { runShinhan } from './banks/shinhan';
import { runNaverPay } from './banks/naverpay';

function main(): void {
  const host = location.hostname;

  // 은행/페이 페이지 — 수집 오케스트레이션
  if (host.endsWith('wooribank.com')) {
    runWoori();
    return;
  }
  if (host === 'bank.shinhan.com') {
    runShinhan();
    return;
  }
  if (host === 'pay.naver.com') {
    runNaverPay();
    return;
  }

  // 머니북 웹앱 (로컬 개발 / vercel 배포)
  if (host === 'localhost' || host.endsWith('.vercel.app')) {
    initMoneyBook();
    return;
  }
}

main();
