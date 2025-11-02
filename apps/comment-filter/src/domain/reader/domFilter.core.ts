export const DOM_FILTER_IIFE_FILTERS = `
(function(){
  /* ====== 작은 로거 ====== */
  function log(t, d){ try{ window.ReactNativeWebView?.postMessage(JSON.stringify({type:'DEBUG', tag:'FILTER', t, d, ts:Date.now()})); }catch(_){} }

  try{
    /* ====== 스타일: ghost hide (무한스크롤 보호) ====== */
    (function addStyle(){
      const style = document.createElement('style');
      style.textContent = '.rf-hide{display:none!important}.rf-favorite{border-left:3px solid #0ea5e9!important;padding-left:6px!important;background-color:rgba(14,165,233,0.08)!important;border-radius:4px!important;}';
      const target = document.head || document.documentElement || document.body;
      if (target) target.appendChild(style);

      // const s = document.createElement('style');
      // // 높이를 유지해 스크롤/다음 로딩이 막히지 않도록 opacity 로 숨김
      // s.textContent = '.rf-hide{opacity:0.08!important;pointer-events:none!important;}' +
      //                 '.rf-nohide{opacity:1!important;pointer-events:auto!important;}';
      // (document.head||document.documentElement||document.body).appendChild(s);
    })();

    /* ====== 룰 ====== */
    let RULES = {
      enableLikeFilter:false, minLikes:0,
      enableUserFilter:false, blockedUsers:[],
      ownerOnly:false,
      enableSearchFilter:false, searchKeyword:'',
      enableFavoriteFilter:false, favoriteUsers:[]
    };

    /* ====== 유틸 ====== */
    const q  = (el,sel)=> el?.querySelector?.(sel) || null;
    const qa = (el,sel)=> el?.querySelectorAll ? Array.from(el.querySelectorAll(sel)) : [];
    const txt= (n)=> (n?.textContent||'').trim();
    const AUTHOR_SEL = '.u_cbox_nick, .u_cbox_name, .nick, [data-author], .author';
    const TEXT_SELECTORS = [
      '.u_cbox_text_wrap',
      '.u_cbox_text',
      '.comment_text',
      '.u_cbox_contents',
      '.text_body',
      '.u_cbox_comment_box'
    ];

    function getCommentText(el){
      for (let i=0;i<TEXT_SELECTORS.length;i++){
        const target = q(el, TEXT_SELECTORS[i]);
        if (target && target.textContent) return target.textContent.trim();
      }
      const all = TEXT_SELECTORS.flatMap(sel => qa(el, sel));
      if (all.length){
        return all.map(n => (n.textContent||'').trim()).filter(Boolean).join(' ');
      }
      return (el?.textContent||'').trim();
    }

    /* ====== 댓글 아이템 수집 ====== */
    const ITEM_SELECTORS = [
      'li.u_cbox_comment',
      'div.u_cbox_comment_box',
      'li[class*="u_cbox_comment"]',
      '[data-comment-id]',
      '[data-comment-no]'
    ];
    function isItemNode(el){
      return !!(el && el.matches && ITEM_SELECTORS.some(s=>{ try{return el.matches(s);}catch(_){return false;} }));
    }
    function getItems(){
      const set = new Set();
      ITEM_SELECTORS.forEach(sel => qa(document, sel).forEach(n => set.add(n)));
      const arr = Array.from(set);
      return arr;
    }

    /* ====== 좋아요 파싱 ====== */
    function getLikeCount(el){
      const cand = q(el, '.u_cbox_cnt_recomm, .u_cbox_cnt_recommd, .comment_like_count, [data-recomm-count]');
      const raw = (cand?.getAttribute?.('data-recomm-count') || cand?.textContent || '').replace(/[^0-9]/g,'');
      return parseInt(raw||'0',10)||0;
    }

    /* ====== 주인장 판별 ====== */
    function hasOwnerBadge(el){
      // 제공된 케이스: <span class="u_cbox_ico_editor"><span class="u_cbox_txt_editor">블로그주인</span>...
      if (q(el, '.u_cbox_ico_editor, .u_cbox_txt_editor, .u_cbox_badge_author, .u_cbox_badge_blogger, .u_cbox_ico_blogger, .u_cbox_writer, .u_cbox_ico_admin')) return true;
      const scope = q(el, '.u_cbox_info, .u_cbox_name, .u_cbox_nick, .u_cbox_area') || el;
      const t = (scope.textContent||'').trim();
      if (/(블로그주인)/i.test(t)) return true;
      return false;
    }
    function getPageBlogId(){
      try{
        const u = new URL(location.href);
        const h = u.hostname.toLowerCase();
        const seg= u.pathname.split('/').filter(Boolean);
        if ((/^(m\\.)?blog\\.naver\\.com$/.test(h)) && /CommentList\\.naver/i.test(u.pathname)) {
          const bid=u.searchParams.get('blogId'); if (bid) return bid.toLowerCase();
        }
        if ((/^(m\\.)?blog\\.naver\\.com$/.test(h)) && /postview\\.naver/i.test(u.pathname)) {
          const bid=u.searchParams.get('blogId'); if (bid) return bid.toLowerCase();
        }
        if (/^m\\.blog\\.naver\\.com$/.test(h) && seg.length>=1) return seg[0].toLowerCase();
        if (/^blog\\.naver\\.com$/.test(h)     && seg.length>=1) return seg[0].toLowerCase();
      }catch(_){}
      return null;
    }
    const PAGE_BLOG_ID = getPageBlogId();
    function getCommentAuthorId(el){
      try{
        const a = q(el,'a[href*="m.blog.naver.com/"], a[href*="blog.naver.com/"]');
        if (a && a.href){
          const u = new URL(a.href, location.href);
          const h = u.hostname.toLowerCase();
          const seg= u.pathname.split('/').filter(Boolean);
          if (/^m\\.blog\\.naver\\.com$/.test(h)){ if (seg.length>=1) return seg[0].toLowerCase(); const bid=u.searchParams.get('blogId'); if (bid) return bid.toLowerCase(); }
          if (/^blog\\.naver\\.com$/.test(h))    { const bid=u.searchParams.get('blogId'); if (bid) return bid.toLowerCase(); if (seg.length>=1) return seg[0].toLowerCase(); }
        }
      }catch(_){}
      return null;
    }
    function isOwnerComment(el){
      if (hasOwnerBadge(el)) return true;
      const aid = getCommentAuthorId(el);
      if (PAGE_BLOG_ID && aid) return (PAGE_BLOG_ID === aid);
      return false;
    }

    /* ====== 스레드 확장: 루트/자식 + @타깃 부모 ====== */
    function getGroupRoot(el){
      // el 자신이 아이템이면 출발, 상위로 계속 올라가며 가장 상단의 "아이템 노드"를 찾음
      let r = el;
      while (r && r.parentElement && isItemNode(r.parentElement)) r = r.parentElement;
      return r;
    }
    function collectDescendants(root, poolSet, allItemsSet){
      // 루트 하위의 아이템 노드 전부 포함
      ITEM_SELECTORS.forEach(sel=>{
        qa(root, sel).forEach(n=>{ if (allItemsSet.has(n)) poolSet.add(n); });
      });
    }
    function findNearestPrevByAuthor(items, startIdx, authorName){
      if (!authorName) return null;
      const target = authorName.replace(/^@/,'').trim();
      for (let i=startIdx-1; i>=0; i--){
        const name = txt(q(items[i], AUTHOR_SEL));
        if (name && (name === target || name.includes(target))) return items[i];
      }
      return null;
    }

    /* ====== 롱프레스 → 차단 전달 ====== */
    (function bindLongPress(){
      if (document.__rf_lp_bound) return; document.__rf_lp_bound = true;
      let suppressClickUntil = 0;
      function fire(node){
        const name = txt(node); if (!name) return;
        try{ window.ReactNativeWebView?.postMessage(JSON.stringify({type:'LONGPRESS_AUTHOR', author:name})); }catch(_){}
        suppressClickUntil = Date.now()+400;
      }
      document.addEventListener('contextmenu', e=>{
        const n = e.target && (e.target.closest ? e.target.closest(AUTHOR_SEL) : null);
        if (!n) return; e.preventDefault(); e.stopPropagation(); fire(n);
      }, true);
      const timers = new WeakMap(); const LONG=600;
      function down(e){ const n=e.target&&e.target.closest?e.target.closest(AUTHOR_SEL):null; if(!n) return;
        clearTimeout(timers.get(n)?.id); const id = setTimeout(()=>fire(n), LONG); timers.set(n,{id});
      }
      function cancel(e){ const n=e.target&&e.target.closest?e.target.closest(AUTHOR_SEL):null; if(!n) return;
        const t=timers.get(n); if(t){ clearTimeout(t.id); timers.delete(n); }
      }
      document.addEventListener('pointerdown', down, {passive:true});
      ['pointerup','pointercancel','pointermove'].forEach(t=>document.addEventListener(t, cancel, {passive:true}));
      document.addEventListener('click', e=>{ if(Date.now()<suppressClickUntil){ e.preventDefault(); e.stopPropagation(); return false; } }, true);
    })();

    /* ====== 필터 적용 ====== */
    function applyFilters(){
      const items = getItems();
      const itemsSet = new Set(items);
      if (!items.length){ log('applyFilters:no-items'); return; }

      const blockedPatterns = Array.isArray(RULES.blockedUsers)
        ? RULES.blockedUsers.map(u => String(u || '').toLowerCase().trim()).filter(Boolean)
        : [];
      const favoritePatterns = Array.isArray(RULES.favoriteUsers)
        ? RULES.favoriteUsers.map(u => String(u || '').toLowerCase().trim()).filter(Boolean)
        : [];
      const searchTokens = (RULES.enableSearchFilter && typeof RULES.searchKeyword === 'string')
        ? RULES.searchKeyword.split(/[\s,]+/).map(t => t.trim().toLowerCase()).filter(Boolean)
        : [];

      // 1) 주인장/스레드 수집
      let owners = 0;
      const ownerThreads = new Set(); // 표시 허용 풀
      items.forEach((el, idx)=>{
        try{
          if (isOwnerComment(el)){
            owners++;
            // 루트 및 하위 모두 포함
            const root = getGroupRoot(el);
            ownerThreads.add(root);
            collectDescendants(root, ownerThreads, itemsSet);

            // @타깃이 있으면 바로 위의 해당 작성자 댓글도 포함
            const target = q(el, '.u_cbox_target_name');
            const targetName = txt(target); // 예: "@반디"
            if (targetName){
              const parent = findNearestPrevByAuthor(items, idx, targetName);
              if (parent){
                const proot = getGroupRoot(parent);
                ownerThreads.add(parent);
                ownerThreads.add(proot);
                collectDescendants(proot, ownerThreads, itemsSet);
              }
            }
          }
        }catch(_){}
      });

      const favoriteThreads = new Set();
      if (RULES.enableFavoriteFilter && favoritePatterns.length){
        items.forEach((el)=>{
          try{
            const authorName = txt(q(el, AUTHOR_SEL));
            const authorLower = (authorName || '').toLowerCase();
            const isFavoriteAuthor = !!authorLower && favoritePatterns.some(f => authorLower.includes(f));
            if (isFavoriteAuthor){
              favoriteThreads.add(el);
              collectDescendants(el, favoriteThreads, itemsSet);
            }
          }catch(_){}
        });
      }

      // 2) 각 아이템에 hide 여부 부여
      let hidden = 0;

      for (let i=0;i<items.length;i++){
        const el = items[i];
        const authorName = txt(q(el, AUTHOR_SEL));
        const authorLower = (authorName || '').toLowerCase();
        const likes = getLikeCount(el);
        const owner = isOwnerComment(el);
        const inOwnerThread = ownerThreads.has(el);
        const commentText = getCommentText(el);
        const commentLower = (commentText || '').toLowerCase();
        const isFavoriteAuthor = !!authorLower && favoritePatterns.some(f => authorLower.includes(f));
        const inFavoriteThread = favoriteThreads.has(el);

        // 1) 주인장 규칙 체크 (OR 조건으로 사용)
        const keepByOwnerRule = !!RULES.ownerOnly && (owner || inOwnerThread);

        // 2) 다른 필터 중 하나라도 활성화되어 있는지 확인
        const hasOtherFilters = 
          (RULES.enableFavoriteFilter && favoritePatterns.length > 0) ||
          (RULES.enableSearchFilter && searchTokens.length > 0) ||
          RULES.enableLikeFilter;

        // 3) 다른 필터들 체크 (AND 조건으로 중첩)
        let passesOtherFilters = true;

        // 선호 작성자 필터 (활성화되어 있으면 선호 작성자만)
        if (RULES.enableFavoriteFilter && favoritePatterns.length > 0) {
          passesOtherFilters = passesOtherFilters && (isFavoriteAuthor || inFavoriteThread);
        }

        // 검색 필터 (활성화되어 있으면 키워드 포함만)
        if (RULES.enableSearchFilter && searchTokens.length > 0) {
          const matchesSearch = searchTokens.some(token => {
            return (authorLower && authorLower.includes(token)) || commentLower.includes(token);
          });
          passesOtherFilters = passesOtherFilters && matchesSearch;
        }

        // 좋아요 필터 (활성화되어 있으면 좋아요 수 충족만)
        if (RULES.enableLikeFilter) {
          passesOtherFilters = passesOtherFilters && (likes >= (RULES.minLikes | 0));
        }

        // 4) 최종 판단
        let keep = false;
        if (RULES.ownerOnly && hasOtherFilters) {
          // 주인장 + 다른 필터: OR 조건
          keep = keepByOwnerRule || passesOtherFilters;
        } else if (RULES.ownerOnly) {
          // 주인장만: 주인장 스레드만 표시
          keep = keepByOwnerRule;
        } else if (hasOtherFilters) {
          // 다른 필터만: AND 조건으로 적용
          keep = passesOtherFilters;
        } else {
          // 아무 필터도 없음: 모두 표시
          keep = true;
        }

        // 4) 사용자 차단 (단, 주인장과 선호 작성자는 차단 대상에서 제외)
        if (keep && RULES.enableUserFilter && authorLower && !owner && !isFavoriteAuthor){
          if (blockedPatterns.some(u => authorLower.includes(u))) keep = false;
        }

        const hide = !keep;

        if (hide) {
          el.style.display = 'none';
          el.style.visibility = 'hidden';
          el.classList.add('rf-hide');
          el.classList.remove('rf-nohide');
          el.classList.remove('rf-favorite');
          hidden++;
        } else {
          el.style.display = '';
          el.style.visibility = '';
          el.classList.remove('rf-hide');
          el.classList.add('rf-nohide');
          if (isFavoriteAuthor || inFavoriteThread){
            el.classList.add('rf-favorite');
          }else{
            el.classList.remove('rf-favorite');
          }
        }
      }

      // 3) 통계
      try{
        window.ReactNativeWebView?.postMessage(JSON.stringify({
          type:'STATS',
          total: items.length, owners, hidden,
          ownerOnly: !!RULES.ownerOnly,
          ownerThreads: ownerThreads.size,
          pageHost: location.hostname, pagePath: location.pathname
        }));
      }catch(_){}
    }

    /* ====== 정착(loaded) 감지 → 디바운스 적용 ====== */
    let lastCount = -1;
    let stableTicks = 0;
    let timer = 0;

    function schedule(){
      clearTimeout(timer);
      timer = setTimeout(()=>{
        const c = getItems().length;
        if (c === lastCount) stableTicks++; else { stableTicks=0; lastCount=c; }
        // 2번 연속 동일하면 정착으로 간주(약 300~400ms)
        if (stableTicks >= 2){
          applyFilters();
          // 이후에도 변화가 생기면 다시 적용
        }else{
          schedule();
        }
      }, 200);
    }

    new MutationObserver(()=>{ schedule(); }).observe(document, {childList:true, subtree:true});
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', schedule, { once:true });
    } else {
      schedule();
    }

    /* ====== RN → 룰 반영 엔트리 ====== */
    window.__RF_SET_RULES = function(json){
      try{
        const next = JSON.parse(json||'{}')||{};
        Object.assign(RULES, next);
        schedule(); // 룰 바뀌면 다시 적용(정착 판단 포함)
      }catch(_){}
    };

    // READY
    try{ window.ReactNativeWebView?.postMessage(JSON.stringify({type:'READY'})); }catch(_){}

  }catch(e){
    try{ window.ReactNativeWebView?.postMessage(JSON.stringify({type:'ERROR', message:String(e)})); }catch(_){}
  }
})();`;
