// 수집 진단 로그 — GM 저장소(탭/도메인 공유, 영속)에 쌓는다.
// 은행 탭은 수집 완료 후 닫히므로 콘솔을 볼 수 없다. 그래서 여기에 기록해두고,
// 닫히지 않는 머니북 탭에서 ddump() 로 읽어 콘솔에 출력한다.
const DEBUG_KEY = 'mb_debug';

export function dlog(msg: string): void {
  try {
    const arr = (GM_getValue<string[]>(DEBUG_KEY, []) ?? []).slice();
    arr.push(`${new Date().toLocaleTimeString('ko-KR', { hour12: false })} ${msg}`);
    GM_setValue(DEBUG_KEY, arr.slice(-400));
  } catch {
    /* ignore */
  }
  // 은행 탭에서도 (닫히기 전까진) 바로 보이게.
  console.log('[MB]', msg);
}

export function dclear(): void {
  try {
    GM_setValue(DEBUG_KEY, []);
  } catch {
    /* ignore */
  }
}

export function ddump(): string[] {
  try {
    return GM_getValue<string[]>(DEBUG_KEY, []) ?? [];
  } catch {
    return [];
  }
}
