// 수집 완료 처리 — 확장의 COLLECTION_COMPLETE(원래 탭 리로드 + 은행 탭 닫기)를 대체.
//   1) Job.status='done' 으로 표시 → 머니북 탭의 GM_addValueChangeListener 가 받아
//      (a) 자신이 연 은행 탭을 GM_openInTab 핸들로 닫고 (b) 자신을 리로드(새 데이터 반영).
//   2) 아래 returnUrl 이동은 fallback — 정상 흐름에선 머니북 탭이 먼저 은행 탭을 닫으므로
//      실행되지 않지만, 머니북 탭이 닫혀 있는 등의 예외 상황을 대비해 남겨둔다.
import { getJob, patchJob } from './job';

export function finishCollection(total: number, inserted: number): void {
  patchJob({ status: 'done', total, inserted });
  const returnUrl = getJob()?.returnUrl || 'http://localhost:3000/';
  setTimeout(() => {
    location.href = returnUrl;
  }, 1600);
}
