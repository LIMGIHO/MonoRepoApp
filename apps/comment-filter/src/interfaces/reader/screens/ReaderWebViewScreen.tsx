import * as React from 'react';
import {
  View,
  StyleSheet,
  PermissionsAndroid,
  Platform,
  Pressable,
  Text,
  TextInput,
  BackHandler,
  Alert,
  Modal,
  ScrollView,
  StatusBar,
  ToastAndroid,
  useColorScheme,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebView, { WebViewNavigation } from 'react-native-webview';

import {
  DEFAULT_FILTER_SETTINGS,
  FilterSettings,
  normalizeFilterSettings,
} from '../../../domain/reader/filterSettings';
import { DOM_FILTER_IIFE_FILTERS } from '../../../domain/reader/domFilter.core';
import {
  FEED_URL,
  GUEST_URL,
  MOBILE_UA,
  isHomeUrl,
  isLoginDomain,
  isStartUrl,
  toMobileStart,
} from '../../../domain/reader/naver';
import {
  loadFilterSettings,
  persistFilterSettings,
} from '../../../application/reader/filterSettingsService';
import { buildSpeechQueueFromContent } from '../../../domain/reader/speechRules';
import {
  addReadingItem,
  clearReadingList,
  createReadingListState,
  moveReadingItem,
  removeReadingItem,
  setReadingListCurrentIndex,
  type ReadingListItem,
  type ReadingListState,
} from '../../../domain/reader/readingList';
import {
  loadReadingList,
  persistReadingList,
} from '../../../application/reader/readingListService';
import {
  isFallbackReadingListTitle,
  prepareReadingListPlayback,
  resolveReadingListTitle,
  syncPlaybackPosition,
} from '../../../application/reader/readingListPlayback';
import {
  getReadingListItemProgress,
} from '../../../application/reader/readingListProgress';
import { getReadingListMiniPlayer } from '../../../application/reader/readingListMiniPlayer';
import { getReadingListItemActionLabels } from '../../../application/reader/readingListItemActions';
import { getPlaylistItemAuthorText } from '../../../application/reader/playlistItemPresentation';
import {
  appendPlaylistBatch,
  filterNeighborPlaylistItems,
  markCapturedPlaylistItem,
  shouldExcludeNonNeighborBlogPlaylist,
} from '../../../application/reader/playlistCapture';
import { shouldRetryReadingListContentExtraction } from '../../../application/reader/readingListCapture';
import { getReaderActionLayout } from '../../../application/reader/readerActionLayout';
import { buildNativePlaybackItems } from '../../../application/reader/playbackItems';
import { createAndroidTtsGateway } from '../../../infrastructure/speech/androidTtsGateway';
import {
  ADMOB_REWARDED_UNIT,
  CURRENT_AD_PROVIDER,
  initAds,
  useAppRewarded,
} from '../../../infrastructure/ads';
import DevRequestModal from '../../dev-request/DevRequestModal';
import { confirmAsync } from '../../common/ConfirmBox';
import type { RootStackParamList } from '../../navigation/types';
import FilterModal from '../components/FilterModal';
import HeaderFilterButton from '../components/HeaderFilterButton';
import ReaderFloatingControl from '../components/ReaderFloatingControl';
import ReaderMiniPlayer from '../components/ReaderMiniPlayer';

type RouteParams = { initialUrl: string };
type PlaylistItem = {
  url: string;
  title: string;
  author: string;
  publishedAt?: number;
  visualTop?: number;
  isNeighbor?: boolean;
  isRecommended?: boolean;
  isNeighborReaction?: boolean;
  isSubscribed?: boolean;
};
type PendingContentAction = 'read-from-list' | null;
type PendingListCapture = {
  item: PlaylistItem;
  returnUrl: string;
  contentRetryCount: number;
};
type ReaderPageKind = 'list' | 'post' | 'comment';
type PostSearchStats = {
  active: boolean;
  query: string;
  total: number;
  matched: number;
  hidden: number;
  deepScan: boolean;
  loadedMatch: boolean;
  pageHost: string;
  pagePath: string;
};

// 제목 프로브(IIFE) – 포스트 및 댓글 페이지에서 제목을 RN으로 전송
const TITLE_PROBE_IIFE = `(function(){
  try{
    var lastHref = '', lastTitle = '';

    var __rf_DEBUG = true;
    function __rf_log(tag, data){
      try{ if(__rf_DEBUG) console.log('[TITLE]', tag, data); }catch(_){}
      try{
        if (window.ReactNativeWebView && __rf_DEBUG) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type:'DEBUG', scope:'TITLE', tag:String(tag), data:data, href: location.href
          }));
        }
      }catch(_){}
    }

    function getTitle(){
      // 1) 게시글 제목 요소를 우선 사용한다. 메타 제목은 블로그 이름일 수 있다.
      var titleEl = document.querySelector('.se-title-text, h3.se_textarea, h2.se_textarea, .se_textarea, .post_title');
      if (titleEl && titleEl.textContent) return titleEl.textContent.trim();

      // 2) 메타 태그에서 제목 추출
      var el = document.querySelector('meta[property="og:title"]') || document.querySelector('meta[name="title"]');
      if (el && el.content) return el.content.trim();

      // 3) 댓글 페이지의 경우 URL 파라미터에서 제목 추출 시도
      if (/CommentList\\.naver/i.test(location.pathname)) {
        try {
          var url = new URL(location.href);
          var title = url.searchParams.get('title') || url.searchParams.get('blogTitle');
          console.log('====title', title);
          if (title) return decodeURIComponent(title).trim();
        } catch(_) {}
      }
      
      __rf_log('title-fallback', { href: location.href });
      // 4) document.title 사용
      if (document.title && document.title !== '네이버 블로그') return document.title.trim();
      
      return '';
    }
    
    function isPostOrComment(){ 
      try { 
        return /postview\\.naver|CommentList\\.naver/i.test(location.pathname)
          || /^\\/[^/]+\\/\\d+\\/?$/.test(location.pathname);
      } catch(_){ return false; } 
    }
    
    function send(force){
      try{
        var href = location.href, title = getTitle(), isRelevant = isPostOrComment();
        if (force || href!==lastHref || title!==lastTitle){
          lastHref = href; lastTitle = title;
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ 
            type:'PAGE_INFO', 
            isPost: isRelevant, 
            title: isRelevant ? title : '', 
            href: href 
          }));
        }
      }catch(_){}
    }
    
    document.addEventListener('DOMContentLoaded', function(){ send(true); }, {once:true});
    var tm; new MutationObserver(function(){ clearTimeout(tm); tm=setTimeout(function(){ send(false); }, 150); }).observe(document,{subtree:true, childList:true, characterData:true});
    send(true);
  }catch(e){}
})();true;`;

const POST_CONTENT_EXTRACT_IIFE = `(function(){
  try{
    function normalize(s){ return String(s || '').replace(/[ \\t\\f\\v]+/g,' ').trim(); }
    function stripUrls(s){ return String(s || '').replace(/https?:\\/\\/[^\\s]+/gi, '').trim(); }
    function getPostTitle(){
      var node = document.querySelector('.se-title-text, h3.se_textarea, h2.se_textarea, .se_textarea, .post_title');
      if (node && node.textContent) return normalize(node.textContent);
      var meta = document.querySelector('meta[property="og:title"], meta[name="title"]');
      return normalize(meta && meta.content ? meta.content : document.title);
    }
    function isDateTimeMeta(s){
      var t = normalize(s);
      if (!t) return false;
      // 2026. 2. 28. 7:54 / 2026-02-28 07:54 / 2026/2/28 오후 7:54
      if (/^\\d{4}[.\\/-]\\s*\\d{1,2}[.\\/-]\\s*\\d{1,2}([.]?)\\s*(오전|오후|am|pm)?\\s*\\d{1,2}:\\d{2}$/i.test(t)) return true;
      if (/^\\d{4}년\\s*\\d{1,2}월\\s*\\d{1,2}일\\s*(오전|오후)?\\s*\\d{1,2}:\\d{2}$/i.test(t)) return true;
      return false;
    }
    function isLikelyRelatedLinkBlock(node, text){
      if (!node) return false;
      var anchors = node.querySelectorAll ? node.querySelectorAll('a[href]') : [];
      if (!anchors || anchors.length === 0) return false;

      var lowerText = String(text || '').toLowerCase();
      if (/관련|이전|포스팅|이 글|바로가기|더보기|추천/.test(lowerText)) return true;

      var plain = normalize(text || '');
      var anchorText = '';
      for (var ai = 0; ai < anchors.length; ai++) {
        anchorText += ' ' + normalize(anchors[ai].textContent || '');
      }
      anchorText = normalize(anchorText);
      var plainCompact = plain.replace(/\\s+/g, '');
      var anchorCompact = anchorText.replace(/\\s+/g, '');
      var onlyAnchorText = !!anchorCompact && plainCompact === anchorCompact;
      var hasHangul = /[가-힣]/.test(plain);
      // 참고 링크(영문 제목만 있는 블록)는 본문 낭독에서 제외
      if (onlyAnchorText && (!hasHangul || /\\|/.test(plain))) return true;

      var hasBlogPostLink = false;
      for (var i = 0; i < anchors.length; i++) {
        var href = String(anchors[i].getAttribute('href') || anchors[i].href || '');
        if (!href) continue;
        if (/blog\\.naver\\.com|m\\.blog\\.naver\\.com/i.test(href) && /\\/(\\d{6,})($|[?#/])/i.test(href)) {
          hasBlogPostLink = true;
          break;
        }
      }

      if (hasBlogPostLink && String(text || '').length <= 120) return true;

      // 링크 중심 카드/요약 블록은 본문보다 링크 텍스트 비중이 큼
      if (anchors.length >= 1 && String(text || '').length <= 80) return true;
      return false;
    }
    function lineLooksLikeNoise(s){
      if (!s) return true;
      if (s.length < 2) return true;
      if (/^https?:\\/\\//i.test(s)) return true;
      if (isDateTimeMeta(s)) return true;
      if (/^(공감|댓글|공유|목록|더보기|접기|열기)$/i.test(s)) return true;
      if (/이웃추가|본문 기타 기능|폰트 크기|사진 출처|\\[출처\\]|출처\\]|관련글|관련 글|이전 포스팅|태그|저작권|저작\\s*권|무단|공감\\d*|댓글\\d*|all\\s*rights\\s*reserved|copyright|logo|로고|source\\s*[:：]|출처\\s*[:：]|ⓒ|©/i.test(s)) return true;
      return false;
    }
    function pickRoot(){
      var cands = [
        document.querySelector('.se-main-container'),
        document.querySelector('#postViewArea'),
        document.querySelector('.post-view'),
        document.querySelector('.post_content'),
        document.querySelector('.post_ct'),
        document.querySelector('article')
      ].filter(Boolean);
      if (!cands.length) return null;
      var best = cands[0], bestScore = 0;
      for (var i=0;i<cands.length;i++){
        var n = cands[i];
        var score = (n.querySelectorAll('p, .se-text-paragraph, .se_paragraph, li, h2, h3, blockquote').length * 10)
          + normalize(n.textContent || '').length;
        if (score > bestScore){ best = n; bestScore = score; }
      }
      return best;
    }

    var root = pickRoot();
    var text = '';

    if (root){
      var clone = root.cloneNode(true);
      var killSel = [
        'script','style','noscript','iframe',
        '.blog_btnArea','.btn_area','.btn_area__XbELo','.writer_area',
        '.se_toolbar','.se_component_wrap_smarteditor',
        '.se-oglink','.se-module-oglink','.se-module-image-link',
        '.post_footer','.post_tag','.tag_area','.related_post','.post_recommend'
      ].join(',');
      var killers = clone.querySelectorAll(killSel);
      for (var k=0;k<killers.length;k++){
        if (killers[k] && killers[k].remove) killers[k].remove();
      }

      var blocks = clone.querySelectorAll('.se-text-paragraph, .se_paragraph, p, li, h2, h3, blockquote');
      var lines = [];
      var seen = Object.create(null);
      for (var i=0;i<blocks.length;i++){
        var blockNode = blocks[i];
        if (!blockNode) continue;
        var tag = String(blockNode.tagName || '').toUpperCase();
        // 목록은 li에서만 처리하고 내부 p는 건너뜀(중복 방지)
        if (tag === 'P' && blockNode.closest && blockNode.closest('li')) continue;

        var t = stripUrls(normalize(blockNode.textContent || ''));
        if (!t) continue;

        // 네이버 스마트에디터의 ol/li 번호는 textContent에 빠질 수 있어 강제로 보정
        if (blockNode.closest) {
          var li = tag === 'LI' ? blockNode : blockNode.closest('li');
          var ol = li && li.parentElement && String(li.parentElement.tagName || '').toUpperCase() === 'OL'
            ? li.parentElement
            : null;
          if (li && ol) {
            var idx = 1;
            var node = li.previousElementSibling;
            while (node) { idx += 1; node = node.previousElementSibling; }
            if (!/^\\d{1,3}\\s*[.)]/.test(t)) {
              t = idx + '. ' + t;
            }
          }
        }

        if (isLikelyRelatedLinkBlock(blockNode, t)) continue;
        if (lineLooksLikeNoise(t)) continue;
        if (t.length < 8) continue;
        if (seen[t]) continue;
        seen[t] = true;
        lines.push(t);
      }

      if (!lines.length){
        var fallbackLines = normalize(clone.innerText || '').split(/\\n+/);
        for (var j=0;j<fallbackLines.length;j++){
          var f = stripUrls(normalize(fallbackLines[j]));
          if (lineLooksLikeNoise(f)) continue;
          if (f.length < 12) continue;
          if (seen[f]) continue;
          seen[f] = true;
          lines.push(f);
        }
      }

      text = lines.join('\\n\\n');
    }

    if (!text){
      var meta = document.querySelector('meta[property="og:description"], meta[name="description"]');
      text = normalize(meta && meta.content ? String(meta.content) : '');
    }

    text = String(text || '')
      .replace(/\\r/g, '')
      .replace(/[ \\t]+\\n/g, '\\n')
      .replace(/\\n[ \\t]+/g, '\\n')
      .replace(/[ \\t]{2,}/g, ' ')
      .replace(/\\n{3,}/g, '\\n\\n')
      .trim();
    if (text.length > 6000) text = text.slice(0, 6000);

    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'POST_CONTENT_TEXT',
      text: text,
      href: location.href,
      title: getPostTitle()
    }));
  }catch(e){
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
      type:'POST_CONTENT_TEXT',
      text:'',
      error: String(e)
    }));
  }
})();true;`;

const FEED_SUBSCRIPTION_CAPTURE_IIFE = `(function(){
  try{
    if (window.__rfFeedSubscriptionCaptureReady) return true;
    window.__rfFeedSubscriptionCaptureReady = true;
    window.__rfFeedSubscriptionCardTypes = Object.create(null);
    function addCard(cardType, card){
      try{
        var type = String(cardType || '').toLowerCase();
        var blogId = String(card && (card.blogIdOrDomainId || card.domainIdOrBlogId || card.blogId) || '').toLowerCase();
        var logNo = String(card && (card.logNo || card.rssNo) || '');
        if (!blogId || !logNo) return;
        var key = blogId + '/' + logNo;
        window.__rfFeedSubscriptionCardTypes[key] = /^buddy_(post|market_post|rss_post)$/.test(type);
      }catch(_){}
    }
    function captureCardList(cards){
      try{
        for (var i = 0; i < cards.length; i += 1) {
          var item = cards[i];
          if (item && typeof item.cardType === 'string' && item.card) addCard(item.cardType, item.card);
        }
      }catch(_){}
    }
    function capture(value, depth){
      if (!value || depth > 12) return;
      if (Array.isArray(value)) {
        for (var i = 0; i < value.length; i += 1) capture(value[i], depth + 1);
        return;
      }
      if (typeof value !== 'object') return;
      if (Array.isArray(value.cardList)) {
        captureCardList(value.cardList);
        return;
      }
      if (Array.isArray(value.items) && value.meta && Object.prototype.hasOwnProperty.call(value.meta, 'buddyRelationMap')) {
        captureCardList(value.items);
        return;
      }
      if (typeof value.cardType === 'string' && value.card) return;
      var keys = Object.keys(value);
      for (var j = 0; j < keys.length; j += 1) {
        var key = keys[j];
        if (key === 'parentNode' || key === 'ownerDocument' || key === 'window') continue;
        capture(value[key], depth + 1);
      }
    }
    window.__rfCaptureFeedPayload = function(value){ capture(value, 0); };
    function captureText(text){
      try { window.__rfCaptureFeedPayload(JSON.parse(text)); } catch(_) {}
    }
    var originalFetch = window.fetch;
    if (typeof originalFetch === 'function') {
      window.fetch = function(){
        var response = originalFetch.apply(this, arguments);
        try{
          response.then(function(result){
            try { result.clone().text().then(captureText).catch(function(){}); } catch(_) {}
          }).catch(function(){});
        }catch(_){}
        return response;
      };
    }
    var originalSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function(){
      try{
        this.addEventListener('load', function(){ captureText(this.responseText); });
      }catch(_){}
      return originalSend.apply(this, arguments);
    };
    var tries = 0;
    var initialStateTimer = setInterval(function(){
      try { window.__rfCaptureFeedPayload(window.__INITIAL_STATE__); } catch(_) {}
      tries += 1;
      if (tries >= 12) clearInterval(initialStateTimer);
    }, 500);
  }catch(_){}
  return true;
})();true;`;

const POST_PLAYLIST_EXTRACT_IIFE = `(function(){
  try{
    function cleanText(s){ return String(s || '').replace(/\\s+/g, ' ').trim(); }
    function normalizeHref(raw){
      try{
        var u = new URL(String(raw || ''), location.href);
        u.hash = '';
        return u.href.replace(/\\/$/, '');
      }catch(_){
        return String(raw || '').trim();
      }
    }
    function isVisible(node){
      try{
        if (!node) return false;
        var style = window.getComputedStyle ? window.getComputedStyle(node) : null;
        if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
        var rect = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
        if (!rect) return true;
        return rect.width > 0 && rect.height > 0;
      }catch(_){}
      return true;
    }
    function isPostHref(raw){
      try{
        var u = new URL(String(raw || ''), location.href);
        var host = (u.hostname || '').toLowerCase();
        var path = u.pathname || '';
        var seg = path.split('/').filter(Boolean);
        if (!/(^|\\.)blog\\.naver\\.com$/.test(host)) return false;
        if (/CommentList\\.naver/i.test(path)) return false;
        if (/postview\\.naver/i.test(path)) return true;
        if (u.searchParams.get('logNo')) return true;
        if (/^m\\.blog\\.naver\\.com$/.test(host)) return seg.length >= 2 && /^\\d{6,}$/.test(seg[seg.length - 1]);
        if (/^blog\\.naver\\.com$/.test(host)) return seg.length >= 2 && /^\\d{6,}$/.test(seg[seg.length - 1]);
      }catch(_){}
      return false;
    }
    function getPostKey(raw){
      try{
        var u = new URL(String(raw || ''), location.href);
        var segments = (u.pathname || '').split('/').filter(Boolean);
        var logNo = u.searchParams.get('logNo') || segments[segments.length - 1] || '';
        var blogId = u.searchParams.get('blogId') || segments[segments.length - 2] || '';
        if (!/^\\d{6,}$/.test(String(logNo)) || !blogId) return '';
        return String(blogId).toLowerCase() + '/' + String(logNo);
      }catch(_){}
      return '';
    }
    function isSubscribedPost(raw){
      try{
        if (typeof window.__rfCaptureFeedPayload === 'function') window.__rfCaptureFeedPayload(window.__INITIAL_STATE__);
        var key = getPostKey(raw);
        return !!(key && window.__rfFeedSubscriptionCardTypes && window.__rfFeedSubscriptionCardTypes[key] === true);
      }catch(_){}
      return false;
    }
    function scoreContainer(node, anchor){
      var score = 0;
      try{
        var tag = (node.tagName || '').toLowerCase();
        var hint = ((node.id || '') + ' ' + (typeof node.className === 'string' ? node.className : '')).toLowerCase();
        var textLen = cleanText(node.textContent || '').length;
        var linkCount = node.querySelectorAll ? node.querySelectorAll('a[href]').length : 0;
        if (tag === 'article') score += 60;
        else if (tag === 'li') score += 50;
        else if (tag === 'section') score += 42;
        else if (tag === 'div') score += 30;
        if (/feed|list|item|card|post|article|wrap|box|inner|unit|contents|content/.test(hint)) score += 20;
        if (textLen >= 20 && textLen <= 500) score += 20;
        else if (textLen <= 900) score += 10;
        if (linkCount >= 1 && linkCount <= 6) score += 12;
        else if (linkCount <= 12) score += 8;
        if (node.contains(anchor)) score += 10;
        if (node.querySelector && node.querySelector('img')) score += 4;
      }catch(_){}
      return score;
    }
    function isSafeContainer(node){
      try{
        if (!node) return false;
        var tag = (node.tagName || '').toLowerCase();
        if (tag === 'html' || tag === 'body') return false;
        if ((node.id || '').toLowerCase() === 'root') return false;
        var textLen = cleanText(node.textContent || '').length;
        var childCount = node.childElementCount || 0;
        var linkCount = node.querySelectorAll ? node.querySelectorAll('a[href]').length : 0;
        if (textLen < 8 || textLen > 1600) return false;
        if (childCount > 60 || linkCount > 30) return false;
        return true;
      }catch(_){}
      return false;
    }
    function findContainer(anchor){
      var node = anchor;
      var best = null;
      var bestScore = -1;
      for (var depth = 0; depth < 8 && node; depth += 1, node = node.parentElement){
        if (!isSafeContainer(node)) continue;
        var score = scoreContainer(node, anchor);
        if (score > bestScore){
          best = node;
          bestScore = score;
        }
      }
      return best;
    }
    function findPostListCard(anchor){
      var node = anchor;
      for (var depth = 0; depth < 8 && node; depth += 1, node = node.parentElement) {
        var hint = ((node.id || '') + ' ' + (typeof node.className === 'string' ? node.className : '')).toLowerCase();
        if (/(postlist|post_list|feed_item|feed-item|article_item|article-item)/.test(hint) && isSafeContainer(node)) {
          return node;
        }
      }
      return null;
    }
    function parsePublishedAt(raw){
      var value = cleanText(raw);
      var relative = value.match(/^(\\d+)\\s*분\\s*전$/);
      if (relative) return Date.now() - Number(relative[1]) * 60 * 1000;
      relative = value.match(/^(\\d+)\\s*시간\\s*전$/);
      if (relative) return Date.now() - Number(relative[1]) * 60 * 60 * 1000;
      relative = value.match(/^(\\d+)\\s*일\\s*전$/);
      if (relative) return Date.now() - Number(relative[1]) * 24 * 60 * 60 * 1000;
      var absolute = value.match(/^(\\d{4})\\s*[./-]\\s*(\\d{1,2})\\s*[./-]\\s*(\\d{1,2})/);
      if (!absolute) return null;
      var timestamp = new Date(Number(absolute[1]), Number(absolute[2]) - 1, Number(absolute[3])).getTime();
      return isFinite(timestamp) ? timestamp : null;
    }
    function getPublishedAt(card){
      var nodes = card.querySelectorAll
        ? Array.from(card.querySelectorAll('time, [class*="time"], [class*="date"], [data-date], [data-time]'))
        : [];
      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        var values = [
          node.getAttribute && node.getAttribute('datetime'),
          node.getAttribute && node.getAttribute('data-date'),
          node.getAttribute && node.getAttribute('data-time'),
          node.textContent
        ];
        for (var j = 0; j < values.length; j++) {
          var parsed = parsePublishedAt(values[j]);
          if (parsed !== null) return parsed;
        }
      }
      return null;
    }
    function pickText(scope, selectors){
      for (var i = 0; i < selectors.length; i++) {
        var nodes = scope.querySelectorAll ? Array.from(scope.querySelectorAll(selectors[i])) : [];
        for (var j = 0; j < nodes.length; j++) {
          var value = cleanText(
            (nodes[j].textContent || '') ||
            (nodes[j].getAttribute && (
              nodes[j].getAttribute('data-author') ||
              nodes[j].getAttribute('aria-label') ||
              nodes[j].getAttribute('title')
            )) ||
            ''
          );
          if (!value) continue;
          if (value.length > 120) continue;
          return value;
        }
      }
      return '';
    }
    function getTitle(card, anchor){
      return (
        pickText(card, ['[class*="title"]', '[class*="subject"]', 'strong', 'h2', 'h3']) ||
        cleanText(anchor.textContent || '') ||
        cleanText(card.textContent || '').slice(0, 120)
      );
    }
    function getAuthor(card){
      return pickText(card, [
        '[data-author]',
        '[class*="author"]',
        '[class*="nick"]',
        '[class*="writer"]',
        '[class*="blogger"]',
        '[class*="name"]'
      ]);
    }
    function hasNeighborAddCta(card){
      try{
        var scope = card;
        for (var depth = 0; depth < 4 && scope; depth += 1, scope = scope.parentElement) {
          if (depth > 0 && !isSafeContainer(scope)) continue;
          var controls = scope.querySelectorAll
            ? Array.from(scope.querySelectorAll('button, a, [role="button"], [aria-label], [title]'))
            : [];
          for (var i = 0; i < controls.length; i++) {
            var control = controls[i];
            var label = cleanText(
              (control.textContent || '') ||
              (control.getAttribute && (control.getAttribute('aria-label') || control.getAttribute('title'))) ||
              ''
            );
            if (/^(서로)?이웃\s*추가$/.test(label)) return true;
          }
        }
      }catch(_){}
      return false;
    }
    function isRecommendedCard(card){
      try{
        var scope = card;
        for (var depth = 0; depth < 4 && scope; depth += 1, scope = scope.parentElement) {
          if (depth > 0 && !isSafeContainer(scope)) continue;
          var hint = ((scope.id || '') + ' ' + (typeof scope.className === 'string' ? scope.className : '')).toLowerCase();
          if (/recommend|recommendation/.test(hint)) return true;
          var markers = scope.querySelectorAll
            ? Array.from(scope.querySelectorAll('[data-testid], [data-click-area]'))
            : [];
          for (var i = 0; i < markers.length; i++) {
            var marker = markers[i];
            var testId = String(marker.getAttribute && marker.getAttribute('data-testid') || '');
            var clickArea = String(marker.getAttribute && marker.getAttribute('data-click-area') || '');
            if (testId === 'feed-card-profile-buddy-button') return true;
            if (/^recbp|^recblg|^recblgflw/.test(clickArea)) return true;
          }
        }
      }catch(_){}
      return false;
    }
    function isNeighborReactionCard(card){
      try{
        var text = cleanText(card.textContent || '');
        if (/내\s*이웃이\s*반응한\s*글|이웃이\s*반응한\s*글/.test(text)) return true;
        var sibling = card.previousElementSibling;
        for (var index = 0; index < 4 && sibling; index += 1, sibling = sibling.previousElementSibling) {
          if (/내\s*이웃이\s*반응한\s*글|이웃이\s*반응한\s*글/.test(cleanText(sibling.textContent || ''))) return true;
        }
      }catch(_){}
      return false;
    }
    function isDirectBlogHome(){
      try{
        var host = (location.hostname || '').toLowerCase();
        var path = location.pathname || '';
        var segments = path.split('/').filter(Boolean);
        if (!/(^|\\.)blog\\.naver\\.com$/.test(host)) return false;
        if (/FeedList\\.naver|PostList\\.naver|MyLogPostList\\.naver/i.test(path)) return false;
        return /BlogHome\\.naver/i.test(path) || segments.length === 1;
      }catch(_){}
      return false;
    }

    function collectPlaylistItems(){
    var seen = Object.create(null);
    var items = [];
    var anchors = Array.from(document.querySelectorAll('a[href]')).filter(function(anchor){
      return isPostHref(anchor.getAttribute('href') || anchor.href || '');
    });

    var postListCandidates = anchors.map(function(anchor){
      return { anchor: anchor, card: findPostListCard(anchor) };
    }).filter(function(candidate){ return !!candidate.card; });
    var candidates = postListCandidates.length
      ? postListCandidates
      : anchors.map(function(anchor){ return { anchor: anchor, card: findContainer(anchor) || anchor }; });

    candidates.forEach(function(candidate){
      try{
        var anchor = candidate.anchor;
        var card = candidate.card;
        if (!card || !isVisible(card)) return;
        if (card.classList && card.classList.contains('rf-hide')) return;

        var url = normalizeHref(anchor.getAttribute('href') || anchor.href || '');
        if (!url || seen[url]) return;
        seen[url] = true;

        var title = getTitle(card, anchor);
        var author = getAuthor(card);
        var cardText = cleanText(card.textContent || '');
        if (!title && cardText) title = cardText.slice(0, 120);
        if (!title || title.length < 4) return;

        items.push({
          url: url,
          title: title,
          author: author || '',
          isNeighbor: !hasNeighborAddCta(card),
          isRecommended: isRecommendedCard(card),
          isNeighborReaction: isNeighborReactionCard(card),
          isSubscribed: isSubscribedPost(url),
          publishedAt: getPublishedAt(card),
          visualTop: (function(){
            var rect = card.getBoundingClientRect ? card.getBoundingClientRect() : null;
            return rect && isFinite(rect.top) ? Number(rect.top) : null;
          })()
        });
      }catch(_){}
    });
    return items;
    }

    var playlistPageContext = {
      isDirectBlogHome: isDirectBlogHome(),
      isNeighborPage: !hasNeighborAddCta(document)
    };
    window.__rfCollectPlaylistItems = collectPlaylistItems;
    window.__rfPlaylistPageContext = playlistPageContext;
    var items = collectPlaylistItems();

    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'POST_PLAYLIST',
      items: items,
      href: location.href,
      pageContext: playlistPageContext
    }));
  }catch(e){
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'POST_PLAYLIST',
      items: [],
      error: String(e),
      href: location.href
    }));
  }
})();true;`;

const POST_PLAYLIST_STREAM_IIFE = `(function(){
  try{
    var collect = window.__rfCollectPlaylistItems;
    if (typeof collect !== 'function') return true;

    var streamId = String(Date.now()) + ':' + String(Math.random());
    var initialHref = location.href;
    var initialScrollY = window.scrollY || window.pageYOffset || 0;
    var pageContext = window.__rfPlaylistPageContext || {};
    window.__rfPlaylistStreamId = streamId;

    function isActive(){
      return window.__rfPlaylistStreamId === streamId && location.href === initialHref;
    }
    function postStatus(status){
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'POST_PLAYLIST_STREAM_STATUS',
        status: status,
        href: initialHref
      }));
    }
    function postBatch(){
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'POST_PLAYLIST',
        items: collect(),
        href: initialHref,
        pageContext: pageContext
      }));
    }
    function documentHeight(){
      var body = document.body || {};
      var root = document.documentElement || {};
      return Math.max(
        Number(body.scrollHeight) || 0,
        Number(root.scrollHeight) || 0,
        Number(body.offsetHeight) || 0,
        Number(root.offsetHeight) || 0
      );
    }
    function stopAndRestore(){
      if (window.__rfPlaylistStreamId !== streamId) return;
      window.__rfPlaylistStreamId = '';
      if (location.href === initialHref) window.scrollTo(0, initialScrollY);
      postStatus('complete');
    }
    window.__rfStopPlaylistStream = stopAndRestore;
    if (pageContext.isDirectBlogHome && pageContext.isNeighborPage === false) {
      postStatus('complete');
      return true;
    }
    postStatus('loading');

    (async function(){
      var stalledCount = 0;
      for (var step = 0; step < 50 && isActive(); step += 1) {
        var heightBefore = documentHeight();
        var topBefore = window.scrollY || window.pageYOffset || 0;
        window.scrollTo(0, topBefore + Math.max(360, Math.round(window.innerHeight * 0.85)));
        await new Promise(function(resolve){ setTimeout(resolve, 450); });
        if (!isActive()) return;

        postBatch();
        var heightAfter = documentHeight();
        var topAfter = window.scrollY || window.pageYOffset || 0;
        var reachedBottom = topAfter + window.innerHeight >= heightAfter - 8;
        if (reachedBottom && heightAfter <= heightBefore) stalledCount += 1;
        else stalledCount = 0;
        if (stalledCount >= 2) break;
      }
      stopAndRestore();
    })();
  }catch(_){
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'POST_PLAYLIST_STREAM_STATUS',
      status: 'complete',
      href: location.href
    }));
  }
})();true;`;

function isPostDetailUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    const path = u.pathname || '';
    if (/CommentList\.naver/i.test(path)) return false;
    if (/postview\.naver/i.test(path)) return true;
    if (/^m\.blog\.naver\.com$/i.test(u.hostname)) {
      const seg = path.split('/').filter(Boolean);
      if (seg.length >= 2 && /^\d{6,}$/.test(seg[seg.length - 1])) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function isCommentListUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    return /CommentList\.naver/i.test(u.pathname || '');
  } catch {
    return false;
  }
}

