export const DOM_FILTER_IIFE_FILTERS = `
(function(){
  /* ====== 작은 로거 ====== */
  function log(t, d){ try{ window.ReactNativeWebView?.postMessage(JSON.stringify({type:'DEBUG', tag:'FILTER', t, d, ts:Date.now()})); }catch(_){} }
  const DEBUG_CACHE = Object.create(null);
  function logOnce(t, d){
    try{
      const serialized = JSON.stringify(d || {});
      if (DEBUG_CACHE[t] === serialized) return;
      DEBUG_CACHE[t] = serialized;
    }catch(_){}
    log(t, d);
  }

  try{
    /* ====== 스타일: ghost hide (무한스크롤 보호) ====== */
    (function addStyle(){
      const style = document.createElement('style');
      style.textContent = '.rf-hide{display:none!important}.rf-post-hide{visibility:hidden!important;opacity:0!important;pointer-events:none!important}.rf-favorite{border-left:3px solid #0ea5e9!important;padding-left:6px!important;background-color:rgba(14,165,233,0.08)!important;border-radius:4px!important;}';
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
      enablePostSearchFilter:false, postSearchKeyword:'',
      enablePostSearchDeepScan:false,
      enableFavoriteFilter:false, favoriteUsers:[]
    };

    /* ====== 유틸 ====== */
    const q  = (el,sel)=> el?.querySelector?.(sel) || null;
    const qa = (el,sel)=> el?.querySelectorAll ? Array.from(el.querySelectorAll(sel)) : [];
    const txt= (n)=> (n?.textContent||'').trim();
    const normalizeUnicode = (s)=>{
      try{
        const value = String(s || '');
        return typeof value.normalize === 'function' ? value.normalize('NFC') : value;
      }catch(_){}
      return String(s || '');
    };
    const cleanText = (s)=> normalizeUnicode(s).replace(/\s+/g, ' ').trim();
    const norm= (s)=> normalizeUnicode(s).replace(/\s+/g, '').trim().toLowerCase();
    const clipText = (s, max = 120)=>{
      const value = cleanText(s);
      if (!value || value.length <= max) return value;
      return value.slice(0, Math.max(0, max - 3)) + '...';
    };
    const PROMO_TEXT_TOKENS = ['당신을위한추천글', '추천글', '추천포스트', '추천콘텐츠', '핫토픽', 'hottopic'];
    const HOT_TOPIC_PATTERNS = [/hot\\s*topic/i, /hottopic/i, /핫\\s*토픽/i, /핫토픽/i];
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

    function hasPromoText(scope){
      try{
        const all = norm(scope?.textContent || '');
        if (!all) return false;
        // 사용자가 유지하기로 한 카드는 제외
        if (all.includes('내이웃이반응한글')) return false;
        // HOT TOPIC 변형 우선 탐지
        if (HOT_TOPIC_PATTERNS.some((re)=> re.test(all))) return true;
        return PROMO_TEXT_TOKENS.some((token)=> all.includes(token));
      }catch(_){}
      return false;
    }

    // 댓글 사이에 섞여 나오는 추천/광고성 카드 제외
    function isNeighborPromoItem(el){
      try{
        if (!hasPromoText(el)) return false;
        return hasNeighborAddCta(el);
      }catch(_){}
      return false;
    }

    function hasNeighborAddCta(scope){
      try{
        const cands = qa(scope, 'button, a, [role="button"], span, input[type="button"], input[type="submit"], [aria-label], [title]');
        for (let i=0;i<cands.length;i++){
          const n = cands[i];
          const t = norm(
            txt(n) ||
            n?.getAttribute?.('aria-label') ||
            n?.getAttribute?.('title') ||
            n?.getAttribute?.('value')
          );
          if (!t) continue;
          if (t === '이웃추가' || t === '서로이웃추가' || t.includes('이웃추가')) return true;
        }
      }catch(_){}
      return false;
    }

    function isNeighborPromoCard(scope){
      try{
        if (!scope) return false;
        if (!hasPromoText(scope)) return false;
        if (hasNeighborAddCta(scope)) return true;
      }catch(_){}
      return false;
    }

    function hasCommentNodes(scope){
      return !!q(scope, 'li.u_cbox_comment, div.u_cbox_comment_box, li[class*="u_cbox_comment"], [data-comment-id], [data-comment-no], .u_cbox_comment');
    }

    function findPromoContainer(start){
      let node = start;
      let best = null;
      for (let i=0;i<10 && node;i++){
        if (node === document.body || node === document.documentElement) break;
        if (isNeighborPromoCard(node) && isSafePromoContainer(node)) best = node;
        if (hasCommentNodes(node)) break;
        node = node.parentElement;
      }
      return best;
    }

    function isSafePromoContainer(node){
      try{
        if (!node) return false;
        const tag = (node.tagName || '').toLowerCase();
        if (tag === 'html' || tag === 'body') return false;
        if ((node.id || '').toLowerCase() === 'root') return false;
        const textLen = (txt(node) || '').length;
        const childCount = node.childElementCount || 0;
        // 페이지 루트/대형 래퍼 오탐 방지
        if (textLen > 800) return false;
        if (childCount > 40) return false;
        return true;
      }catch(_){}
      return false;
    }

    function nodeHint(node){
      try{
        if (!node) return null;
        const tag = (node.tagName || '').toLowerCase();
        const id = node.id ? ('#' + node.id) : '';
        const cls = typeof node.className === 'string' ? ('.' + node.className.trim().split(/\s+/).slice(0,3).join('.')) : '';
        const text = txt(node).replace(/\s+/g, ' ').slice(0, 80);
        return { tag, id, cls, text };
      }catch(_){}
      return null;
    }

    function hasHotTopicText(scope){
      try{
        const t = (scope?.textContent || '').trim();
        if (!t) return false;
        return HOT_TOPIC_PATTERNS.some((re)=> re.test(t));
      }catch(_){}
      return false;
    }

    function scanHotTopicCandidates(docs){
      const out = { count:0, withCta:0, samples:[] };
      const seen = new Set();
      try{
        docs.forEach((doc)=>{
          try{
            const nodes = qa(doc, 'div, section, article, li, p, span, strong, h2, h3, h4, a');
            nodes.forEach((node)=>{
              if (!hasHotTopicText(node)) return;
              const seed = node.closest?.('li, article, section, div') || node.parentElement || node;
              const key =
                (seed?.tagName || '') + '|' +
                (seed?.id || '') + '|' +
                (typeof seed?.className === 'string' ? seed.className : '') + '|' +
                (txt(seed).slice(0, 120) || '');
              if (seen.has(key)) return;
              seen.add(key);

              out.count++;
              const c1 = seed;
              const c2 = c1?.parentElement || null;
              const c3 = c2?.parentElement || null;
              const hasCta = hasNeighborAddCta(c1) || hasNeighborAddCta(c2) || hasNeighborAddCta(c3);
              if (hasCta) out.withCta++;
              if (out.samples.length < 5){
                out.samples.push({
                  node: nodeHint(node),
                  container: nodeHint(seed),
                  hasCtaNear: hasCta
                });
              }
            });
          }catch(_){}
        });
      }catch(_){}
      return out;
    }

    let lastPromoDiagAt = 0;
    let lastHotTopicDiagAt = 0;
    function hideNeighborPromoCards(){
      const diag = {
        hidden:0, markerNodes:0, addCtaNodes:0, seedNodes:0, docCount:0,
        matchedSeeds:0, unmatchedSeeds:0,
        samples:[], unmatchedSamples:[]
      };
      const hiddenSet = new Set();
      const docs = [document];

      // same-origin iframe까지 스캔
      try{
        qa(document, 'iframe').forEach((fr)=>{
          try{
            const d = fr.contentDocument || fr.contentWindow?.document;
            if (d && d.body) docs.push(d);
          }catch(_){}
        });
      }catch(_){}

      docs.forEach((doc)=>{
        try{
          diag.docCount++;
          const dqa = (root, sel)=> root?.querySelectorAll ? Array.from(root.querySelectorAll(sel)) : [];
          const dtxt = (n)=> (n?.textContent||'').trim();

          const textMarkerNodes = dqa(doc, 'div, section, article, li, p, span, strong').filter((n)=> hasPromoText(n));
          const addCtaNodes = dqa(doc, 'button, a, [role="button"], span, input[type="button"], input[type="submit"], [aria-label], [title]').filter((n)=>{
            const t = norm(
              dtxt(n) ||
              n?.getAttribute?.('aria-label') ||
              n?.getAttribute?.('title') ||
              n?.getAttribute?.('value')
            );
            return t === '이웃추가' || t === '서로이웃추가' || t.includes('이웃추가');
          });
          const seeds = [...textMarkerNodes, ...addCtaNodes];

          diag.markerNodes += textMarkerNodes.length;
          diag.addCtaNodes += addCtaNodes.length;
          diag.seedNodes += seeds.length;

          seeds.forEach((node)=>{
            const seed = node.closest?.('li, article, section, div') || node.parentElement || node;
            const container = findPromoContainer(seed);
            if (!container){
              diag.unmatchedSeeds++;
              if (diag.unmatchedSamples.length < 5){
                diag.unmatchedSamples.push({
                  seed: nodeHint(seed),
                  hasPromoTextOnSeed: hasPromoText(seed),
                  hasNeighborAddCtaOnSeed: hasNeighborAddCta(seed)
                });
              }
              return;
            }
            diag.matchedSeeds++;
            if (hiddenSet.has(container)) return;
            container.style.display = 'none';
            container.style.visibility = 'hidden';
            container.classList.add('rf-hide');
            hiddenSet.add(container);
            if (diag.samples.length < 3){
              diag.samples.push((txt(container) || '').slice(0, 80));
            }
            diag.hidden++;
          });
        }catch(_){}
      });

      const hotTopicDiag = scanHotTopicCandidates(docs);
      diag.hotTopic = hotTopicDiag;

      const now = Date.now();
      if (
        diag.hidden > 0 ||
        diag.markerNodes > 0 ||
        diag.addCtaNodes > 0 ||
        (now - lastPromoDiagAt) > 5000
      ){
        diag.page = { host: location.hostname, path: location.pathname };
        log('promo-scan', diag);
        lastPromoDiagAt = now;
      }
      if (hotTopicDiag.count > 0 || (now - lastHotTopicDiagAt) > 5000){
        log('hot-topic-scan', {
          count: hotTopicDiag.count,
          withCta: hotTopicDiag.withCta,
          samples: hotTopicDiag.samples,
          page: { host: location.hostname, path: location.pathname }
        });
        lastHotTopicDiagAt = now;
      }
      return diag;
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

    function isCommentPage(){
      try{
        return /CommentList\\.naver/i.test(location.pathname || '');
      }catch(_){}
      return false;
    }

    function isPostDetailPage(){
      try{
        const u = new URL(location.href);
        const path = u.pathname || '';
        if (/CommentList\\.naver/i.test(path)) return false;
        if (/postview\\.naver/i.test(path)) return true;
        if (/^m\\.blog\\.naver\\.com$/i.test(u.hostname || '')) {
          const seg = path.split('/').filter(Boolean);
          if (seg.length >= 2 && /^\\d{6,}$/.test(seg[seg.length - 1])) return true;
        }
      }catch(_){}
      return false;
    }

    function isBlogHost(host){
      return /(^|\\.)blog\\.naver\\.com$/i.test(String(host || ''));
    }

    function hasPostListUrlHint(rawUrl){
      try{
        const u = new URL(rawUrl || location.href, location.href);
        const host = (u.hostname || '').toLowerCase();
        const path = u.pathname || '';
        const seg = path.split('/').filter(Boolean);
        if (!isBlogHost(host)) return false;
        if (/FeedList\\.naver|PostList\\.naver|BlogHome\\.naver|MyLogPostList\\.naver/i.test(path)) return true;
        if ((/^m\\.blog\\.naver\\.com$/.test(host) || /^blog\\.naver\\.com$/.test(host)) && seg.length === 1) return true;
      }catch(_){}
      return false;
    }

    function countRenderablePostCards(limit){
      let count = 0;
      const target = Math.max(1, Number(limit) || 1);
      try{
        qa(document, 'a[href]').some((anchor)=>{
          try{
            const href = anchor?.getAttribute?.('href') || anchor?.href || '';
            if (!isPostHref(href)) return false;
            const card = findPostContainer(anchor) || findVisiblePostAncestor(anchor);
            if (!card) return false;
            count++;
            return count >= target;
          }catch(_){}
          return false;
        });
      }catch(_){}
      return count;
    }

    function isPostSearchPage(){
      try{
        if (isCommentPage() || isPostDetailPage()) return false;
        if (!isBlogHost(location.hostname)) return false;
        if (!hasPostListUrlHint(location.href)) return false;
        return countRenderablePostCards(1) > 0;
      }catch(_){}
      return false;
    }

    function getPostSearchPageState(){
      return {
        href: clipText(location.href, 180),
        host: location.hostname,
        path: location.pathname,
        isCommentPage: isCommentPage(),
        isPostDetailPage: isPostDetailPage(),
        isPostSearchPage: isPostSearchPage()
      };
    }

    function isPostHref(rawHref){
      try{
        const href = String(rawHref || '').trim();
        if (!href) return false;
        const u = new URL(href, location.href);
        const host = (u.hostname || '').toLowerCase();
        const path = u.pathname || '';
        const seg = path.split('/').filter(Boolean);

        if (!/(^|\\.)blog\\.naver\\.com$/.test(host)) return false;
        if (/CommentList\\.naver/i.test(path)) return false;
        if (/postview\\.naver/i.test(path)) return true;
        if (u.searchParams.get('logNo')) return true;
        if (/^m\\.blog\\.naver\\.com$/.test(host)) {
          return seg.length >= 2 && /^\\d{6,}$/.test(seg[seg.length - 1]);
        }
        if (/^blog\\.naver\\.com$/.test(host)) {
          return seg.length >= 2 && /^\\d{6,}$/.test(seg[seg.length - 1]);
        }
      }catch(_){}
      return false;
    }

    function normalizePostHref(rawHref){
      try{
        const href = String(rawHref || '').trim();
        if (!href) return '';
        const u = new URL(href, location.href);
        if (!isPostHref(u.href)) return '';

        const host = (u.hostname || '').toLowerCase();
        const path = u.pathname || '';
        const seg = path.split('/').filter(Boolean);
        const logNo = cleanText(u.searchParams.get('logNo') || '');
        const blogId = cleanText(u.searchParams.get('blogId') || '');

        if (blogId && logNo) return blogId + '/' + logNo;
        if (/^m\\.blog\\.naver\\.com$/.test(host) || /^blog\\.naver\\.com$/.test(host)) {
          if (seg.length >= 2 && /^\\d{6,}$/.test(seg[seg.length - 1])) {
            return seg[seg.length - 2] + '/' + seg[seg.length - 1];
          }
        }
        return host + path + (logNo ? ('?logNo=' + logNo) : '');
      }catch(_){}
      return '';
    }

    function getNodeBox(node){
      try{
        if (!node) return { width: 0, height: 0, source: 'none' };

        const rect = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
        const rectWidth = Math.round(rect?.width || 0);
        const rectHeight = Math.round(rect?.height || 0);
        if (rectWidth > 0 && rectHeight > 0) {
          return { width: rectWidth, height: rectHeight, source: 'rect' };
        }

        const offsetWidth = Math.round(Number(node?.offsetWidth) || 0);
        const offsetHeight = Math.round(Number(node?.offsetHeight) || 0);
        if (offsetWidth > 0 && offsetHeight > 0) {
          return { width: offsetWidth, height: offsetHeight, source: 'offset' };
        }

        const scrollWidth = Math.round(Number(node?.scrollWidth) || 0);
        const scrollHeight = Math.round(Number(node?.scrollHeight) || 0);
        if (scrollWidth > 0 && scrollHeight > 0) {
          return { width: scrollWidth, height: scrollHeight, source: 'scroll' };
        }

        let maxWidth = 0;
        let maxHeight = 0;
        let seenPositiveChild = 0;
        qa(node, 'img, a[href], button, [role="button"], strong, h2, h3, p, span, div').forEach((child)=>{
          if (seenPositiveChild >= 16) return;
          try{
            const style = window.getComputedStyle ? window.getComputedStyle(child) : null;
            if (style && (style.display === 'none' || style.visibility === 'hidden')) return;
            const childRect = child?.getBoundingClientRect ? child.getBoundingClientRect() : null;
            const childWidth = Math.round(childRect?.width || Number(child?.offsetWidth) || Number(child?.scrollWidth) || 0);
            const childHeight = Math.round(childRect?.height || Number(child?.offsetHeight) || Number(child?.scrollHeight) || 0);
            if (childWidth <= 0 || childHeight <= 0) return;
            seenPositiveChild++;
            if (childWidth > maxWidth) maxWidth = childWidth;
            if (childHeight > maxHeight) maxHeight = childHeight;
          }catch(_){}
        });
        if (maxWidth > 0 && maxHeight > 0) {
          return { width: maxWidth, height: maxHeight, source: 'desc' };
        }
      }catch(_){}
      return { width: 0, height: 0, source: 'none' };
    }

    function isVisibleNode(node){
      try{
        if (!node) return false;
        if (node?.getAttribute?.('data-rf-post-hidden') === '1') return true;
        const style = window.getComputedStyle ? window.getComputedStyle(node) : null;
        if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
        const box = getNodeBox(node);
        return box.width > 0 && box.height > 0;
      }catch(_){}
      return true;
    }

    function isSafePostContainer(node){
      try{
        if (!node) return false;
        const tag = (node.tagName || '').toLowerCase();
        if (tag === 'html' || tag === 'body') return false;
        if (!/^(article|li|div|section)$/i.test(tag)) return false;
        if ((node.id || '').toLowerCase() === 'root') return false;
        if (hasCommentNodes(node)) return false;

        const textLen = cleanText(txt(node)).length;
        const childCount = node.childElementCount || 0;
        const linkCount = qa(node, 'a[href]').length;
        if (textLen < 8) return false;
        if (textLen > 5000) return false;
        if (childCount > 60) return false;
        if (linkCount > 30) return false;
        return true;
      }catch(_){}
      return false;
    }

    function countPostLinks(node){
      try{
        const unique = new Set();
        qa(node, 'a[href]').forEach((anchor)=> {
          try{
            const normalized = normalizePostHref(anchor?.getAttribute?.('href') || anchor?.href || '');
            if (normalized) unique.add(normalized);
          }catch(_){}
        });
        return unique.size;
      }catch(_){}
      return 0;
    }

    function hasPostCardHint(node){
      try{
        const hint = ((node.id || '') + ' ' + (typeof node.className === 'string' ? node.className : '')).toLowerCase();
        return /feed|list|item|card|post|article|wrap|box|inner|group|unit|contents|content|thumb|summary|section/.test(hint);
      }catch(_){}
      return false;
    }

    function scorePostContainer(node, anchor){
      let score = 0;
      try{
        const tag = (node.tagName || '').toLowerCase();
        const hint = ((node.id || '') + ' ' + (typeof node.className === 'string' ? node.className : '')).toLowerCase();
        const textLen = cleanText(txt(node)).length;
        const linkCount = qa(node, 'a[href]').length;
        const postLinkCount = countPostLinks(node);

        if (tag === 'article') score += 60;
        else if (tag === 'li') score += 50;
        else if (tag === 'section') score += 44;
        else if (tag === 'div') score += 30;

        if (/feed|list|item|card|post|article|wrap|box|inner|group|unit|contents|content/.test(hint)) {
          score += 20;
        }
        if (node.contains(anchor)) score += 12;
        if (textLen >= 20 && textLen <= 500) score += 20;
        else if (textLen <= 900) score += 10;
        if (linkCount >= 1 && linkCount <= 6) score += 14;
        else if (linkCount <= 12) score += 8;
        if (postLinkCount === 1) score += 30;
        else if (postLinkCount > 1 && postLinkCount <= 3) score += 12;
        else if (postLinkCount > 3) score -= 24;
        if (q(node, 'img')) score += 4;
        if (q(node, 'strong, h2, h3, [class*="title"], [class*="subject"], [class*="tit"]')) score += 10;
      }catch(_){}
      return score;
    }

    function findPostContainer(anchor){
      let fastNode = anchor;
      for (let depth = 0; depth < 6 && fastNode; depth++, fastNode = fastNode.parentElement){
        if (!isSafePostContainer(fastNode)) continue;

        const postLinkCount = countPostLinks(fastNode);
        const textLen = cleanText(txt(fastNode)).length;
        const box = getNodeBox(fastNode);
        if (
          postLinkCount === 1 &&
          box.width >= 240 &&
          box.height >= 160 &&
          box.height <= 900 &&
          hasPostCardHint(fastNode)
        ) return fastNode;
        if (postLinkCount === 1 && textLen <= 520) return fastNode;
        if (postLinkCount > 0 && postLinkCount <= 2 && textLen <= 360 && hasPostCardHint(fastNode)) return fastNode;
      }

      let node = anchor;
      let best = null;
      let bestScore = -1;
      for (let depth = 0; depth < 8 && node; depth++, node = node.parentElement){
        if (!isSafePostContainer(node)) continue;
        const score = scorePostContainer(node, anchor);
        if (score > bestScore){
          bestScore = score;
          best = node;
        }
      }
      return best;
    }

    function findVisiblePostAncestor(start){
      let node = start;
      for (let depth = 0; depth < 8 && node; depth++, node = node.parentElement){
        if (!isSafePostContainer(node)) continue;
        const textLen = cleanText(txt(node)).length;
        const postLinkCount = countPostLinks(node);
        const linkCount = qa(node, 'a[href]').length;
        const visible = isVisibleNode(node);
        const box = getNodeBox(node);
        if (!visible) continue;
        if (textLen < 12 || textLen > 5000) continue;
        if (postLinkCount > 2) continue;
        if (linkCount > 12) continue;
        if (box.width < 220 || box.height < 120 || box.height > 1200) continue;
        return node;
      }
      return null;
    }

    function pickTextBySelectors(scope, selectors){
      for (let i = 0; i < selectors.length; i++){
        const nodes = qa(scope, selectors[i]);
        for (let j = 0; j < nodes.length; j++){
          const node = nodes[j];
          const value = cleanText(
            txt(node) ||
            node?.getAttribute?.('data-author') ||
            node?.getAttribute?.('aria-label') ||
            node?.getAttribute?.('title')
          );
          if (!value) continue;
          if (value.length > 120) continue;
          return value;
        }
      }
      return '';
    }

    function getNodeHint(node){
      try{
        return (((node?.id || '') + ' ' + (typeof node?.className === 'string' ? node.className : '')).toLowerCase());
      }catch(_){}
      return '';
    }

    function isLikelyTitleFragmentNode(node){
      const hint = getNodeHint(node);
      return /title|subject|tit|headline|ellipsis|lineclamp|text_main|text_title/.test(hint);
    }

    function isLikelySummaryFragmentNode(node){
      const hint = getNodeHint(node);
      return /summary|desc|preview|excerpt|body|content|text_sub|sub_text|subcopy|meta|date|time|profile|author|nick|writer|blogger/.test(hint);
    }

    function getTextAreaTitle(area){
      try{
        const directChildren = Array.from(area?.children || [])
          .map((child)=> ({
            node: child,
            value: cleanText(txt(child))
          }))
          .filter((item)=> item.value.length >= 2 && item.value.length <= 120);

        function joinTitleFragments(startIndex){
          const fragments = [];
          for (let i = startIndex; i < directChildren.length && fragments.length < 4; i++){
            const item = directChildren[i];
            const value = item.value;
            if (!value) continue;

            const hint = getNodeHint(item.node);
            if (/author|nick|writer|profile|meta|date|time/.test(hint) && value.length <= 24) {
              if (fragments.length > 0) break;
              continue;
            }
            if (isLikelySummaryFragmentNode(item.node)) {
              if (fragments.length > 0) break;
              continue;
            }

            if (fragments.length === 0){
              fragments.push(value);
              continue;
            }

            const combined = (fragments.join(' ') + ' ' + value).trim();
            const startsWithJoiner = /^[([{'"“‘]|feat\\b|ft\\b|ver\\b|part\\b|ep\\b/i.test(value);
            const currentShort = fragments.join(' ').length <= 40;
            const nextShort = value.length <= 40;
            if ((startsWithJoiner || isLikelyTitleFragmentNode(item.node) || (currentShort && nextShort)) && combined.length <= 120){
              fragments.push(value);
              continue;
            }
            break;
          }
          return fragments.join(' ').trim();
        }

        const firstTitleIndex = directChildren.findIndex((item)=> isLikelyTitleFragmentNode(item.node));
        if (firstTitleIndex >= 0){
          const titled = joinTitleFragments(firstTitleIndex);
          if (titled.length >= 4) return titled;
        }

        for (let i = 0; i < directChildren.length; i++){
          const item = directChildren[i];
          if (!isLikelyTitleFragmentNode(item.node)) continue;
          return item.value;
        }

        const joined = joinTitleFragments(0);
        if (joined.length >= 4) return joined;
      }catch(_){}
      return '';
    }

    function getJoinedTitleAroundNode(node){
      try{
        const ownText = cleanText(txt(node));
        const parent = node?.parentElement;
        if (!parent) return ownText;

        const siblings = Array.from(parent.children || [])
          .map((child)=> ({
            node: child,
            value: cleanText(txt(child))
          }))
          .filter((item)=> item.value.length >= 1 && item.value.length <= 120);
        const startIndex = siblings.findIndex((item)=> item.node === node);
        if (startIndex < 0) return ownText;

        const fragments = [];
        for (let i = startIndex; i < siblings.length && fragments.length < 4; i++){
          const item = siblings[i];
          const value = item.value;
          if (!value) continue;

          const hint = getNodeHint(item.node);
          if (/author|nick|writer|profile|meta|date|time/.test(hint) && value.length <= 24) {
            if (fragments.length > 0) break;
            continue;
          }
          if (isLikelySummaryFragmentNode(item.node)) {
            if (fragments.length > 0) break;
            continue;
          }

          if (fragments.length === 0){
            fragments.push(value);
            continue;
          }

          const combined = (fragments.join(' ') + ' ' + value).trim();
          const startsWithJoiner = /^[([{'"“‘]|feat\\b|ft\\b|ver\\b|part\\b|ep\\b/i.test(value);
          const currentShort = fragments.join(' ').length <= 40;
          const nextShort = value.length <= 40;
          if ((startsWithJoiner || isLikelyTitleFragmentNode(item.node) || (currentShort && nextShort)) && combined.length <= 120){
            fragments.push(value);
            continue;
          }
          break;
        }

        const joined = fragments.join(' ').trim();
        if (joined.length >= Math.max(4, ownText.length)) return joined;
        return ownText;
      }catch(_){}
      return cleanText(txt(node));
    }

    function getPostCardTitle(card){
      const textAreaNodes = qa(card, 'a[class*="text_area"], div[class*="text_area"], section[class*="text_area"]');
      for (let i = 0; i < textAreaNodes.length; i++){
        const area = textAreaNodes[i];
        const areaTitle = getTextAreaTitle(area);
        if (areaTitle) return areaTitle;
      }

      const titleSelectors = [
        '[class*="title"]',
        '[class*="subject"]',
        '[class*="tit"]',
        'strong',
        'h2',
        'h3'
      ];
      for (let i = 0; i < titleSelectors.length; i++){
        const nodes = qa(card, titleSelectors[i]);
        for (let j = 0; j < nodes.length; j++){
          const joined = getJoinedTitleAroundNode(nodes[j]);
          if (joined) return joined;
        }
      }

      const postLinks = qa(card, 'a[href]')
        .filter((node)=> isPostHref(node?.getAttribute?.('href') || node?.href))
        .map((node)=> {
          const value = cleanText(txt(node));
          const hint = (((node?.id || '') + ' ' + (typeof node?.className === 'string' ? node.className : '')).toLowerCase());
          return { value, hint };
        })
        .filter((item)=> item.value.length >= 4 && item.value.length <= 120)
        .sort((a, b)=> {
          const aScore = (/title|subject|tit|headline|ellipsis/.test(a.hint) ? 50 : 0) + a.value.length;
          const bScore = (/title|subject|tit|headline|ellipsis/.test(b.hint) ? 50 : 0) + b.value.length;
          return bScore - aScore;
        })
        .map((item)=> item.value)
        .filter(Boolean)
        .filter((value, index, arr)=> arr.indexOf(value) === index);
      if (postLinks.length > 0) return postLinks[0];

      return '';
    }

    function getBlogHomeIdFromHref(rawHref){
      try{
        const href = String(rawHref || '').trim();
        if (!href) return '';
        const u = new URL(href, location.href);
        const host = (u.hostname || '').toLowerCase();
        const path = u.pathname || '';
        const seg = path.split('/').filter(Boolean);

        if (!/(^|\\.)blog\\.naver\\.com$/.test(host)) return '';
        if (/CommentList\\.naver/i.test(path)) return '';
        if (/postview\\.naver/i.test(path)) return '';
        if (u.searchParams.get('logNo')) return '';
        if (seg.length === 1) return seg[0];
      }catch(_){}
      return '';
    }

    function getPostCardAuthor(card){
      const fromSelectors = pickTextBySelectors(card, [
        '[data-author]',
        '[class*="blog_name"]',
        '[class*="author"]',
        '[class*="nickname"]',
        '[class*="nick"]',
        '[class*="writer"]',
        '[class*="blogger"]',
        '[class*="user"]'
      ]);
      if (fromSelectors) return fromSelectors;

      const authorLinks = qa(card, 'a[href]')
        .map((node)=> {
          const href = node?.getAttribute?.('href') || node?.href || '';
          const text = cleanText(txt(node));
          const hint = (((node?.id || '') + ' ' + (typeof node?.className === 'string' ? node.className : '')).toLowerCase());
          const blogId = getBlogHomeIdFromHref(href);
          const score =
            (blogId ? 60 : 0) +
            (/author|nick|writer|blogger|user|name|profile/.test(hint) ? 30 : 0) +
            (text && text.length >= 2 && text.length <= 24 ? 10 : 0);
          return { text, blogId, score };
        })
        .filter((item)=> item.score > 0)
        .sort((a, b)=> b.score - a.score);
      if (authorLinks.length > 0) {
        return authorLinks[0].text || authorLinks[0].blogId || '';
      }

      return '';
    }

    function getPostCardSearchFields(card){
      const title = cleanText(getPostCardTitle(card));
      const author = cleanText(getPostCardAuthor(card));
      const fields = [title, author]
        .filter(Boolean)
        .filter((value, index, arr)=> arr.indexOf(value) === index);

      return {
        title,
        author,
        fields
      };
    }

    function describeNode(node){
      try{
        const box = getNodeBox(node);
        return {
          tag: ((node?.tagName || '') + '').toLowerCase(),
          id: clipText(node?.id || '', 48),
          className: clipText(typeof node?.className === 'string' ? node.className : '', 140),
          text: clipText(txt(node), 120),
          linkCount: qa(node, 'a[href]').length,
          postLinkCount: countPostLinks(node),
          childCount: node?.childElementCount || 0,
          rect: {
            width: box.width,
            height: box.height,
            source: box.source
          }
        };
      }catch(_){}
      return null;
    }

    function summarizePostCard(card){
      const info = getPostCardSearchFields(card);
      const postLinks = qa(card, 'a[href]')
        .map((node)=> node?.getAttribute?.('href') || node?.href || '')
        .filter((href)=> isPostHref(href))
        .map((href)=> clipText(href, 120))
        .filter(Boolean)
        .filter((value, index, arr)=> arr.indexOf(value) === index)
        .slice(0, 3);

      return {
        node: describeNode(card),
        title: clipText(info.title, 80),
        author: clipText(info.author, 48),
        fields: info.fields.slice(0, 5).map((value)=> clipText(value, 48)),
        postLinks
      };
    }

    function traceAnchorChain(anchor){
      const out = [];
      try{
        let node = anchor;
        for (let depth = 0; depth < 8 && node; depth++, node = node.parentElement){
          const box = getNodeBox(node);
          out.push({
            depth,
            tag: ((node?.tagName || '') + '').toLowerCase(),
            id: clipText(node?.id || '', 48),
            className: clipText(typeof node?.className === 'string' ? node.className : '', 120),
            text: clipText(txt(node), 80),
            textLen: cleanText(txt(node)).length,
            childCount: node?.childElementCount || 0,
            linkCount: qa(node, 'a[href]').length,
            postLinkCount: countPostLinks(node),
            visible: isVisibleNode(node),
            safe: isSafePostContainer(node),
            score: scorePostContainer(node, anchor),
            rect: {
              width: box.width,
              height: box.height,
              source: box.source
            }
          });
        }
      }catch(_){}
      return out;
    }

    function pushUniqueCard(cards, node){
      try{
        if (!node) return;
        for (let i = 0; i < cards.length; i++){
          const existing = cards[i];
          if (existing === node) return;
          if (existing.contains && existing.contains(node)) {
            cards[i] = node;
            return;
          }
          if (node.contains && node.contains(existing)) {
            return;
          }
        }
        cards.push(node);
      }catch(_){}
    }

    function getManagedPostCards(){
      const cards = [];
      try{
        qa(document, '[data-rf-post-card="1"], [data-rf-post-hidden="1"]').forEach((node)=>{
          pushUniqueCard(cards, node);
        });
      }catch(_){}
      return cards;
    }

    function showManagedPostCard(card){
      try{
        if (!card) return;
        card.setAttribute('data-rf-post-card', '1');
        card.style.display = '';
        card.style.visibility = '';
        card.style.opacity = '';
        card.style.pointerEvents = '';
        card.removeAttribute('data-rf-post-hidden');
        card.classList.remove('rf-hide');
        card.classList.remove('rf-post-hide');
      }catch(_){}
    }

    function hideManagedPostCard(card){
      try{
        if (!card) return;
        card.setAttribute('data-rf-post-card', '1');
        card.style.display = '';
        card.style.visibility = 'hidden';
        card.style.opacity = '0';
        card.style.pointerEvents = 'none';
        card.setAttribute('data-rf-post-hidden', '1');
        card.classList.remove('rf-hide');
        card.classList.add('rf-post-hide');
      }catch(_){}
    }

    function isManagedPostCardHidden(card){
      try{
        if (!card) return true;
        if (card?.getAttribute?.('data-rf-post-hidden') === '1') return true;
        const style = window.getComputedStyle ? window.getComputedStyle(card) : null;
        if (style && (style.display === 'none' || style.visibility === 'hidden')) return true;
      }catch(_){}
      return false;
    }

    function isScrollableNode(node){
      try{
        if (!node || node === document.body || node === document.documentElement) return false;
        const style = window.getComputedStyle ? window.getComputedStyle(node) : null;
        const overflowY = ((style?.overflowY || '') + ' ' + (style?.overflow || '')).toLowerCase();
        const clientHeight = Number(node?.clientHeight || 0);
        const scrollHeight = Number(node?.scrollHeight || 0);
        if (scrollHeight <= clientHeight + 8) return false;
        return /(auto|scroll|overlay)/.test(overflowY);
      }catch(_){}
      return false;
    }

    function getScrollContextFromNode(node){
      try{
        let current = node?.parentElement || null;
        while (current) {
          if (isScrollableNode(current)) {
            return { kind: 'element', el: current };
          }
          current = current.parentElement;
        }
      }catch(_){}
      return {
        kind: 'window',
        el: document.scrollingElement || document.documentElement || document.body
      };
    }

    function getPostSearchScrollContext(cards){
      try{
        for (let i = 0; i < cards.length; i++){
          const card = cards[i];
          if (!card || isManagedPostCardHidden(card)) continue;
          return getScrollContextFromNode(card);
        }
        for (let i = 0; i < cards.length; i++){
          const card = cards[i];
          if (!card) continue;
          return getScrollContextFromNode(card);
        }
      }catch(_){}
      return {
        kind: 'window',
        el: document.scrollingElement || document.documentElement || document.body
      };
    }

    function readScrollTop(scrollCtx){
      try{
        if (scrollCtx?.kind === 'element') {
          return Math.max(0, Number(scrollCtx?.el?.scrollTop || 0));
        }
        return Math.max(0, Number(window.scrollY || window.pageYOffset || scrollCtx?.el?.scrollTop || 0));
      }catch(_){}
      return 0;
    }

    function readViewportHeight(scrollCtx){
      try{
        if (scrollCtx?.kind === 'element') {
          return Math.max(0, Number(scrollCtx?.el?.clientHeight || 0));
        }
        return Math.max(0, Number(window.innerHeight || document.documentElement?.clientHeight || 0));
      }catch(_){}
      return 0;
    }

    function readScrollHeight(scrollCtx){
      try{
        if (scrollCtx?.kind === 'element') {
          return Math.max(
            Number(scrollCtx?.el?.scrollHeight || 0),
            Number(scrollCtx?.el?.clientHeight || 0)
          );
        }
        const scrollEl = scrollCtx?.el || document.scrollingElement || document.documentElement || document.body;
        return Math.max(
          Number(scrollEl?.scrollHeight || 0),
          Number(document.body?.scrollHeight || 0),
          Number(document.documentElement?.scrollHeight || 0)
        );
      }catch(_){}
      return 0;
    }

    function setScrollTop(scrollCtx, top){
      const nextTop = Math.max(0, Math.round(Number(top) || 0));
      try{
        if (scrollCtx?.kind === 'element' && scrollCtx?.el) {
          if (typeof scrollCtx.el.scrollTo === 'function') {
            scrollCtx.el.scrollTo({ top: nextTop, left: 0, behavior: 'auto' });
          } else {
            scrollCtx.el.scrollTop = nextTop;
          }
          return;
        }
        window.scrollTo(0, nextTop);
      }catch(_){}
    }

    function schedulePostSearchViewport(cards, active, shouldFocus){
      if (!active || !shouldFocus) return;
      const runner = ()=>{
        try{
          let target = null;
          let bestScore = Number.POSITIVE_INFINITY;
          cards.forEach((card)=>{
            if (isManagedPostCardHidden(card)) return;
            const rect = card?.getBoundingClientRect ? card.getBoundingClientRect() : null;
            const top = Number(rect?.top || 0);
            const height = Number(rect?.height || 0);
            if (height <= 0) return;
            const score = top >= 0 ? top : (Math.abs(top) + (window.innerHeight || 0));
            if (score < bestScore) {
              bestScore = score;
              target = card;
            }
          });

          if (!target) {
            setScrollTop(getPostSearchScrollContext(cards), 0);
            return;
          }

          const scrollCtx = getScrollContextFromNode(target);
          try{
            target.scrollIntoView({ block: 'start', inline: 'nearest' });
          }catch(_){}

          setTimeout(()=>{
            try{
              const currentTop = readScrollTop(scrollCtx);
              setScrollTop(scrollCtx, Math.max(0, currentTop - 96));
            }catch(_){}
          }, 32);
        }catch(_){}
      };

      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(runner);
      } else {
        setTimeout(runner, 0);
      }
    }

    let postSearchAutoSeekTimer = 0;

    function clearPostSearchAutoSeek(){
      clearTimeout(postSearchAutoSeekTimer);
      postSearchAutoSeekTimer = 0;
      try{ window.__rf_postSearchAutoSeek = null; }catch(_){}
    }

    function schedulePostSearchAutoSeek(page, active, query, matched){
      if (!active || !RULES.enablePostSearchDeepScan || matched > 0 || !page?.isPostSearchPage || !hasPostListUrlHint(location.href)) {
        clearPostSearchAutoSeek();
        return;
      }

      let state = window.__rf_postSearchAutoSeek || null;
      if (!state || state.query !== query) {
        state = {
          query,
          attempt: 0,
          stagnant: 0,
          lastScrollHeight: 0,
          pending: false
        };
      }

      if (state.pending || state.attempt >= 28 || state.stagnant >= 5) {
        try{ window.__rf_postSearchAutoSeek = state; }catch(_){}
        return;
      }

      state.pending = true;
      try{ window.__rf_postSearchAutoSeek = state; }catch(_){}

      clearTimeout(postSearchAutoSeekTimer);
      postSearchAutoSeekTimer = setTimeout(()=>{
        try{
          const latestQuery = cleanText(RULES.postSearchKeyword).toLowerCase();
          const latestState = window.__rf_postSearchAutoSeek || state;
          latestState.pending = false;
          if (!RULES.enablePostSearchFilter || !latestQuery || latestQuery !== query) {
            clearPostSearchAutoSeek();
            return;
          }

          const scan = window.__rf_lastPostCardScan || null;
          const seedCards = Array.isArray(scan?.anchorSamples) && scan.anchorSamples.length > 0
            ? getManagedPostCards()
            : getManagedPostCards();
          const scrollCtx = getPostSearchScrollContext(seedCards);
          const viewport = readViewportHeight(scrollCtx);
          const scrollTop = readScrollTop(scrollCtx);
          const scrollHeight = readScrollHeight(scrollCtx);
          const maxTop = Math.max(0, scrollHeight - viewport);
          const step = Math.max(320, Math.round(viewport * 0.9));
          const nextTop = Math.min(maxTop, scrollTop + step);
          const progressed = nextTop > scrollTop + 4;
          const grew = scrollHeight > (Number(latestState.lastScrollHeight || 0) + 8);

          if (progressed) {
            setScrollTop(scrollCtx, nextTop);
          }

          latestState.attempt = Number(latestState.attempt || 0) + 1;
          latestState.lastScrollHeight = scrollHeight;
          if (progressed || grew) {
            latestState.stagnant = 0;
          } else {
            latestState.stagnant = Number(latestState.stagnant || 0) + 1;
          }

          try{ window.__rf_postSearchAutoSeek = latestState; }catch(_){}

          if (latestState.attempt < 28 && latestState.stagnant < 5) {
            schedulePostSearchAutoSeek(page, true, query, 0);
          }
        }catch(_){}
      }, 220);
    }

    function scoreVisibleCardCandidate(node){
      try{
        const box = getNodeBox(node);
        const textLen = cleanText(txt(node)).length;
        const linkCount = qa(node, 'a[href]').length;
        const postLinkCount = countPostLinks(node);
        const hasImage = !!q(node, 'img, [style*="background-image"]');
        const info = getPostCardSearchFields(node);
        let score = 0;
        score += Math.min(40, Math.round((box.width || 0) / 20));
        score += Math.min(40, Math.round((box.height || 0) / 20));
        if (hasImage) score += 30;
        if (info.title) score += 40;
        if (info.author) score += 24;
        if (q(node, 'strong, h2, h3, [class*="title"], [class*="subject"], [class*="tit"]')) score += 24;
        if (postLinkCount === 1) score += 24;
        else if (postLinkCount === 2) score += 16;
        if (linkCount === 0) score -= 10;
        if (linkCount > 8) score -= 20;
        if (textLen < 20) score -= 10;
        if (textLen > 900) score -= 20;
        return score;
      }catch(_){}
      return 0;
    }

    function collectBroadVisiblePostCards(cards, diag){
      const broadDiag = {
        scanned: 0,
        kept: 0,
        samples: []
      };

      const ranked = [];
      qa(document, 'article, li, div, section').forEach((node)=>{
        try{
          broadDiag.scanned++;
          if (!isSafePostContainer(node)) return;
          if (!isVisibleNode(node)) return;

          const box = getNodeBox(node);
          const textLen = cleanText(txt(node)).length;
          const linkCount = qa(node, 'a[href]').length;
          const postLinkCount = countPostLinks(node);
          const hasVisual = !!q(node, 'img, [style*="background-image"]');
          const info = getPostCardSearchFields(node);

          if (box.width < 140 || box.height < 120 || box.height > 1600) return;
          if (textLen < 12 || textLen > 5000) return;
          if (!hasVisual && info.fields.length < 2) return;
          if (postLinkCount > 3) return;
          if (linkCount > 30) return;
          if (hasPromoText(node) || isNeighborPromoCard(node)) return;

          ranked.push({
            node,
            score: scoreVisibleCardCandidate(node)
          });
        }catch(_){}
      });

      ranked
        .sort((a, b)=> b.score - a.score)
        .slice(0, 40)
        .forEach((item)=>{
          const before = cards.length;
          pushUniqueCard(cards, item.node);
          if (cards.length !== before) {
            broadDiag.kept++;
            if (broadDiag.samples.length < 5) {
              broadDiag.samples.push(summarizePostCard(item.node));
            }
          }
        });

      diag.broadScan = broadDiag;
    }

    function getPostCards(){
      const cards = [];
      const diag = {
        page: getPostSearchPageState(),
        anchorPostLinks: 0,
        anchorCandidates: 0,
        anchorRejectedHidden: 0,
        anchorSamples: [],
        anchorMisses: [],
        fallbackBySelector: {},
        fallbackRejected: {
          unsafe: 0,
          hidden: 0,
          tooShort: 0,
          tooLong: 0,
          weakFields: 0,
          noVisualOrLink: 0,
          multiPostLinks: 0,
          promo: 0
        },
        fallbackSamples: [],
        broadScan: null
      };

      qa(document, 'a[href]').forEach((anchor)=>{
        try{
          const href = anchor?.getAttribute?.('href') || anchor?.href || '';
          if (!isPostHref(href)) return;
          diag.anchorPostLinks++;
          const card = findPostContainer(anchor) || findVisiblePostAncestor(anchor);
          if (!card) {
            if (diag.anchorMisses.length < 3){
              diag.anchorMisses.push({
                href: clipText(href, 120),
                normalizedHref: clipText(normalizePostHref(href), 80),
                anchorText: clipText(txt(anchor), 80),
                chain: traceAnchorChain(anchor)
              });
            }
            return;
          }
          diag.anchorCandidates++;
          if (!isVisibleNode(card)) {
            diag.anchorRejectedHidden++;
            return;
          }
          const before = cards.length;
          pushUniqueCard(cards, card);
          if (cards.length !== before && diag.anchorSamples.length < 5){
            diag.anchorSamples.push(summarizePostCard(card));
          }
        }catch(_){}
      });

      if (cards.length > 0) {
        const anchorCount = cards.length;
        collectBroadVisiblePostCards(cards, diag);
        const result = {
          mode: diag?.broadScan?.kept > 0 ? 'anchor+broad' : 'anchor',
          total: cards.length,
          anchorTotal: anchorCount,
          ...diag
        };
        try{ window.__rf_lastPostCardScan = result; }catch(_){}
        logOnce('post-search:cards', result);
        return cards;
      }

      const fallbackSelectors = [
        'div[class*="content_wrap"]',
        'div[class*="content__"]',
        'div[class*="card"]',
        'div[class*="post"]',
        'div[class*="feed"]',
        'div[class*="item"]',
        'article',
        'li'
      ];

      fallbackSelectors.forEach((selector)=>{
        const selectorDiag = {
          scanned: 0,
          visible: 0,
          kept: 0
        };
        qa(document, selector).forEach((node)=>{
          try{
            selectorDiag.scanned++;
            const candidate = isVisibleNode(node) ? node : findVisiblePostAncestor(node);
            if (!candidate || !isSafePostContainer(candidate)) {
              diag.fallbackRejected.unsafe++;
              return;
            }
            if (!isVisibleNode(candidate)) {
              diag.fallbackRejected.hidden++;
              return;
            }
            selectorDiag.visible++;

            const textLen = cleanText(txt(candidate)).length;
            const linkCount = qa(candidate, 'a[href]').length;
            const postLinkCount = countPostLinks(candidate);
            const hasVisual = !!q(candidate, 'img, [style*="background-image"]');
            const info = getPostCardSearchFields(candidate);

            if (textLen < 12) {
              diag.fallbackRejected.tooShort++;
              return;
            }
            if (textLen > 520) {
              diag.fallbackRejected.tooLong++;
              return;
            }
            if (info.fields.length < 2) {
              diag.fallbackRejected.weakFields++;
              return;
            }
            if (linkCount === 0 && !hasVisual) {
              diag.fallbackRejected.noVisualOrLink++;
              return;
            }
            if (postLinkCount > 1) {
              diag.fallbackRejected.multiPostLinks++;
              return;
            }
            if (hasPromoText(node) || isNeighborPromoCard(node)) {
              diag.fallbackRejected.promo++;
              return;
            }

            const before = cards.length;
            pushUniqueCard(cards, candidate);
            if (cards.length !== before) {
              selectorDiag.kept++;
              if (diag.fallbackSamples.length < 5){
                const summary = summarizePostCard(candidate);
                summary.selector = selector;
                diag.fallbackSamples.push(summary);
              }
            }
          }catch(_){}
        });
        diag.fallbackBySelector[selector] = selectorDiag;
      });

      const fallbackCount = cards.length;
      collectBroadVisiblePostCards(cards, diag);
      const broadResult = {
        mode: fallbackCount > 0
          ? (diag?.broadScan?.kept > 0 ? 'fallback+broad' : 'fallback')
          : 'broad',
        total: cards.length,
        fallbackTotal: fallbackCount,
        ...diag
      };
      try{ window.__rf_lastPostCardScan = broadResult; }catch(_){}
      logOnce('post-search:cards', broadResult);
      return cards;
    }

    function applyPostSearchFilters(){
      const query = (RULES.enablePostSearchFilter && typeof RULES.postSearchKeyword === 'string')
        ? cleanText(RULES.postSearchKeyword).toLowerCase()
        : '';
      const prevQuery = typeof window.__rf_lastPostSearchQuery === 'string'
        ? window.__rf_lastPostSearchQuery
        : '';
      const prevDiag = window.__rf_lastPostSearchDiag || null;
      const prevMatched = Math.max(0, Number(prevDiag?.matched || 0) || 0);
      const queryChanged = prevQuery !== query;
      try{ window.__rf_lastPostSearchQuery = query; }catch(_){}
      const page = getPostSearchPageState();
      const active = page.isPostSearchPage && !!query;
      const deepScan = !!RULES.enablePostSearchDeepScan;
      const managedCards = getManagedPostCards();
      logOnce('post-search:state', {
        page,
        query,
        enablePostSearchFilter: !!RULES.enablePostSearchFilter,
        enablePostSearchDeepScan: deepScan,
        active
      });
      if (!page.isPostSearchPage) {
        managedCards.forEach((card)=> showManagedPostCard(card));
        const diag = {
          total: managedCards.length,
          hidden: 0,
          matched: 0,
          active: false,
          query,
          deepScan: false,
          loadedMatch: false,
          samples: [],
          cardScan: null,
          pageHost: location.hostname,
          pagePath: location.pathname
        };

        if (query || managedCards.length > 0) {
          logOnce('post-search:result', diag);
        }

        try{ window.__rf_lastPostSearchDiag = diag; }catch(_){}

        try{
          window.ReactNativeWebView?.postMessage(JSON.stringify({
            type:'POST_STATS',
            ...diag
          }));
        }catch(_){}

        return diag;
      }

      const scannedCards = getPostCards();
      const cards = [];
      scannedCards.forEach((card)=> pushUniqueCard(cards, card));
      managedCards.forEach((card)=> pushUniqueCard(cards, card));
      const cardScan = window.__rf_lastPostCardScan || null;
      let hidden = 0;
      let matched = 0;
      const samples = [];
      let changed = false;
      const cardStates = [];

      for (let i = 0; i < cards.length; i++){
        const card = cards[i];
        const info = getPostCardSearchFields(card);
        const searchable = info.fields.map((value)=> cleanText(value).toLowerCase()).filter(Boolean);
        const isMatch = active && searchable.some((value)=> value.includes(query));
        cardStates.push({ card, searchable, isMatch });
      }

      const loadedMatch = active && cardStates.some((entry)=> entry.isMatch);
      const shouldFilterLoadedCards = !active || loadedMatch;

      for (let i = 0; i < cardStates.length; i++){
        const { card, searchable, isMatch } = cardStates[i];
        const keep = !active || !shouldFilterLoadedCards || isMatch;

        if (samples.length < 5) {
          const sample = summarizePostCard(card);
          sample.searchable = searchable.slice(0, 5).map((value)=> clipText(value, 48));
          sample.keep = keep;
          sample.loadedMatch = isMatch;
          samples.push(sample);
        }

        if (keep){
          const wasHidden = card?.getAttribute?.('data-rf-post-hidden') === '1' || !!card?.classList?.contains?.('rf-post-hide');
          showManagedPostCard(card);
          if (wasHidden) changed = true;
          if (active && isMatch) matched++;
        }else{
          const wasHidden = card?.getAttribute?.('data-rf-post-hidden') === '1' || !!card?.classList?.contains?.('rf-post-hide');
          hideManagedPostCard(card);
          if (!wasHidden) changed = true;
          hidden++;
        }
      }

      if (changed) {
        suppressPostSearchMutations(600);
      }
      const shouldFocus = active && loadedMatch && (queryChanged || (prevMatched <= 0 && matched > 0));
      schedulePostSearchViewport(cards, active && loadedMatch, shouldFocus);
      schedulePostSearchAutoSeek(page, active, query, matched);

      const diag = {
        total: cards.length,
        hidden,
        matched,
        active,
        query,
        deepScan,
        loadedMatch,
        samples,
        cardScan,
        pageHost: location.hostname,
        pagePath: location.pathname
      };

      if (active || cards.length === 0) {
        logOnce('post-search:result', diag);
      }

      try{ window.__rf_lastPostSearchDiag = diag; }catch(_){}

      try{
        window.ReactNativeWebView?.postMessage(JSON.stringify({
          type:'POST_STATS',
          ...diag
        }));
      }catch(_){}

      return diag;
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
      const promoDiag = hideNeighborPromoCards();
      const postDiag = applyPostSearchFilters();
      const items = getItems();
      const itemsSet = new Set(items);
      if (!items.length){
        log('applyFilters:no-items', { promoDiag, postDiag });
        return;
      }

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
      let promoHidden = 0;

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
        const isPromoItem = isNeighborPromoItem(el);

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
        if (isPromoItem) {
          keep = false;
          promoHidden++;
        } else {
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
          promoHidden,
          promoCardsHidden: promoDiag.hidden,
          promoDiag,
          postSearchTotal: postDiag.total,
          postSearchHidden: postDiag.hidden,
          postSearchActive: postDiag.active,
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
    let postSearchTimer = 0;
    let postSearchMutationSuppressUntil = 0;

    function suppressPostSearchMutations(ms){
      const next = Date.now() + Math.max(0, Number(ms) || 0);
      if (next > postSearchMutationSuppressUntil) {
        postSearchMutationSuppressUntil = next;
      }
    }

    function hasActivePostSearchQuery(){
      if (!RULES.enablePostSearchFilter || typeof RULES.postSearchKeyword !== 'string') return false;
      return !!cleanText(RULES.postSearchKeyword);
    }

    function schedulePostSearch(){
      clearTimeout(postSearchTimer);
      postSearchTimer = setTimeout(()=>{
        applyPostSearchFilters();
      }, 60);
    }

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

    new MutationObserver(()=>{
      if (Date.now() < postSearchMutationSuppressUntil) return;
      schedulePostSearch();
      schedule();
    }).observe(document, {childList:true, subtree:true});
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', ()=>{
        schedulePostSearch();
        schedule();
      }, { once:true });
    } else {
      schedulePostSearch();
      schedule();
    }

    /* ====== RN → 룰 반영 엔트리 ====== */
    function applyRulesPayload(json){
      try{
        const next = JSON.parse(json||'{}')||{};
        Object.assign(RULES, next);
        logOnce('rules:update', {
          page: getPostSearchPageState(),
          enablePostSearchFilter: !!RULES.enablePostSearchFilter,
          postSearchKeyword: clipText(RULES.postSearchKeyword, 80),
          enablePostSearchDeepScan: !!RULES.enablePostSearchDeepScan,
          enableSearchFilter: !!RULES.enableSearchFilter,
          searchKeyword: clipText(RULES.searchKeyword, 80)
        });
        schedulePostSearch();
        schedule(); // 룰 바뀌면 다시 적용(정착 판단 포함)
      }catch(_){}
    }

    window.__RF_SET_RULES = function(json){
      applyRulesPayload(json);
    };

    function handleRulesMessage(event){
      try{
        const raw = event?.data;
        if (!raw || typeof raw !== 'string') return;
        const parsed = JSON.parse(raw);
        if (parsed?.type !== 'RF_SET_RULES') return;
        applyRulesPayload(JSON.stringify(parsed?.rules || {}));
      }catch(_){}
    }

    try{ document.addEventListener('message', handleRulesMessage, false); }catch(_){}
    try{ window.addEventListener('message', handleRulesMessage, false); }catch(_){}

    // READY
    try{ window.ReactNativeWebView?.postMessage(JSON.stringify({type:'READY'})); }catch(_){}

  }catch(e){
    try{ window.ReactNativeWebView?.postMessage(JSON.stringify({type:'ERROR', message:String(e)})); }catch(_){}
  }
})();`;
