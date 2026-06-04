/**
 * 신한은행 DOM 프로브 v6 — 그리드 데이터 행 + 조회 버튼 집중 탐색
 */

function probe() {
  // 1. 날짜 필드
  const frEl = document.getElementById('wfr_searchCalendar_ica_fr_input') as HTMLInputElement | null;
  const toEl = document.getElementById('wfr_searchCalendar_ica_to_input') as HTMLInputElement | null;
  const dateFields = { fr: frEl?.value, to: toEl?.value };

  // 2. grd_list 관련 모든 element id 탐색
  const grdListEls = Array.from(document.querySelectorAll('[id^="grd_list"]')).map((el) => ({
    id: el.id,
    tag: el.tagName,
    className: el.className.toString().slice(0, 60),
    childCount: el.childElementCount,
    innerHTML: el.innerHTML.slice(0, 300),
  }));

  // 3. w2ui 그리드 records 영역 (실제 데이터 행)
  const recordsDivs = ['grd_list_records', 'grd_list_frecords', 'grd_list_body'].map((id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const rows = Array.from(el.querySelectorAll<HTMLElement>('tr, div[class*="row"], div[class*="item"]'))
      .slice(0, 5)
      .map((r) => ({
        tag: r.tagName,
        className: r.className.slice(0, 40),
        text: r.innerText?.trim().slice(0, 100),
      }));
    return { id, rows, innerHTML: el.innerHTML.slice(0, 400) };
  }).filter(Boolean);

  // 4. 모든 div[id*="grd"] 에서 행 있는 것 찾기
  const grdDivs = Array.from(document.querySelectorAll<HTMLElement>('div[id*="grd"]'))
    .map((el) => {
      const trCount = el.querySelectorAll('tr').length;
      const rowDivCount = el.querySelectorAll('div[class*="row"]').length;
      if (trCount === 0 && rowDivCount === 0) return null;
      return {
        id: el.id,
        className: el.className.slice(0, 50),
        trCount,
        rowDivCount,
        innerHTML: el.innerHTML.slice(0, 300),
      };
    })
    .filter(Boolean)
    .slice(0, 10);

  // 5. 조회 버튼 탐색 — 텍스트, title, aria, w2ui 패턴 모두
  const allBtns = Array.from(document.querySelectorAll<HTMLElement>('*')).filter((el) => {
    const text = (el.innerText ?? el.textContent ?? '').trim();
    const title = el.getAttribute('title') ?? '';
    const ariaLabel = el.getAttribute('aria-label') ?? '';
    const id = el.id ?? '';
    const cls = el.className?.toString() ?? '';
    return (
      (text === '조회' || title === '조회' || ariaLabel === '조회') ||
      /btn_조회|btnInq|btnSearch|btn_search|inqBtn/.test(id + cls)
    );
  }).map((el) => ({
    tag: el.tagName,
    id: el.id,
    className: el.className?.toString().slice(0, 60),
    text: (el.innerText ?? el.textContent ?? '').trim().slice(0, 20),
    title: el.getAttribute('title'),
    onclick: el.getAttribute('onclick')?.slice(0, 80),
    outerHTML: el.outerHTML.slice(0, 200),
  })).slice(0, 10);

  // 6. 입금합계/출금합계 (거래 있을 때 변함)
  const summaryEl = document.getElementById('wq_uuid_3320');
  const summaryText = summaryEl ? (summaryEl as HTMLElement).innerText?.trim().slice(0, 200) : null;

  // 7. grd_list_scrollX_table 내 행 (수평 스크롤 데이터 테이블)
  const scrollTable = document.getElementById('grd_list_scrollX_table');
  const scrollRows = scrollTable ? Array.from(scrollTable.querySelectorAll('tbody tr')).slice(0, 5).map((tr) => ({
    cells: Array.from(tr.querySelectorAll('td')).map((td) => ({
      cls: td.className.slice(0, 30),
      text: (td as HTMLElement).innerText?.trim().slice(0, 50),
    })),
  })) : [];

  return { dateFields, grdListEls, recordsDivs, grdDivs, allBtns, summaryText, scrollRows };
}

let lastSummary = '';
let reportCount = 0;

function tryReport() {
  reportCount++;
  try {
    const data = probe();
    const shouldReport = reportCount <= 3 || reportCount % 5 === 0 || data.summaryText !== lastSummary;
    if (shouldReport) {
      lastSummary = data.summaryText ?? '';
      chrome.runtime.sendMessage({ type: '__SHINHAN_PROBE__', data: { reportCount, ...data } });
    }
  } catch (e) {
    chrome.runtime.sendMessage({ type: '__SHINHAN_PROBE__', data: { error: String(e) } });
  }
}

const mo = new MutationObserver(() => tryReport());
mo.observe(document.body, { childList: true, subtree: true });
tryReport();
setInterval(tryReport, 3000);