function getReaderPageKind(rawUrl?: string): ReaderPageKind {
  if (isPostDetailUrl(rawUrl)) return 'post';
  if (isCommentListUrl(rawUrl)) return 'comment';
  return 'list';
}

function isPostListUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    const host = (u.hostname || '').toLowerCase();
    const path = u.pathname || '';
    const segments = path.split('/').filter(Boolean);
    if (!/(^|\.)blog\.naver\.com$/.test(host)) return false;
    if (isPostDetailUrl(rawUrl) || isCommentListUrl(rawUrl)) return false;
    if (/FeedList\.naver|PostList\.naver|BlogHome\.naver|MyLogPostList\.naver/i.test(path)) return true;
    if ((/^m\.blog\.naver\.com$/.test(host) || /^blog\.naver\.com$/.test(host)) && segments.length === 1) return true;
  } catch {
    return false;
  }
  return false;
}

function normalizeComparableUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    return u.href.replace(/\/$/, '');
  } catch {
    return String(rawUrl).trim();
  }
}

export default function ReaderWebViewScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const colorScheme = useColorScheme();
  const isDarkMode = colorScheme === 'dark';

  const { isLoaded, load, show: showRewarded } = useAppRewarded(CURRENT_AD_PROVIDER, {
    unitId: ADMOB_REWARDED_UNIT,
    requestNonPersonalizedAdsOnly: true,
  });

  const initialUrl = toMobileStart((route.params as RouteParams)?.initialUrl || GUEST_URL);
  const webRef = React.useRef<WebView>(null);
  const settingsRef = React.useRef<FilterSettings>(DEFAULT_FILTER_SETTINGS);

  // 세션 흐름별 홈 기준
  const HOME_URL = initialUrl.includes('ranto28') ? GUEST_URL : FEED_URL;

  const [settings, setSettings] = React.useState<FilterSettings>(DEFAULT_FILTER_SETTINGS);
  const [show, setShow] = React.useState(false);
  const [showDev, setShowDev] = React.useState(false);
  const [showMoreActions, setShowMoreActions] = React.useState(false);
  const [canGoBack, setCanGoBack] = React.useState(false);
  const [currentUrl, setCurrentUrl] = React.useState(initialUrl);
  const [headerTitle, setHeaderTitle] = React.useState<string>('');
  const [pageKind, setPageKind] = React.useState<ReaderPageKind>(() => getReaderPageKind(initialUrl));
  const [isReadingPost, setIsReadingPost] = React.useState(false);
  const [isPlaybackPaused, setIsPlaybackPaused] = React.useState(false);
  const [playbackProgress, setPlaybackProgress] = React.useState({
    currentUtteranceIndex: 0,
    currentUtteranceCount: 0,
  });
  const [readingList, setReadingList] = React.useState<ReadingListState>(createReadingListState);
  const [showReadingList, setShowReadingList] = React.useState(false);
  const [showPlaylistPicker, setShowPlaylistPicker] = React.useState(false);
  const [playlistPickerItems, setPlaylistPickerItems] = React.useState<PlaylistItem[]>([]);
  const [isPlaylistCollecting, setIsPlaylistCollecting] = React.useState(false);
  const [capturedPlaylistItemUrls, setCapturedPlaylistItemUrls] = React.useState<string[]>([]);
  const [capturingPlaylistItemUrl, setCapturingPlaylistItemUrl] = React.useState<string | null>(null);
  const [showPostSearchOverlay, setShowPostSearchOverlay] = React.useState(false);
  const [postSearchInput, setPostSearchInput] = React.useState('');
  const [postSearchStats, setPostSearchStats] = React.useState<PostSearchStats | null>(null);
  const [speechSpeedLevel, setSpeechSpeedLevel] = React.useState<1 | 2 | 3>(2);
  const speechRateRef = React.useRef(0.95);
  const postSearchInputRef = React.useRef<TextInput>(null);
  const notificationPermissionAskedRef = React.useRef(false);
  const isReadingPostRef = React.useRef(false);
  const readingListRef = React.useRef<ReadingListState>(createReadingListState());
  const pendingContentActionRef = React.useRef<PendingContentAction>(null);
  const pendingListCaptureRef = React.useRef<PendingListCapture | null>(null);
  const playlistCacheRef = React.useRef<{ sourceUrl: string; items: PlaylistItem[] } | null>(null);
  const ttsGatewayRef = React.useRef(createAndroidTtsGateway());
  const isPostPage = pageKind === 'post';
  const canUsePostListActions = isPostListUrl(currentUrl);
  const actionLayout = React.useMemo(
    () => getReaderActionLayout({ pageKind, canUsePostListActions }),
    [canUsePostListActions, pageKind]
  );
  const isCurrentPostReading = React.useMemo(() => {
    const currentItem = readingList.items[readingList.currentIndex];
    return isReadingPost && currentItem?.url === normalizeComparableUrl(currentUrl);
  }, [currentUrl, isReadingPost, readingList.currentIndex, readingList.items]);
  const miniPlayer = React.useMemo(() => getReadingListMiniPlayer(readingList), [readingList]);
  const miniPlayerProgress = React.useMemo(() => {
    if (!miniPlayer) return 0;
    return getReadingListItemProgress({
      isPlaying: isReadingPost,
      itemIndex: miniPlayer.index,
      currentIndex: readingList.currentIndex,
      ...playbackProgress,
    }).progress;
  }, [isReadingPost, miniPlayer, playbackProgress, readingList.currentIndex]);
  const postSearchQuery = postSearchInput.trim();
  const isPostSearchDeepScanActive =
    !!settings.enablePostSearchFilter && !!settings.postSearchKeyword && !!settings.enablePostSearchDeepScan;
  const visiblePostSearchStats =
    postSearchStats && postSearchStats.query === postSearchQuery ? postSearchStats : null;
  const postSearchStatusText = React.useMemo(() => {
    if (!postSearchQuery) return '';
    if (!visiblePostSearchStats || !visiblePostSearchStats.active) {
      return '현재 화면에서 바로 찾습니다';
    }
    if (visiblePostSearchStats.matched > 0) {
      return `${visiblePostSearchStats.matched}건 표시 중`;
    }
    if (visiblePostSearchStats.deepScan) {
      return '아래 게시글 계속 찾는 중';
    }
    return '현재 화면에는 결과 없음';
  }, [postSearchQuery, visiblePostSearchStats]);

  const speechRate = React.useMemo(() => {
    if (speechSpeedLevel === 1) return 0.85;
    if (speechSpeedLevel === 3) return 1.08;
    return 0.95;
  }, [speechSpeedLevel]);

  React.useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);
  React.useEffect(() => {
    isReadingPostRef.current = isReadingPost;
  }, [isReadingPost]);
  React.useEffect(() => {
    setPostSearchInput(settings.postSearchKeyword);
  }, [settings.postSearchKeyword]);
  React.useEffect(() => {
    if (!showPostSearchOverlay) return;
    const timer = setTimeout(() => {
      postSearchInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, [showPostSearchOverlay]);
  React.useEffect(() => {
    if (!canUsePostListActions) {
      setShowPostSearchOverlay(false);
    }
  }, [canUsePostListActions]);

  const cycleSpeechSpeed = React.useCallback(() => {
    setSpeechSpeedLevel((prev) => {
      const next = prev === 3 ? 1 : ((prev + 1) as 2 | 3);
      speechRateRef.current = next === 1 ? 0.85 : next === 3 ? 1.08 : 0.95;
      return next;
    });
  }, []);

  /**
   * 낭독은 포그라운드 서비스로 돌아가므로 Android 13+에서 알림 권한이 없으면
   * 재생은 되지만 알림의 이전·중지·다음을 쓸 수 없다. 시작 직전에 한 번만 묻는다.
   */
  const ensureNotificationPermission = React.useCallback(async () => {
    if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
    if (notificationPermissionAskedRef.current) return;
    notificationPermissionAskedRef.current = true;
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert(
          '알림 권한 없음',
          '낭독은 계속 재생되지만, 알림에서 이전·중지·다음을 조작할 수 없어요.'
        );
      }
    } catch {
      // 권한 요청이 실패해도 낭독 자체는 시작한다
    }
  }, []);

  const palette = React.useMemo(
    () => ({
      background: isDarkMode ? '#0f172a' : '#ffffff',
      headerBackground: isDarkMode ? '#0f172a' : '#ffffff',
      headerBorder: isDarkMode ? 'rgba(148,163,184,0.35)' : '#e5e7eb',
      textPrimary: isDarkMode ? '#f8fafc' : '#111827',
      textSecondary: isDarkMode ? '#cbd5f5' : '#6b7280',
      buttonBorder: isDarkMode ? 'rgba(148,163,184,0.35)' : '#d1d5db',
      buttonBackground: isDarkMode ? 'rgba(148,163,184,0.12)' : '#ffffff',
      // 재생 중 항목 강조 — 다크모드에서 제목색(거의 흰색)이 묻히지 않게 배경도 함께 뒤집는다
      readingListActiveBackground: isDarkMode ? 'rgba(59,130,246,0.24)' : '#eff6ff',
      readingListAccent: isDarkMode ? '#93c5fd' : '#2563eb',
      readingListProgressTrack: isDarkMode ? 'rgba(147,197,253,0.3)' : '#bfdbfe',
    }),
    [isDarkMode]
  );

  const updateSettings = React.useCallback((next: FilterSettings) => {
    settingsRef.current = next;
    setSettings(next);
  }, []);

  const updateReadingList = React.useCallback((next: ReadingListState) => {
    readingListRef.current = next;
    setReadingList(next);
    void persistReadingList(next);
    return next;
  }, []);

  const addCurrentPostToReadingList = React.useCallback(
    (content: string, url: string, metadata?: Pick<ReadingListItem, 'title' | 'author'>) => {
      const normalizedUrl = normalizeComparableUrl(url || currentUrl);
      if (!normalizedUrl) return null;
      const item: ReadingListItem = {
        id: normalizedUrl,
        url: normalizedUrl,
        title: metadata?.title || headerTitle || '제목 없는 글',
        author: metadata?.author || '',
        content,
        addedAt: Date.now(),
      };
      const next = addReadingItem(readingListRef.current, item);
      updateReadingList(next);
      return next.items.findIndex((entry) => entry.url === normalizedUrl);
    },
    [currentUrl, headerTitle, updateReadingList]
  );

  const prepareCurrentPostPlayback = React.useCallback(
    (content: string, url: string, extractedTitle: string) => {
      const normalizedUrl = normalizeComparableUrl(url || currentUrl);
      if (!normalizedUrl) return null;

      const result = prepareReadingListPlayback(readingListRef.current, {
        id: normalizedUrl,
        url: normalizedUrl,
        title: resolveReadingListTitle({ extractedTitle, headerTitle }),
        author: '',
        content,
        addedAt: Date.now(),
      });
      updateReadingList(result.state);
      return result;
    },
    [currentUrl, headerTitle, updateReadingList]
  );

  const startNativeReading = React.useCallback(
    async (state: ReadingListState, startIndex: number) => {
      const items = buildNativePlaybackItems(state);
      const selectedId = state.items[startIndex]?.id;
      const nativeIndex = items.findIndex((item) => item.id === selectedId);
      if (nativeIndex < 0) {
        Alert.alert('알림', '읽을 본문 텍스트를 찾지 못했어요.');
        return;
      }
      const next = setReadingListCurrentIndex(state, startIndex);
      updateReadingList(next);
      await ensureNotificationPermission();
      await ttsGatewayRef.current.start({ items, startIndex: nativeIndex, rate: speechRateRef.current });
      setIsReadingPost(true);
    },
    [ensureNotificationPermission, updateReadingList]
  );

  const appendNativeReading = React.useCallback(async (item: ReadingListItem) => {
    const utterances = buildSpeechQueueFromContent(item.content).map((part) => part.text);
    if (!utterances.length) {
      Alert.alert('알림', '읽을 본문 텍스트를 찾지 못했어요.');
      return;
    }
    await ttsGatewayRef.current.append({ id: item.id, title: item.title, utterances });
  }, []);

  /**
   * 서비스는 start 시점의 순서를 들고 있으므로, 재생 중에 목록을 바꾸면 새 순서를 알려 줘야
   * 다음 글부터 사용자가 정한 순서로 읽는다.
   */
  const syncNativeQueueOrder = React.useCallback((state: ReadingListState) => {
    if (!isReadingPostRef.current) return;
    void ttsGatewayRef.current.reorder(buildNativePlaybackItems(state)).catch(() => {
      // 서비스가 이미 멈춘 경우이므로 목록 편집 자체는 그대로 둔다
    });
  }, []);

  React.useEffect(() => {
    let active = true;
    void loadReadingList().then((saved) => {
      if (!active) return;
      readingListRef.current = saved;
      setReadingList(saved);
    });
    const unsubscribe = ttsGatewayRef.current.subscribe((event) => {
      if (!active) return;
      const hasPlaybackSession = event.state === 'playing' || event.state === 'paused';
      setIsReadingPost(hasPlaybackSession);
      setIsPlaybackPaused(event.state === 'paused');
      setPlaybackProgress({
        currentUtteranceIndex: event.currentUtteranceIndex,
        currentUtteranceCount: event.currentUtteranceCount,
      });
      if (hasPlaybackSession) {
        updateReadingList(syncPlaybackPosition(readingListRef.current, event));
      }
      if (event.state === 'error' && event.error) Alert.alert('낭독 오류', event.error);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // 1) 광고 로드
  React.useEffect(() => {
    console.log('[ReaderWebView] initAds');
    let cancelled = false;
    initAds().then(() => {
      if (!cancelled) load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  // 2) DOM 필터 룰 주입
  const applyRulesToWeb = React.useCallback((raw: FilterSettings) => {
    const s = normalizeFilterSettings(raw);
    console.log('[ReaderWebView] applyRulesToWeb', {
      enablePostSearchFilter: !!s.enablePostSearchFilter,
      postSearchKeyword: s.postSearchKeyword || '',
      enablePostSearchDeepScan: !!s.enablePostSearchDeepScan,
      enableSearchFilter: !!s.enableSearchFilter,
      searchKeyword: s.searchKeyword || '',
    });
    const rulesObject = {
      enableLikeFilter: s.enableLikeFilter,
      minLikes: s.minLikes | 0,
      enableUserFilter: s.enableUserFilter,
      blockedUsers: s.blockedUsers || [],
      ownerOnly: !!s.ownerOnly,
      enableSearchFilter: !!s.enableSearchFilter,
      searchKeyword: s.searchKeyword || '',
      enablePostSearchFilter: !!s.enablePostSearchFilter,
      postSearchKeyword: s.postSearchKeyword || '',
      enablePostSearchDeepScan: !!s.enablePostSearchDeepScan,
      enableFavoriteFilter: !!s.enableFavoriteFilter,
      favoriteUsers: s.favoriteUsers || [],
    };
    const payload = JSON.stringify(rulesObject);
    const safePayload = payload.replace(/</g, '\\u003C');
    const literal = JSON.stringify(safePayload);
    const bridgeMessage = JSON.stringify({
      type: 'RF_SET_RULES',
      rules: rulesObject,
    }).replace(/</g, '\\u003C');
    const code = `(function(){
      try{
        var payload = ${literal};
        function clearDebugBadge(win){
          try{
            var doc = win.document;
            if (!doc || !doc.body) return;
            var id = '__rf-post-search-canary';
            var node = doc.getElementById(id);
            if (node && node.parentNode) {
              node.parentNode.removeChild(node);
            }
          } catch (_) {}
        }
        function applyTo(win, depth){
          if (!win || depth > 6) return;
          try{ clearDebugBadge(win); }catch(_){}
          try{ win.__RF_SET_RULES && win.__RF_SET_RULES(payload); }catch(_){}
          try{
            var frameCount = win.frames ? win.frames.length : 0;
            for (var i = 0; i < frameCount; i += 1) {
              applyTo(win.frames[i], depth + 1);
            }
          }catch(_){}
        }
        applyTo(window, 0);
      }catch(_){}
    })();true;`;
    webRef.current?.postMessage(bridgeMessage);
    webRef.current?.injectJavaScript(code);
  }, []);

  // 3) 설정 로드
  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await loadFilterSettings();
        if (!active) return;
        const normalized = normalizeFilterSettings(stored);
        updateSettings(normalized);
        applyRulesToWeb(normalized);
      } catch (error) {
        console.warn('[ReaderWebView] failed to load filter settings', error);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyRulesToWeb, updateSettings]);

  const persist = React.useCallback(
    async (next: FilterSettings) => {
      const normalized = normalizeFilterSettings(next);
      updateSettings(normalized);
      applyRulesToWeb(normalized);
      try {
        await persistFilterSettings(normalized);
      } catch (error) {
        console.warn('[ReaderWebView] failed to persist filter settings', error);
      }
    },
    [applyRulesToWeb, updateSettings]
  );

  const handleSettingsChange = React.useCallback(
    (s: FilterSettings) => {
      void persist(s);
    },
    [persist]
  );

  const applyPostSearchKeyword = React.useCallback(
    (value: string) => {
      setPostSearchInput(value);
      const current = settingsRef.current;
      console.log('[Post Search Input]', {
        value,
        enabled: !!value.trim(),
      });
      void persist({
        ...current,
        enablePostSearchFilter: !!value.trim(),
        postSearchKeyword: value,
        enablePostSearchDeepScan: false,
      });
    },
    [persist]
  );

  const openPostSearchOverlay = React.useCallback(() => {
    setPostSearchInput(settingsRef.current.postSearchKeyword || '');
    setShowPostSearchOverlay(true);
  }, []);

  const closePostSearchOverlay = React.useCallback(() => {
    setShowPostSearchOverlay(false);
  }, []);

  const clearPostSearchKeyword = React.useCallback(() => {
    const current = settingsRef.current;
    setPostSearchInput('');
    setPostSearchStats(null);
    void persist({
      ...current,
      enablePostSearchFilter: false,
      postSearchKeyword: '',
      enablePostSearchDeepScan: false,
    });
  }, [persist]);

  const startPostSearchDeepScan = React.useCallback(() => {
    const keyword = postSearchInput.trim();
    if (!keyword) return;
    const current = settingsRef.current;
    void persist({
      ...current,
      enablePostSearchFilter: true,
      postSearchKeyword: keyword,
      enablePostSearchDeepScan: true,
    });
  }, [persist, postSearchInput]);

  const stopPostSearchDeepScan = React.useCallback(() => {
    const current = settingsRef.current;
    void persist({
      ...current,
      enablePostSearchFilter: !!current.postSearchKeyword,
      postSearchKeyword: current.postSearchKeyword,
      enablePostSearchDeepScan: false,
    });
  }, [persist]);

  const addBlockedUser = React.useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const current = settingsRef.current;
      const blocked = new Set(current.blockedUsers || []);
      blocked.add(trimmed);
      void persist({
        ...current,
        enableUserFilter: true,
        blockedUsers: Array.from(blocked),
      });
    },
    [persist]
  );

  const addFavoriteUser = React.useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const current = settingsRef.current;
      const favorites = new Set(current.favoriteUsers || []);
      favorites.add(trimmed);
      void persist({
        ...current,
        enableFavoriteFilter: settings.enableFavoriteFilter,
        favoriteUsers: Array.from(favorites),
      });
    },
    [persist]
  );

  const handleAuthorLongPress = React.useCallback(
    (author: string) => {
      const name = author.trim();
      if (!name) return;
      Alert.alert(
        '작성자 관리',
        `'${name}' 작성자를 어떻게 처리할까요?`,
        [
          { text: '선호 추가', onPress: () => addFavoriteUser(name) },
          { text: '차단', style: 'destructive', onPress: () => addBlockedUser(name) },
          { text: '취소', style: 'cancel' },
        ],
        { cancelable: true }
      );
    },
    [addBlockedUser, addFavoriteUser]
  );

  const navigateToUrl = React.useCallback((rawUrl: string) => {
    const nextUrl = String(rawUrl || '').trim();
    if (!nextUrl) return;
    webRef.current?.injectJavaScript(`location.href=${JSON.stringify(nextUrl)}; true;`);
  }, []);

  const stopSpeechPlayback = React.useCallback(() => {
    void ttsGatewayRef.current.stop();
    setIsReadingPost(false);
    setIsPlaybackPaused(false);
  }, []);

  const requestPostContentExtraction = React.useCallback(() => {
    webRef.current?.injectJavaScript(POST_CONTENT_EXTRACT_IIFE);
  }, []);

  // 4) 브리지 메시지 처리
  const onMessage = React.useCallback(
    (e: any) => {
      try {
        const msg = JSON.parse(e.nativeEvent.data || '{}');

        if (msg?.type === 'READY') {
          console.log('Filter ready:', msg);
          setTimeout(() => {
            applyRulesToWeb(settingsRef.current);
          }, 500);
        }

        if (msg?.type === 'DEBUG') {
          if (typeof msg?.t === 'string' && (msg.t.startsWith('post-search:') || msg.t === 'rules:update')) {
            console.log('[Post Search Debug]', msg.t, msg.d);
          }
          console.log('[Filter Debug]', msg);
        }

        if (msg?.type === 'ERROR' || msg?.type === 'FATAL_ERROR') {
          console.error('[Filter Error]', msg);
        }

        if (msg?.type === 'STATS') {
          console.log('[Filter Stats]', msg);
        }

        if (msg?.type === 'POST_STATS') {
          setPostSearchStats({
            active: !!msg.active,
            query: String(msg.query || ''),
            total: Number(msg.total || 0),
            matched: Number(msg.matched || 0),
            hidden: Number(msg.hidden || 0),
            deepScan: !!msg.deepScan,
            loadedMatch: !!msg.loadedMatch,
            pageHost: String(msg.pageHost || ''),
            pagePath: String(msg.pagePath || ''),
          });
          console.log('[Post Filter Stats]', msg);
          console.log('[Post Filter Summary]', {
            active: !!msg.active,
            query: String(msg.query || ''),
            total: Number(msg.total || 0),
            matched: Number(msg.matched || 0),
            hidden: Number(msg.hidden || 0),
            deepScan: !!msg.deepScan,
            loadedMatch: !!msg.loadedMatch,
            pageHost: String(msg.pageHost || ''),
            pagePath: String(msg.pagePath || ''),
            cardScanMode: msg.cardScan?.mode || '',
            cardScanTotal: Number(msg.cardScan?.total || 0),
            fallbackRejected: msg.cardScan?.fallbackRejected || null,
            firstSample: Array.isArray(msg.samples) ? msg.samples[0] || null : null,
          });
        }

        if (msg?.type === 'LONGPRESS_AUTHOR' && msg.author) {
          handleAuthorLongPress(String(msg.author));
        }

        if (msg?.type === 'PAGE_INFO') {
          const href = String(msg.href || '');
          const nextPageKind = getReaderPageKind(href);
          setCurrentUrl(href);
          setPageKind(nextPageKind);

          if (nextPageKind === 'post' && msg.title) {
            const title = (msg.title || '').toString().trim();
            if (!title.startsWith('댓글 : ')) {
              setHeaderTitle(title);
              const normalizedUrl = normalizeComparableUrl(href);
              const existingIndex = readingListRef.current.items.findIndex(
                (item) => item.url === normalizedUrl && isFallbackReadingListTitle(item.title)
              );
              if (existingIndex >= 0) {
                updateReadingList({
                  ...readingListRef.current,
                  items: readingListRef.current.items.map((item, index) =>
                    index === existingIndex ? { ...item, title } : item
                  ),
                });
              }
            }
          } else {
            setHeaderTitle('');
          }

          if (nextPageKind === 'post') {
            const pendingCapture = pendingListCaptureRef.current;
            if (pendingCapture && normalizeComparableUrl(href) === normalizeComparableUrl(pendingCapture.item.url)) {
              setTimeout(() => requestPostContentExtraction(), 350);
            }
          }
        }

        if (msg?.type === 'POST_PLAYLIST') {
          const pageContext = msg?.pageContext || {};
          if (
            shouldExcludeNonNeighborBlogPlaylist({
              isDirectBlogHome: pageContext.isDirectBlogHome === true,
              isNeighborPage: pageContext.isNeighborPage,
            })
          ) {
            setIsPlaylistCollecting(false);
            Alert.alert('읽기 목록', '이웃 블로그의 글만 담을 수 있어요.');
            return;
          }

          const items: Array<any> = Array.isArray(msg.items) ? msg.items : [];
          const seen = new Set<string>();
          const extractedPlaylist = filterNeighborPlaylistItems(
            items
              .map((item: any) => {
                const url = normalizeComparableUrl(item?.url);
                return {
                  url,
                  title: String(item?.title || '').trim(),
                  author: String(item?.author || '').trim(),
                  publishedAt: typeof item?.publishedAt === 'number' ? item.publishedAt : undefined,
                  visualTop: typeof item?.visualTop === 'number' ? item.visualTop : undefined,
                  isNeighbor: item?.isNeighbor !== false,
                  isRecommended: item?.isRecommended === true,
                  isNeighborReaction: item?.isNeighborReaction === true,
                  isSubscribed: item?.isSubscribed === true,
                };
              })
              .filter((item: PlaylistItem): item is PlaylistItem => {
                if (!item.url || seen.has(item.url)) return false;
                seen.add(item.url);
                return true;
              })
          );
          const sourceUrl = normalizeComparableUrl(msg.href || currentUrl);
          const cachedItems =
            playlistCacheRef.current?.sourceUrl === sourceUrl ? playlistCacheRef.current.items : [];
          const playlist = appendPlaylistBatch(cachedItems, extractedPlaylist);

          if (!playlist.length) {
            Alert.alert('알림', '현재 화면에서 읽기 목록에 담을 게시글을 찾지 못했어요.');
            return;
          }

          playlistCacheRef.current = { sourceUrl, items: playlist };
          setPlaylistPickerItems(playlist);
          setCapturedPlaylistItemUrls(readingListRef.current.items.map((item) => item.url));
          setShowPlaylistPicker(true);
        }

        if (msg?.type === 'POST_PLAYLIST_STREAM_STATUS') {
          const sourceUrl = normalizeComparableUrl(msg.href || currentUrl);
          if (sourceUrl === normalizeComparableUrl(currentUrl)) {
            setIsPlaylistCollecting(msg.status === 'loading');
          }
        }

        if (msg?.type === 'POST_CONTENT_TEXT') {
          const content = String(msg.text || '').trim();
          const messageUrl = normalizeComparableUrl(msg.href);
          const messageTitle = String(msg.title || '');
          const pendingAction = pendingContentActionRef.current;
          pendingContentActionRef.current = null;
          const pendingCapture = pendingListCaptureRef.current;

          if (!content) {
            if (pendingAction === 'read-from-list') setIsReadingPost(false);
            if (pendingCapture && shouldRetryReadingListContentExtraction(pendingCapture.contentRetryCount)) {
              pendingListCaptureRef.current = {
                ...pendingCapture,
                contentRetryCount: pendingCapture.contentRetryCount + 1,
              };
              setTimeout(() => requestPostContentExtraction(), 500);
              return;
            }
            if (pendingCapture) {
              pendingListCaptureRef.current = null;
              setCapturingPlaylistItemUrl(null);
              navigateToUrl(pendingCapture.returnUrl);
              Alert.alert('읽기 목록', '선택한 글의 본문을 찾지 못해 담지 못했어요.');
              return;
            }
            Alert.alert('알림', '읽을 본문 텍스트를 찾지 못했어요.');
            return;
          }

          if (pendingCapture) {
            pendingListCaptureRef.current = null;
            setCapturedPlaylistItemUrls((urls) => markCapturedPlaylistItem(urls, pendingCapture.item.url));
            setCapturingPlaylistItemUrl(null);
            addCurrentPostToReadingList(content, messageUrl, pendingCapture.item);
            navigateToUrl(pendingCapture.returnUrl);
            const savedMessage = `'${pendingCapture.item.title}'을(를) 읽기 목록에 담았어요.`;
            if (Platform.OS === 'android') ToastAndroid.show(savedMessage, ToastAndroid.SHORT);
            else Alert.alert('읽기 목록', savedMessage);
            return;
          }

          if (pendingAction === 'read-from-list') {
            const playback = prepareCurrentPostPlayback(content, messageUrl, messageTitle);
            if (!playback) {
              setIsReadingPost(false);
              Alert.alert('알림', '이 글의 주소를 확인하지 못했어요.');
              return;
            }
            if (isReadingPost) {
              if (playback.added) {
                void appendNativeReading(playback.state.items[playback.index])
                  .then(() => {
                    Alert.alert('읽기 목록', '글을 추가했어요. 현재 글이 끝난 뒤 이어 읽습니다.');
                  })
                  .catch(() => {
                    Alert.alert('읽기 목록', '글은 저장했지만 재생 큐에 추가하지 못했어요.');
                  });
              }
              return;
            }
            void startNativeReading(playback.state, playback.index).catch(() => {
              setIsReadingPost(false);
              Alert.alert('낭독 오류', '낭독을 시작하지 못했어요. 앱을 다시 설치해 주세요.');
            });
          }
        }
      } catch (err) {
        console.error('Error handling WebView message:', err);
      }
    },
    [
      applyRulesToWeb,
      addCurrentPostToReadingList,
      appendNativeReading,
      handleAuthorLongPress,
      navigateToUrl,
      requestPostContentExtraction,
      prepareCurrentPostPlayback,
      isReadingPost,
      currentUrl,
      startNativeReading,
      updateReadingList,
    ]
  );

  // 5) URL/히스토리 추적 (로그인 리디렉션 등도 캐치)
  const onNavChange = React.useCallback(
    (s: WebViewNavigation) => {
      try {
        setCanGoBack(!!s.canGoBack);
        if (s.url) {
          const nextPageKind = getReaderPageKind(s.url);
          setCurrentUrl(s.url);
          setPageKind(nextPageKind);
          if (nextPageKind !== 'post') {
            setHeaderTitle('');
          }
          setTimeout(() => {
            applyRulesToWeb(settingsRef.current);
          }, 120);
        }
      } catch {
        // ignore parse errors
      }
    },
    [applyRulesToWeb]
  );

  const handleReadPost = React.useCallback(() => {
    if (isCurrentPostReading) {
      stopSpeechPlayback();
      return;
    }

    const existingIndex = readingListRef.current.items.findIndex(
      (item) => item.url === normalizeComparableUrl(currentUrl)
    );
    if (
      existingIndex >= 0 &&
      !isFallbackReadingListTitle(readingListRef.current.items[existingIndex].title)
    ) {
      if (isReadingPost) {
        Alert.alert('읽기 목록', '이미 읽기 목록에 있는 글입니다.');
        return;
      }
      void startNativeReading(readingListRef.current, existingIndex).catch(() => {
        setIsReadingPost(false);
        Alert.alert('낭독 오류', '낭독을 시작하지 못했어요. 앱을 다시 설치해 주세요.');
      });
      return;
    }

    pendingContentActionRef.current = 'read-from-list';
    requestPostContentExtraction();
  }, [
    currentUrl,
    isCurrentPostReading,
    isReadingPost,
    requestPostContentExtraction,
    startNativeReading,
    stopSpeechPlayback,
  ]);

  const handleOpenReadingListItem = React.useCallback(
    (url: string) => {
      setShowReadingList(false);
      navigateToUrl(url);
    },
    [navigateToUrl]
  );

  const stopPlaylistCollection = React.useCallback(() => {
    setIsPlaylistCollecting(false);
    webRef.current?.injectJavaScript('window.__rfStopPlaylistStream && window.__rfStopPlaylistStream(); true;');
  }, []);

  const closePlaylistPicker = React.useCallback(() => {
    stopPlaylistCollection();
    setShowPlaylistPicker(false);
  }, [stopPlaylistCollection]);

  const handleCaptureFromPostList = React.useCallback(() => {
    setShowReadingList(false);
    const currentListUrl = normalizeComparableUrl(currentUrl);
    if (playlistCacheRef.current?.sourceUrl === currentListUrl && playlistCacheRef.current.items.length > 0) {
      setPlaylistPickerItems(playlistCacheRef.current.items);
      setCapturedPlaylistItemUrls(readingListRef.current.items.map((item) => item.url));
      setShowPlaylistPicker(true);
    }
    setIsPlaylistCollecting(true);
    webRef.current?.injectJavaScript(`${POST_PLAYLIST_EXTRACT_IIFE}\n${POST_PLAYLIST_STREAM_IIFE}`);
  }, [currentUrl]);

  const handleSelectPostForReadingList = React.useCallback(
    (item: PlaylistItem) => {
      if (pendingListCaptureRef.current) return;
      stopPlaylistCollection();
      pendingListCaptureRef.current = { item, returnUrl: currentUrl, contentRetryCount: 0 };
      setCapturingPlaylistItemUrl(item.url);
      navigateToUrl(item.url);
    },
    [currentUrl, navigateToUrl, stopPlaylistCollection]
  );

  const handleReadListItem = React.useCallback(
    (index: number) => {
      if (isReadingPost && readingListRef.current.currentIndex === index) {
        if (isPlaybackPaused) {
          void ttsGatewayRef.current.resume().catch(() => {
            Alert.alert('낭독 오류', '낭독을 재개하지 못했어요.');
          });
          return;
        }
        stopSpeechPlayback();
        return;
      }
      void startNativeReading(readingListRef.current, index).catch(() => {
        setIsReadingPost(false);
        Alert.alert('낭독 오류', '낭독을 시작하지 못했어요. 앱을 다시 설치해 주세요.');
      });
    },
    [isPlaybackPaused, isReadingPost, startNativeReading, stopSpeechPlayback]
  );

  const handleMiniPlayerToggle = React.useCallback(() => {
    if (isPlaybackPaused) {
      void ttsGatewayRef.current.resume().catch(() => {
        Alert.alert('낭독 오류', '낭독을 재개하지 못했어요.');
      });
      return;
    }
    if (isReadingPost) {
      void ttsGatewayRef.current.pause().catch(() => {
        Alert.alert('낭독 오류', '낭독을 일시정지하지 못했어요.');
      });
      return;
    }
    const currentIndex = readingListRef.current.currentIndex >= 0 ? readingListRef.current.currentIndex : 0;
    handleReadListItem(currentIndex);
  }, [handleReadListItem, isPlaybackPaused, isReadingPost]);

  const handleRemoveReadingListItem = React.useCallback(
    (id: string) => {
      const next = removeReadingItem(readingListRef.current, id);
      updateReadingList(next);
      syncNativeQueueOrder(next);
    },
    [syncNativeQueueOrder, updateReadingList]
  );

  const handleClearReadingList = React.useCallback(async () => {
    const confirmed = await confirmAsync(
      '읽기 목록 전체 삭제',
      '저장한 글과 현재 재생 목록을 모두 지울까요?',
      '전체 삭제',
      '취소'
    );
    if (!confirmed) return;

    stopSpeechPlayback();
    updateReadingList(clearReadingList(readingListRef.current));
  }, [stopSpeechPlayback, updateReadingList]);

  const handleMoveReadingListItem = React.useCallback(
    (index: number, direction: 'up' | 'down') => {
      const next = moveReadingItem(readingListRef.current, index, direction);
      updateReadingList(next);
      syncNativeQueueOrder(next);
    },
    [syncNativeQueueOrder, updateReadingList]
  );

  // 6) 메인으로 복귀
  const goToInitialScreen = React.useCallback(() => {
    navigation.reset({ index: 0, routes: [{ name: 'LoginDecision', params: { reason: 'manual' } }] });
  }, [navigation]);

  const handleBack = React.useCallback(() => {
    if (isStartUrl(currentUrl) || isLoginDomain(currentUrl) || isHomeUrl(currentUrl)) {
      goToInitialScreen();
      return;
    }
    if (currentUrl.includes('recommendation.naver') || currentUrl.includes('Recommendation.naver')) {
      goToInitialScreen();
      return;
    }
    if (canGoBack) {
      webRef.current?.goBack();
      return;
    }
    const js = `location.href='${HOME_URL.replace(/'/g, "\\'")}'; true;`;
    webRef.current?.injectJavaScript(js);
  }, [HOME_URL, canGoBack, currentUrl, goToInitialScreen]);

  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [handleBack]);

  const activeCount = [
    settings.enableLikeFilter,
    settings.enableUserFilter && settings.blockedUsers.length > 0,
    settings.ownerOnly,
    settings.enableSearchFilter && !!settings.searchKeyword,
    settings.enablePostSearchFilter && !!settings.postSearchKeyword,
    settings.enableFavoriteFilter && (settings.favoriteUsers?.length ?? 0) > 0,
  ].filter(Boolean).length;

  const onRequest = async () => {
    const pick = await confirmAsync(
      '개발 요청 & 문의하기',
      '광고를 시청하면 개발자에게 큰 도움이 됩니다.\n\n시청하지 않아도 요청은 보낼 수 있어요.',
      '광고보기',
      '건너뛰기'
    );

    if (pick) {
      if (!isLoaded) {
        Alert.alert('잠시만요', '광고를 불러오는 중입니다. 잠시 후 다시 시도해 주세요 🙏');
        load();
        return;
      }
      try {
        await showRewarded();
        setShowDev(true);
      } catch {
        Alert.alert('알림', '광고를 표시할 수 없었습니다. 바로 요청 폼을 열게요.');
        setShowDev(true);
      }
    } else {
      setShowDev(true);
    }
  };

  return (
    <SafeAreaView style={[S.safe, { backgroundColor: palette.background }]}>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={palette.headerBackground}
      />

      <View
        style={[
          S.header,
          {
            backgroundColor: palette.headerBackground,
            borderBottomColor: palette.headerBorder,
          },
        ]}
      >
        <Pressable onPress={handleBack} style={S.side} hitSlop={8}>
          <Text style={[S.backIcon, { color: palette.textPrimary }]}>‹</Text>
          <Text style={[S.backLabel, { color: palette.textPrimary }]}>뒤로</Text>
        </Pressable>

        <Text
          style={[S.headerTitle, { color: palette.textPrimary }]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {headerTitle || ''}
        </Text>

        <View style={S.sideRight}>
          {actionLayout.showHeaderSearch && (
            <Pressable
              onPress={showPostSearchOverlay ? closePostSearchOverlay : openPostSearchOverlay}
              style={[
                S.reqBtn,
                {
                  borderColor:
                    showPostSearchOverlay || (settings.enablePostSearchFilter && !!settings.postSearchKeyword)
                      ? '#0284c7'
                      : palette.buttonBorder,
                  backgroundColor:
                    showPostSearchOverlay || (settings.enablePostSearchFilter && !!settings.postSearchKeyword)
                      ? '#e0f2fe'
                      : palette.buttonBackground,
                },
              ]}
            >
              <Text style={[S.reqText, { color: '#0369a1' }]}>⌕</Text>
            </Pressable>
          )}
          {actionLayout.showHeaderReadingList && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`목록 ${readingList.items.length}`}
              onPress={() => setShowReadingList(true)}
              style={[
                S.reqBtn,
                {
                  borderColor: readingList.items.length > 0 ? '#0284c7' : palette.buttonBorder,
                  backgroundColor: palette.buttonBackground,
                },
              ]}
            >
              <Text style={[S.reqText, { color: palette.textPrimary }]}>목록 {readingList.items.length}</Text>
            </Pressable>
          )}
          {actionLayout.showHeaderPlaylistCapture && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="현재 화면 글을 듣기 목록에 담기"
              onPress={handleCaptureFromPostList}
              style={[S.reqBtn, { borderColor: '#0284c7', backgroundColor: '#eff6ff' }]}
            >
              <Text style={[S.reqText, { color: '#0369a1' }]}>듣기 담기</Text>
            </Pressable>
          )}
          {actionLayout.showHeaderFilter && (
            <HeaderFilterButton
              activeCount={activeCount}
              onPress={() => setShow(true)}
              tone={isDarkMode ? 'dark' : 'light'}
            />
          )}
          {actionLayout.showMoreMenu && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="더보기"
              onPress={() => setShowMoreActions(true)}
              style={S.moreButton}
              hitSlop={8}
            >
              <Text style={[S.moreButtonText, { color: palette.textPrimary }]}>⋯</Text>
            </Pressable>
          )}
        </View>
      </View>

      {showPostSearchOverlay && (
        <View pointerEvents="box-none" style={S.searchOverlayWrap}>
          <View
            style={[
              S.searchOverlay,
              {
                backgroundColor: palette.headerBackground,
                borderColor: palette.headerBorder,
              },
            ]}
          >
            <TextInput
              ref={postSearchInputRef}
              value={postSearchInput}
              onChangeText={applyPostSearchKeyword}
              onSubmitEditing={startPostSearchDeepScan}
              placeholder="게시글 검색"
              placeholderTextColor={palette.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={[S.searchInput, { color: palette.textPrimary }]}
            />
            {!!postSearchInput && (
              <Pressable onPress={clearPostSearchKeyword} style={S.searchActionBtn}>
                <Text style={[S.searchActionText, { color: palette.textSecondary }]}>지우기</Text>
              </Pressable>
            )}
            {!!postSearchQuery && (
              <Pressable
                onPress={isPostSearchDeepScanActive ? stopPostSearchDeepScan : startPostSearchDeepScan}
                style={S.searchActionBtn}
              >
                <Text
                  style={[
                    S.searchActionText,
                    { color: isPostSearchDeepScanActive ? '#dc2626' : '#2563eb' },
                  ]}
                >
                  {isPostSearchDeepScanActive ? '찾기중지' : '아래더찾기'}
                </Text>
              </Pressable>
            )}
            <Pressable onPress={closePostSearchOverlay} style={S.searchActionBtn}>
              <Text style={[S.searchActionText, { color: palette.textPrimary }]}>닫기</Text>
            </Pressable>
          </View>
          {!!postSearchQuery && (
            <View
              style={[
                S.searchStatusBar,
                {
                  backgroundColor: palette.headerBackground,
                  borderColor: palette.headerBorder,
                },
              ]}
            >
              <Text style={[S.searchStatusText, { color: palette.textSecondary }]}>
                {postSearchStatusText}
              </Text>
            </View>
          )}
        </View>
      )}

      <WebView
        ref={webRef}
        source={{ uri: initialUrl }}
        userAgent={MOBILE_UA}
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        javaScriptCanOpenWindowsAutomatically
        setSupportMultipleWindows
        onOpenWindow={(e) => {
          const url = e?.nativeEvent?.targetUrl;
          if (url) {
            webRef.current?.injectJavaScript(`location.href='${String(url).replace(/'/g, "\\'")}'; true;`);
          }
        }}
        javaScriptEnabled
        domStorageEnabled
        androidLayerType="hardware"
        allowsBackForwardNavigationGestures
        onMessage={onMessage}
        onNavigationStateChange={onNavChange}
        onShouldStartLoadWithRequest={() => true}
        injectedJavaScriptBeforeContentLoaded={`${FEED_SUBSCRIPTION_CAPTURE_IIFE}\n${DOM_FILTER_IIFE_FILTERS}\n${TITLE_PROBE_IIFE}\ntrue;`}
        injectedJavaScriptForMainFrameOnly={false}
        style={[S.web, { backgroundColor: palette.background }]}
      />

      {actionLayout.showFloatingRead && (
        <ReaderFloatingControl
          mode="read"
          isReading={isCurrentPostReading}
          bottom={miniPlayer ? 94 : undefined}
          onPress={handleReadPost}
        />
      )}

      {miniPlayer && (
        <ReaderMiniPlayer
          title={miniPlayer.title}
          index={miniPlayer.index}
          total={miniPlayer.total}
          progress={miniPlayerProgress}
          isPlaying={isReadingPost}
          isPaused={isPlaybackPaused}
          onTogglePlayback={handleMiniPlayerToggle}
          onOpenPlaylist={() => setShowReadingList(true)}
        />
      )}

      {isReadingPost && (
        <Pressable
          onPress={cycleSpeechSpeed}
          style={[S.speedFab, miniPlayer && S.speedFabWithMiniPlayer]}
          android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: false }}
        >
          <Text style={S.speedFabText}>{speechSpeedLevel}단계</Text>
        </Pressable>
      )}

      <Modal
        visible={showPlaylistPicker}
        transparent
        animationType="slide"
        onRequestClose={closePlaylistPicker}
      >
        <View style={S.readingListBackdrop}>
          <View style={[S.readingListSheet, { backgroundColor: palette.background }]}>
            <View style={S.readingListHeader}>
              <Text style={[S.readingListTitle, { color: palette.textPrimary }]}>듣기 목록에 담기</Text>
              <Pressable onPress={closePlaylistPicker} hitSlop={8}>
                <Text style={[S.readingListClose, { color: palette.textSecondary }]}>닫기</Text>
              </Pressable>
            </View>
            <Text style={[S.playlistPickerHint, { color: palette.textSecondary }]}>
              {isPlaylistCollecting
                ? '최신 글을 계속 불러오는 중이에요. 바로 담거나 잠시 후 더 많은 글을 골라 보세요.'
                : '들을 글을 고르면 하단 플레이어에서 바로 재생할 수 있어요.'}
            </Text>
            <ScrollView contentContainerStyle={S.readingListItems}>
              {playlistPickerItems.map((item) => {
                const isCaptured = capturedPlaylistItemUrls.includes(item.url);
                const isCapturing = capturingPlaylistItemUrl === item.url;
                const authorText = getPlaylistItemAuthorText(item.author);

                return (
                  <Pressable
                    key={item.url}
                    disabled={!!capturingPlaylistItemUrl || isCaptured}
                    style={[
                      S.readingListItemMain,
                      S.playlistPickerItem,
                      { borderColor: palette.headerBorder },
                      (capturingPlaylistItemUrl || isCaptured) && S.playlistPickerItemDisabled,
                    ]}
                    onPress={() => handleSelectPostForReadingList(item)}
                  >
                    <View style={S.playlistPickerContent}>
                      <Text style={[S.readingListItemTitle, { color: palette.textPrimary }]} numberOfLines={2}>
                        {item.title}
                      </Text>
                      {authorText && (
                        <Text style={[S.playlistPickerAuthor, { color: palette.textSecondary }]} numberOfLines={1}>
                          {authorText}
                        </Text>
                      )}
                    </View>
                    <Text style={[S.playlistPickerAdd, isCaptured && S.playlistPickerAdded]}>
                      {isCapturing ? '담는 중...' : isCaptured ? '✓ 담김' : '담기'}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showReadingList}
        transparent
        animationType="slide"
        onRequestClose={() => setShowReadingList(false)}
      >
        <View style={S.readingListBackdrop}>
          <View style={[S.readingListSheet, { backgroundColor: palette.background }]}>
            <View style={S.readingListHeader}>
              <Text style={[S.readingListTitle, { color: palette.textPrimary }]}>읽기 목록</Text>
              <View style={S.readingListHeaderActions}>
                {actionLayout.showReadingListCapture && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="현재 화면 글을 듣기 목록에 담기"
                    onPress={handleCaptureFromPostList}
                    hitSlop={8}
                  >
                    <Text style={S.readingListAdd}>듣기 담기</Text>
                  </Pressable>
                )}
                {readingList.items.length > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="읽기 목록 전체 삭제"
                    onPress={() => void handleClearReadingList()}
                    hitSlop={8}
                  >
                    <Text style={S.readingListClear}>전체 삭제</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => setShowReadingList(false)} hitSlop={8}>
                  <Text style={[S.readingListClose, { color: palette.textSecondary }]}>닫기</Text>
                </Pressable>
              </View>
            </View>
            {readingList.items.length === 0 ? (
              <Text style={[S.readingListEmpty, { color: palette.textSecondary }]}>읽을 글을 추가해 주세요.</Text>
            ) : (
              <ScrollView contentContainerStyle={S.readingListItems}>
                {readingList.items.map((item, index) => {
                  const authorText = getPlaylistItemAuthorText(item.author);
                  const itemProgress = getReadingListItemProgress({
                    isPlaying: isReadingPost,
                    itemIndex: index,
                    currentIndex: readingList.currentIndex,
                    ...playbackProgress,
                  });
                  const itemActionLabels = getReadingListItemActionLabels(
                    item.title,
                    itemProgress.isActive && isPlaybackPaused
                  );
                  return (
                    <View
                      key={item.id}
                      style={[
                        S.readingListItem,
                        itemProgress.isActive && [
                          S.readingListItemActive,
                          { backgroundColor: palette.readingListActiveBackground },
                        ],
                        { borderColor: palette.headerBorder },
                      ]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={itemActionLabels.play}
                        style={S.readingListItemMain}
                        onPress={() => handleReadListItem(index)}
                      >
                        <Text style={[S.readingListItemIndex, { color: palette.textSecondary }]}>{index + 1}</Text>
                        <View style={S.readingListItemContent}>
                          <View style={S.readingListItemTitleRow}>
                            {itemProgress.isActive && (
                              <Text style={[S.readingListPlayingIcon, { color: palette.readingListAccent }]}>♬</Text>
                            )}
                            <Text style={[S.readingListItemTitle, { color: palette.textPrimary }]} numberOfLines={2}>
                              {item.title}
                            </Text>
                          </View>
                          {authorText && (
                            <Text style={[S.readingListItemAuthor, { color: palette.textSecondary }]} numberOfLines={1}>
                              {authorText}
                            </Text>
                          )}
                          {itemProgress.isActive && (
                            <View
                              style={[
                                S.readingListProgressTrack,
                                { backgroundColor: palette.readingListProgressTrack },
                              ]}
                            >
                              <View
                                style={[
                                  S.readingListProgressFill,
                                  {
                                    width: `${Math.round(itemProgress.progress * 100)}%`,
                                    backgroundColor: palette.readingListAccent,
                                  },
                                ]}
                              />
                            </View>
                          )}
                        </View>
                      </Pressable>
                      <View style={S.readingListOrderActions}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={itemActionLabels.open}
                          onPress={() => handleOpenReadingListItem(item.url)}
                          hitSlop={8}
                        >
                          <Text style={[S.readingListOpen, { color: palette.readingListAccent }]}>↗</Text>
                        </Pressable>
                        <Pressable
                          disabled={index === 0}
                          onPress={() => handleMoveReadingListItem(index, 'up')}
                          hitSlop={6}
                        >
                          <Text
                            style={[
                              S.readingListOrder,
                              { color: palette.readingListAccent },
                              index === 0 && S.readingListOrderDisabled,
                            ]}
                          >
                            ↑
                          </Text>
                        </Pressable>
                        <Pressable
                          disabled={index === readingList.items.length - 1}
                          onPress={() => handleMoveReadingListItem(index, 'down')}
                          hitSlop={6}
                        >
                          <Text
                            style={[
                              S.readingListOrder,
                              { color: palette.readingListAccent },
                              index === readingList.items.length - 1 && S.readingListOrderDisabled,
                            ]}
                          >
                            ↓
                          </Text>
                        </Pressable>
                      </View>
                      <Pressable onPress={() => handleRemoveReadingListItem(item.id)} hitSlop={8}>
                        <Text style={S.readingListRemove}>삭제</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={showMoreActions}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMoreActions(false)}
      >
        <Pressable style={S.moreBackdrop} onPress={() => setShowMoreActions(false)}>
          <View style={[S.moreMenu, { backgroundColor: palette.headerBackground }]}>
            <Pressable
              onPress={() => {
                setShowMoreActions(false);
                void onRequest();
              }}
              style={S.moreMenuItem}
            >
              <Text style={[S.moreMenuText, { color: palette.textPrimary }]}>요청 및 문의</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      <FilterModal
        visible={show}
        onClose={() => setShow(false)}
        currentSettings={settings}
        onSettingsChange={handleSettingsChange}
      />

      <DevRequestModal
        visible={showDev}
        onClose={() => setShowDev(false)}
        appName="댓글 필터"
        defaultEmail={undefined}
      />
    </SafeAreaView>
  );
}

const S = StyleSheet.create({
  safe: { flex: 1 },
  web: { flex: 1 },
  header: {
    height: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  side: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingRight: 8, minWidth: 72 },
  sideRight: { minWidth: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  backIcon: { fontSize: 20, marginRight: 2 },
  backLabel: { fontSize: 15, fontWeight: '600' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '600', paddingHorizontal: 8 },
  reqBtn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqText: {
    fontWeight: '600',
  },
  moreButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  moreButtonText: {
    fontSize: 23,
    lineHeight: 25,
    fontWeight: '700',
    marginTop: -8,
  },
  speedFab: {
    position: 'absolute',
    right: 16,
    bottom: 146,
    minWidth: 72,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    elevation: 5,
  },
  speedFabWithMiniPlayer: { bottom: 164 },
  speedFabText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  moreBackdrop: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    paddingTop: 58,
    paddingRight: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.16)',
  },
  moreMenu: {
    minWidth: 156,
    borderRadius: 12,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  moreMenuItem: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  moreMenuText: {
    fontSize: 14,
    fontWeight: '700',
  },
  readingListBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  readingListSheet: {
    maxHeight: '72%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
  },
  readingListHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  readingListHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  readingListTitle: { fontSize: 19, fontWeight: '700' },
  readingListClose: { fontSize: 15, fontWeight: '600' },
  readingListAdd: { color: '#2563eb', fontSize: 15, fontWeight: '700' },
  readingListClear: { color: '#dc2626', fontSize: 15, fontWeight: '700' },
  readingListEmpty: { paddingVertical: 32, textAlign: 'center', fontSize: 15 },
  readingListItems: { paddingTop: 14, gap: 2 },
  readingListItem: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  readingListItemActive: {
    backgroundColor: '#eff6ff',
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  readingListItemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  readingListItemIndex: { width: 30, fontSize: 14, fontWeight: '600' },
  readingListItemContent: { flex: 1, paddingRight: 12 },
  readingListItemTitleRow: { flexDirection: 'row', alignItems: 'center' },
  readingListItemTitle: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '500' },
  readingListItemAuthor: { marginTop: 3, fontSize: 12, fontWeight: '500' },
  readingListPlayingIcon: { color: '#2563eb', fontSize: 16, fontWeight: '700', marginRight: 6 },
  readingListProgressTrack: {
    height: 4,
    marginTop: 7,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: '#bfdbfe',
  },
  readingListProgressFill: {
    height: '100%',
    minWidth: 4,
    borderRadius: 2,
    backgroundColor: '#2563eb',
  },
  readingListRemove: { color: '#dc2626', fontSize: 14, fontWeight: '600', padding: 6 },
  readingListOrderActions: { flexDirection: 'row', gap: 5, paddingHorizontal: 6 },
  readingListOpen: { fontSize: 19, fontWeight: '700', padding: 2 },
  readingListOrder: { fontSize: 17, fontWeight: '700', padding: 2 },
  readingListOrderDisabled: { color: 'rgba(148,163,184,0.55)' },
  playlistPickerHint: { marginTop: 10, fontSize: 13, lineHeight: 19 },
  playlistPickerItem: { minHeight: 58, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 2 },
  playlistPickerContent: { flex: 1, minWidth: 0, paddingRight: 12 },
  playlistPickerAuthor: { marginTop: 3, fontSize: 12, fontWeight: '500' },
  playlistPickerItemDisabled: { opacity: 0.55 },
  playlistPickerAdd: { color: '#2563eb', fontSize: 14, fontWeight: '700', padding: 6 },
  playlistPickerAdded: { color: '#16a34a' },
  searchOverlayWrap: {
    position: 'absolute',
    top: 56,
    left: 12,
    right: 12,
    zIndex: 20,
  },
  searchOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  searchActionBtn: {
    marginLeft: 12,
    paddingVertical: 4,
  },
  searchActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  searchStatusBar: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  searchStatusText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
