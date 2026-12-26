/* ページの共通部品（枠・記事カード・商品カード）。文言は c.t（サイトの言語）から取る */
import type { Article, Ctx, Persona, Product } from './data';

export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** http(s) の URL だけを通す（javascript: などを href に入れない） */
export const safeUrl = (u: string | null | undefined): string | null => {
  try {
    const url = new URL(String(u));
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
};

/**
 * 編集コメントの中の http(s) の URL をリンクにする。ほかの文字はエスケープする。
 * 文末の句読点・閉じかっこはリンクに含めない。編集部が書いたリンクだが、検索エンジンの評価は渡さない（nofollow）
 */
export function linkify(s: string, plain: (text: string) => string = esc): string {
  let out = '';
  let last = 0;
  for (const m of s.matchAll(/https?:\/\/[^\s<>"'（）「」『』【】、。]+/g)) {
    const text = m[0].replace(/[.,!?;:)\]]+$/, '');
    const href = safeUrl(text);
    out += plain(s.slice(last, m.index));
    out += href ? `<a href="${esc(href)}" target="_blank" rel="nofollow noopener noreferrer">${esc(text)}</a>` : esc(text);
    last = m.index + text.length;
  }
  return out + plain(s.slice(last));
}

/*
 * 編集部まとめの本文で、取り上げた記事のタイトルと同じ言葉に色を付ける（色は、その記事のペルソナの色）。
 * 日本語は単語の区切りが無いので、本文とタイトルの両方にある、ひと続きの言葉を探す。
 * 短すぎる言葉（「ということ」など）に付かないよう、KEYWORD_MIN 文字以上で、漢字・カタカナ・英数字を 2 文字以上含むものだけにする
 */
const KEYWORD_MIN = 4;
const STRONG = /[\u4e00-\u9fff\u3005\u30a0-\u30ffA-Za-z0-9０-９Ａ-Ｚａ-ｚ]/g;
/** 言葉の前後から外す文字（空白・句読点・かっこ。先頭のひらがなと、最後の助詞 1 文字も） */
const trimKeyword = (w: string): string =>
  w.replace(/^[\sぁ-ゖ、。・,.!?！？「」『』（）()【】〜~:：|｜/]+/, '').replace(/[\s、。・,.!?！？「」『』（）()【】〜~:：|｜/]+$/, '').replace(/[のにをはがとでもへや]$/, '');

export interface Keyword {
  word: string;
  color: string;
  /** カーソルを置いたときに出す説明（無ければ出さない） */
  title?: string;
}

/** 本文と各記事のタイトルの両方にある言葉。長いものから並べる（重なったら長いほうを使う） */
export function sharedKeywords(body: string, articles: Article[]): Keyword[] {
  const found = new Map<string, Keyword>();
  for (const a of articles) {
    const t = a.title;
    for (let i = 0; i < t.length; i++) {
      // i から始まる、本文にもある最も長い言葉
      let len = 0;
      while (i + len < t.length && body.includes(t.slice(i, i + len + 1))) len++;
      if (len < KEYWORD_MIN) continue;
      const word = trimKeyword(t.slice(i, i + len));
      if (word.length < KEYWORD_MIN || (word.match(STRONG)?.length ?? 0) < 2) continue;
      if (!found.has(word)) found.set(word, { word, color: a.persona_color || 'var(--accent)', title: a.title });
    }
  }
  // ほかの言葉の一部になっているものは外す
  const words = [...found.values()].sort((x, y) => y.word.length - x.word.length);
  return words.filter((k, i) => !words.slice(0, i).some((longer) => longer.word.includes(k.word)));
}

/** 文字をエスケープし、keywords の言葉を <mark> で囲む（長い言葉を先に探す。英字の大文字・小文字は区別しない） */
export function markKeywords(s: string, keywords: Keyword[]): string {
  // 英字だけを小文字にする（toLowerCase は文字によって長さが変わり、位置がずれるため）
  const fold = (x: string): string => x.replace(/[A-ZＡ-Ｚ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 32));
  const list = keywords.filter((k) => k.word).map((k) => ({ ...k, lower: fold(k.word) })).sort((x, y) => y.word.length - x.word.length);
  if (!list.length) return esc(s);
  const lower = fold(s);
  let out = '';
  let i = 0;
  while (i < s.length) {
    const k = list.find((x) => lower.startsWith(x.lower, i));
    if (k) {
      const title = k.title ? ` title="${esc(k.title)}"` : '';
      out += `<mark class="kw" style="--c:${esc(k.color)}"${title}>${esc(s.slice(i, i + k.word.length))}</mark>`;
      i += k.word.length;
    } else {
      out += esc(s[i]);
      i++;
    }
  }
  return out;
}

/** 日付（日本時間） */
export const day = (c: Ctx, iso: string): string =>
  new Date(iso).toLocaleDateString(c.t.dateLocale, { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric' });

const yen = (n: number): string => '¥' + n.toLocaleString('ja-JP');

/** 商品のカテゴリ。DB の category には「書籍, IT」のようにカンマ区切りで複数入る */
export const categoriesOf = (category: string): string[] => [...new Set(category.split(/[,、]/).map((c) => c.trim()).filter(Boolean))];

/** Amazon アソシエイトの規約で、サイトに載せることが求められている文 */
export const amazonStatement = (c: Ctx): string => c.t.amazonStatement(esc(c.site.name));

/** 記事の一覧の 1 件 */
/** 公開からこの日数以内の記事は、カードを目立たせて NEW の印を付ける */
const NEW_DAYS = 5;

/** 記事カード。words を渡すと、ひとことの中のその言葉に、記事のペルソナの色を付ける（検索結果） */
export function articleCard(c: Ctx, a: Article, words: string[] = []): string {
  const marks: Keyword[] = words.map((word) => ({ word, color: a.persona_color || 'var(--accent)' }));
  const isNew = Date.now() - Date.parse(a.published_at) < NEW_DAYS * 864e5;
  return `
    <article class="card${isNew ? ' new' : ''}">
      <div class="meta">
        ${isNew ? `<span class="new-badge">${esc(c.t.newBadge)}</span>` : ''}
        ${a.persona_name ? `<a class="persona" href="/articles?p=${encodeURIComponent(a.persona_handle ?? '')}" style="--c:${esc(a.persona_color)}">${esc(a.persona_name)}</a>` : ''}
        <span>${esc(c.t.kind[a.kind] ?? a.kind)} · ${esc(a.source_name)}</span>
        <time datetime="${esc(a.published_at)}">${day(c, a.published_at)}</time>
      </div>
      <h2><a href="/a/${a.no}">${esc(a.title)}</a></h2>
      <p class="comment">${linkify(a.editor_comment, (t) => markKeywords(t, marks))}</p>
    </article>`;
}

/**
 * 画像つきのリンクカード（編集部まとめで取り上げた記事）。画像は元のサイトのものをそのまま出す（このサイトには置かない）。
 * カード全体は記事ページへのリンク。出典名の横に、元の記事へのリンクも置く。画像が無ければ、種類（ニュース・YouTube など）の印を出す
 */
export function linkCard(c: Ctx, a: Article): string {
  const img = safeUrl(a.image_url);
  const href = safeUrl(a.url);
  const kind = c.t.kind[a.kind] ?? a.kind;
  return `
    <article class="linkcard">
      <a class="lc-thumb${a.kind === 'YOUTUBE' ? ' video' : ''}" href="/a/${a.no}" tabindex="-1" aria-hidden="true">
        ${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span>${esc(kind)}</span>`}
      </a>
      <div class="lc-body">
        <div class="meta">
          ${a.persona_name ? `<span class="persona" style="--c:${esc(a.persona_color)}">${esc(a.persona_name)}</span>` : ''}
          <span>${esc(kind)} · ${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(a.source_name)} ↗</a>` : esc(a.source_name)}</span>
        </div>
        <h3><a href="/a/${a.no}">${esc(a.title)}</a></h3>
        <p>${esc(a.editor_comment.replace(/\s+/g, ' ').slice(0, 90))}${a.editor_comment.length > 90 ? '…' : ''}</p>
      </div>
    </article>`;
}

/**
 * 商品カード。リンク先はアフィリエイトのリンクそのもの（転送で隠さない）。
 * クリックは、下の CLICK_SCRIPT がこっそり /c に知らせて数える（数えられなくても、リンクはそのまま動く）
 */
export function productCard(c: Ctx, p: Product, placement: 'side' | 'article' | 'list', ctx: { articleNo?: number; personaHandle?: string } = {}): string {
  const href = safeUrl(p.url);
  if (!href) return '';
  const img = safeUrl(p.image_url);
  return `
    <a class="product" href="${esc(href)}" target="_blank" rel="sponsored noopener"
       data-pid="${esc(p.id)}" data-s="${placement}"${ctx.articleNo ? ` data-a="${ctx.articleNo}"` : ''}${ctx.personaHandle ? ` data-h="${esc(ctx.personaHandle)}"` : ''}>
      <span class="pr">PR</span>
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
      <strong>${esc(p.name)}</strong>
      <small>${esc(categoriesOf(p.category).join(' / '))}${p.price ? ` · ${yen(p.price)}` : ''}</small>
      <span class="go">${esc(c.t.aspButton[p.asp] ?? c.t.aspButton.other)} ↗</span>
    </a>`;
}

export function productBox(c: Ctx, title: string, items: string[]): string {
  const cards = items.filter(Boolean);
  if (!cards.length) return '';
  return `<section class="products"><h3>${esc(title)} <small>${esc(c.t.adLabel)}</small></h3>${cards.join('')}</section>`;
}

// ページの表示と、商品リンクのクリックを数える。ページを離れても届く sendBeacon を使う。
// 表示は、ページの種類などを <body data-pv data-a data-h> から読む（先読み中のページは、実際に開かれてから数える）。
// GA4 が動いているときは、クリックを GA4 のイベント（affiliate_click）としても送る
export const CLICK_SCRIPT = `
(function () {
var d = document.body.dataset;
function send(path, data) { try { navigator.sendBeacon(path, new Blob([JSON.stringify(data)], { type: 'application/json' })); } catch (_) {} }
function count(e) {
  var a = e.target.closest && e.target.closest('a[data-pid]'); if (!a) return;
  var no = a.dataset.a ? Number(a.dataset.a) : null, h = a.dataset.h || null;
  send('/c', { p: a.dataset.pid, s: a.dataset.s, a: no, h: h });
  if (window.gtag) window.gtag('event', 'affiliate_click', { product_id: a.dataset.pid, product_name: (a.querySelector('strong') || {}).textContent || '', placement: a.dataset.s, article_no: no ? String(no) : undefined, persona: h || undefined });
}
document.addEventListener('click', count); document.addEventListener('auxclick', count);
// 編集部まとめのブックマーク: 読者のログインがまだ無いので、付けずに、ログインが必要と知らせる
var toast, timer;
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-bookmark]'); if (!b) return;
  if (!toast) { toast = document.createElement('div'); toast.className = 'toast'; toast.setAttribute('role', 'alert'); document.body.appendChild(toast); }
  toast.textContent = b.dataset.bookmark; toast.hidden = false;
  clearTimeout(timer); timer = setTimeout(function () { toast.hidden = true; }, 6000);
});
// 検索ページ: 検索した言葉をこのブラウザだけに残し（最大 10 件）、#recent-searches に並べる。サーバーには送らない
var box = document.getElementById('recent-searches'), KEY = 'pw_searches';
if (box) {
  var list = []; try { list = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (_) {}
  if (!Array.isArray(list)) list = [];
  var input = document.querySelector('form.search input[name=q]'), q = input ? input.value.replace(/\\s+/g, ' ').trim().toLowerCase() : '';
  if (q) { list = [q].concat(list.filter(function (k) { return k !== q; })).slice(0, 10); try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (_) {} }
  var chips = box.querySelector('.chips');
  list.forEach(function (k) {
    if (typeof k !== 'string') return;
    var a = document.createElement('a'); a.href = '/search?q=' + encodeURIComponent(k); a.textContent = k; if (k === q) a.className = 'on'; chips.appendChild(a);
  });
  if (chips.children.length) box.hidden = false;
  box.querySelector('[data-clear-searches]').addEventListener('click', function () { try { localStorage.removeItem(KEY); } catch (_) {} box.hidden = true; });
}
function view() { if (d.pv) send('/v', { t: d.pv, a: d.a ? Number(d.a) : null, h: d.h || null, d: d.d ? Number(d.d) : null }); }
if (document.prerendering) document.addEventListener('prerenderingchange', view, { once: true }); else view();
})();`;

/**
 * Google アナリティクス 4。測定 ID は、この <script> の data-id から読む（スクリプトの中身はサイトで変わらないので、CSP のハッシュで許せる）。
 * data-ask="1" のサイトは、訪問者が「同意する」を押すまで GA4 を読み込まない（Cookie も置かない）。選んだ結果はこのブラウザに残し、
 * フッターの「Cookie の設定」から選び直せる。同意を取り消したら、GA4 の Cookie（_ga…）を消す。
 * ページの種類・記事番号・ペルソナを、GA4 のカスタムディメンション（page_type / article_no / persona）として送る
 */
export const GA_SCRIPT = `
(function () {
var s = document.currentScript, id = s.dataset.id, ask = s.dataset.ask === '1', d = document.body.dataset;
var KEY = 'pw_analytics', box = document.getElementById('consent'), loaded = false;
window.dataLayer = window.dataLayer || [];
window.gtag = function () { window.dataLayer.push(arguments); };
gtag('consent', 'default', { analytics_storage: ask ? 'denied' : 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
function load() {
  if (loaded) return; loaded = true;
  gtag('consent', 'update', { analytics_storage: 'granted' });
  gtag('js', new Date());
  gtag('config', id, { page_type: d.pv || 'other', article_no: d.a || undefined, persona: d.h || undefined });
  var g = document.createElement('script'); g.async = true; g.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id); document.head.appendChild(g);
}
if (!ask) { load(); return; }
function get() { try { return localStorage.getItem(KEY); } catch (_) { return null; } }
function put(v) { try { localStorage.setItem(KEY, v); } catch (_) {} }
function clearCookies() {
  document.cookie.split(/;\\s*/).forEach(function (c) {
    var name = c.split('=')[0]; if (name.indexOf('_ga') !== 0) return;
    var host = location.hostname.split('.');
    for (var i = 0; i < host.length - 1; i++) document.cookie = name + '=; Max-Age=0; Path=/; Domain=.' + host.slice(i).join('.');
    document.cookie = name + '=; Max-Age=0; Path=/';
  });
}
var choice = get();
if (choice === 'granted') load(); else if (choice !== 'denied' && box) box.hidden = false;
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-consent]'); if (!b) return;
  var v = b.dataset.consent;
  if (v === 'settings') { e.preventDefault(); if (box) box.hidden = false; return; }
  put(v); if (box) box.hidden = true;
  if (v === 'granted') load();
  else { if (loaded) gtag('consent', 'update', { analytics_storage: 'denied' }); clearCookies(); }
});
})();`;

/** GA4 の測定 ID の形（G-XXXXXXX）。違う値が入っていたら GA4 は使わない */
export const gaId = (v: string | undefined): string | null => (v && /^G-[A-Z0-9]{4,20}$/.test(v.trim()) ? v.trim() : null);

/** PV を数えるための、ページの種類など（<body> の data-*）。404 など noindex のページは数えない */
function pvAttrs(c: Ctx, o: PageOpts): string {
  if (o.noindex) return '';
  const path = c.url.pathname.replace(/\/+$/, '') || '/';
  const fixed: Record<string, string> = { '/': 'home', '/articles': 'articles', '/products': 'products', '/about': 'about', '/privacy': 'privacy', '/ad': 'ad' };
  const h = o.activeHandle ? ` data-h="${esc(o.activeHandle)}"` : '';
  // 記事紹介をペルソナで絞ったときは、今までのペルソナのページと同じ 'persona' として数える
  if (path === '/articles' && o.activeHandle) return ` data-pv="persona"${h}`;
  if (fixed[path]) return ` data-pv="${fixed[path]}"`;
  const dg = /^\/d\/(\d+)$/.exec(path);
  if (dg) return ` data-pv="digest" data-d="${dg[1]}"`;
  const m = /^\/a\/(\d+)$/.exec(path);
  if (m) return ` data-pv="article" data-a="${m[1]}"${h}`;
  return '';
}

const CSS = `
:root { --bg:#f7f6f2; --surface:#fff; --text:#1d1d1f; --text-2:#5f6368; --border:#e3e1da; --accent:#0f8f86; --navy:#13294b; }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--text); font:15px/1.75 var(--font); }
a { color:inherit; }
.notice { background:var(--navy); color:#fff; font-size:12px; text-align:center; padding:6px 16px; }
.notice a { color:#fff; }
header.site { background:var(--surface); border-bottom:1px solid var(--border); }
.wrap { max-width:1080px; margin:0 auto; padding:0 16px; }
.head { display:flex; align-items:center; gap:12px; padding:14px 0 10px; }
.head img { width:40px; height:40px; border-radius:8px; }
.head a { text-decoration:none; }
.head strong { display:block; font-size:20px; letter-spacing:.3px; }
.head small { display:block; color:var(--text-2); font-size:12px; }
form.search { display:flex; gap:6px; max-width:520px; padding:0 0 10px; }
form.search input { flex:1; min-width:0; font:inherit; font-size:14px; padding:7px 12px; border:1px solid var(--border); border-radius:8px; background:var(--bg); color:var(--text); }
form.search input:focus { outline:2px solid var(--accent); outline-offset:-1px; background:var(--surface); }
form.search button { flex-shrink:0; font:inherit; font-size:13px; font-weight:700; padding:7px 14px; border:0; border-radius:8px; background:var(--navy); color:#fff; cursor:pointer; }
nav.personas { display:flex; gap:6px; overflow-x:auto; padding:0 0 12px; }
nav.personas a { flex-shrink:0; text-decoration:none; font-size:13px; padding:5px 12px; border-radius:99px; border:1px solid var(--border); background:var(--bg); white-space:nowrap; }
nav.personas a.on { background:var(--navy); color:#fff; border-color:var(--navy); }
nav.months { padding:4px 0 0; }
nav.filter { padding:4px 0 0; }
nav.filter a { --c:var(--navy); }
nav.filter a.on { background:var(--c); border-color:var(--c); }
nav.months a { font-size:12px; padding:3px 10px; }
.hero { padding:28px 0 8px; }
.hero h1 { font-size:24px; line-height:1.4; margin:0 0 6px; }
.hero p { color:var(--text-2); margin:0; }
.layout { display:grid; grid-template-columns:minmax(0,1fr) 300px; gap:28px; padding:20px 0 48px; }
/* 記事詳細: PC は右に商品、スマホ・タブレットは「記事 → 商品 → 関連記事」の順に並べる */
.layout.detail { grid-template-areas:"main side" "rel side"; grid-template-rows:auto 1fr; row-gap:0; }
.layout.detail > article.full { grid-area:main; }
.layout.detail > .related { grid-area:rel; }
.layout.detail > aside { grid-area:side; }
.card { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:16px 18px; margin-bottom:12px; }
.card h2 { font-size:17px; line-height:1.5; margin:4px 0 6px; }
.card h2 a { text-decoration:none; }
.card h2 a:hover { text-decoration:underline; }
.card.new { border-color:var(--accent); box-shadow:inset 4px 0 0 var(--accent); }
.digest-badge { font-size:10px; font-weight:700; letter-spacing:.04em; color:#fff; background:var(--navy); border-radius:4px; padding:1px 6px; }
.bookmark { margin-left:auto; font:inherit; font-weight:700; color:var(--text-2); background:var(--surface); border:1px solid var(--border); border-radius:999px; padding:3px 12px; cursor:pointer; }
.bookmark:hover { color:var(--text); border-color:var(--text-2); }
.toast { position:fixed; left:50%; bottom:24px; transform:translateX(-50%); z-index:50; width:max-content; max-width:calc(100% - 32px); background:#8f1d1d; color:#fff; font-size:14px; font-weight:700; border-radius:8px; padding:12px 18px; box-shadow:0 6px 20px rgba(0,0,0,.25); }
.toast[hidden] { display:none; }
.card.digest { box-shadow:inset 4px 0 0 var(--navy); }
.card.digest.has-image { display:grid; grid-template-columns:200px minmax(0,1fr); gap:16px; align-items:start; }
.digest-thumb { display:block; aspect-ratio:16/9; border-radius:8px; overflow:hidden; background:#e9e7e0; }
.digest-thumb img { width:100%; height:100%; object-fit:cover; display:block; }
mark.kw { --c:var(--accent); background:color-mix(in srgb, var(--c) 16%, transparent); color:inherit; border-bottom:2px solid var(--c); border-radius:2px; padding:0 1px; font-weight:700; }
.digest-cover { display:block; width:100%; max-height:420px; object-fit:cover; border-radius:10px; margin:0 0 16px; background:#e9e7e0; }
.more { margin:4px 0 0; text-align:center; }
.linkcard { display:grid; grid-template-columns:180px minmax(0,1fr); gap:14px; background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:12px; margin-bottom:12px; }
.linkcard:hover { border-color:var(--accent); }
.lc-thumb { position:relative; display:flex; align-items:center; justify-content:center; aspect-ratio:16/9; border-radius:8px; overflow:hidden; background:#e9e7e0; text-decoration:none; }
.lc-thumb img { width:100%; height:100%; object-fit:cover; }
.lc-thumb span { font-size:12px; font-weight:700; color:var(--text-2); }
.lc-thumb.video::after { content:'▶'; position:absolute; width:36px; height:36px; border-radius:50%; background:rgba(0,0,0,.6); color:#fff; font-size:14px; display:flex; align-items:center; justify-content:center; padding-left:3px; box-sizing:border-box; }
.lc-body h3 { font-size:15px; line-height:1.5; margin:4px 0; }
.lc-body h3 a { text-decoration:none; }
.lc-body h3 a:hover { text-decoration:underline; }
.lc-body p { margin:0; font-size:13px; color:var(--text-2); overflow-wrap:anywhere; }
.lc-body .meta a { color:inherit; }
.new-badge { font-size:10px; font-weight:700; letter-spacing:.04em; color:#fff; background:var(--accent); border-radius:4px; padding:1px 6px; }
.meta { display:flex; flex-wrap:wrap; gap:4px 10px; font-size:12px; color:var(--text-2); align-items:center; }
.persona { --c:var(--accent); color:var(--c); font-weight:700; text-decoration:none; }
.comment { margin:0; white-space:pre-line; overflow-wrap:anywhere; }
.products h3 { font-size:14px; margin:0 0 10px; }
.products h3 small { font-size:11px; color:var(--text-2); font-weight:400; border:1px solid var(--border); border-radius:4px; padding:0 4px; margin-left:4px; }
.keywords { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:14px; margin-bottom:14px; }
.keywords[hidden] { display:none; }
.keywords h3 { font-size:14px; margin:0 0 10px; }
.chips { display:flex; flex-wrap:wrap; gap:6px; }
.chips a { text-decoration:none; font-size:13px; padding:3px 10px; border-radius:99px; border:1px solid var(--border); background:var(--bg); overflow-wrap:anywhere; }
.chips a:hover { border-color:var(--accent); }
.chips a.on { background:var(--navy); color:#fff; border-color:var(--navy); }
.keywords .clear { margin-top:10px; font:inherit; font-size:12px; color:var(--text-2); background:none; border:0; padding:0; cursor:pointer; text-decoration:underline; }
.product { position:relative; display:block; text-decoration:none; background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:14px; margin-bottom:10px; }
.product:hover { border-color:var(--accent); }
.product img { display:block; width:100%; max-height:160px; object-fit:contain; margin-bottom:8px; }
.product strong { display:block; font-size:14px; line-height:1.5; padding-right:34px; }
.product small { display:block; color:var(--text-2); font-size:12px; }
.product .go { display:inline-block; margin-top:8px; font-size:13px; font-weight:700; color:var(--accent); }
.product-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:12px; margin:0 0 28px; }
.product-grid .product { margin:0; }
.cat { font-size:16px; margin:24px 0 10px; }
.pr-tag { font-size:12px; color:var(--text-2); font-weight:400; border:1px solid var(--border); border-radius:4px; padding:0 5px; vertical-align:middle; }
.pr { position:absolute; top:10px; right:10px; font-size:10px; font-weight:700; color:var(--text-2); border:1px solid var(--border); border-radius:4px; padding:0 5px; background:var(--bg); }
article.full h1 { font-size:24px; line-height:1.45; margin:8px 0 16px; }
.editor { border-left:4px solid var(--accent); background:var(--surface); border-radius:0 10px 10px 0; padding:14px 18px; margin:0 0 20px; }
.editor b { display:block; font-size:12px; color:var(--accent); margin-bottom:4px; }
.editor p { margin:0; font-size:16px; white-space:pre-line; overflow-wrap:anywhere; }
blockquote.quote { margin:0 0 6px; padding:12px 16px; background:#efede6; border-radius:8px; color:#3c3c3f; font-size:14px; }
.src { font-size:13px; color:var(--text-2); margin:0 0 20px; }
.btn { display:inline-block; background:var(--navy); color:#fff; text-decoration:none; font-weight:700; padding:10px 18px; border-radius:8px; }
.prose h1 { font-size:22px; }
.prose h2 { font-size:17px; margin-top:28px; }
.prose iframe.form { display:block; width:100%; max-width:640px; height:1307px; border:0; background:#fff; border-radius:10px; }
.empty { color:var(--text-2); padding:24px 0; }
footer.site { border-top:1px solid var(--border); background:var(--surface); font-size:12px; color:var(--text-2); padding:20px 0 28px; }
footer.site nav { display:flex; flex-wrap:wrap; gap:6px 16px; margin-bottom:8px; }
footer.site p { margin:4px 0; }
.consent { position:fixed; left:16px; right:16px; bottom:16px; z-index:10; max-width:560px; margin:0 auto; background:var(--surface); border:1px solid var(--border); border-radius:10px; box-shadow:0 6px 24px rgba(0,0,0,.15); padding:14px 16px; font-size:13px; }
.consent[hidden] { display:none; }
.consent p { margin:0 0 10px; }
.consent .row { display:flex; gap:8px; flex-wrap:wrap; }
.consent button { font:inherit; font-weight:700; border-radius:8px; padding:8px 16px; cursor:pointer; border:1px solid var(--navy); background:var(--surface); color:var(--navy); }
.consent button.yes { background:var(--navy); color:#fff; }
@media (max-width: 820px) {
  .layout { grid-template-columns:minmax(0,1fr); }
  .layout.detail { grid-template-areas:"main" "side" "rel"; grid-template-rows:auto; }
  .layout.detail > aside:not(:empty) { margin-top:24px; }
  .linkcard { grid-template-columns:110px minmax(0,1fr); gap:10px; padding:10px; }
  .card.digest.has-image { grid-template-columns:minmax(0,1fr); gap:10px; }
  .lc-body p { display:none; }
  .hero h1, article.full h1 { font-size:20px; }
}`;

export interface PageOpts {
  title?: string;
  description?: string;
  /** 正規の URL（例: https://…/a/12） */
  canonical: string;
  personas: Persona[];
  activeHandle?: string;
  /** ヘッダーで強調する、ペルソナ以外のページ */
  section?: 'top' | 'articles' | 'products' | 'search';
  /** 検索欄に入れておく文字（検索結果のページ） */
  query?: string;
  ogType?: 'website' | 'article';
  noindex?: boolean;
}

export function layout(c: Ctx, o: PageOpts, body: string): string {
  const { site, t } = c;
  const fullTitle = o.title ? `${o.title} | ${site.name}` : `${site.name} — ${site.tagline}`;
  const desc = (o.description ?? site.tagline).replace(/\s+/g, ' ').slice(0, 120);
  const origin = new URL(o.canonical).origin;
  return `<!doctype html>
<html lang="${esc(t.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(o.canonical)}">
${o.noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:title" content="${esc(o.title ?? site.name)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="${o.ogType ?? 'website'}">
<meta property="og:url" content="${esc(o.canonical)}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:image" content="${esc(origin)}/logo.png">
<meta name="twitter:card" content="summary">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="apple-touch-icon" href="/logo.png">
<style>:root { --font:${t.font}; }${CSS}${c.theme}</style>
</head>
<body${pvAttrs(c, o)}>
<div class="notice">${t.notice}</div>
<header class="site"><div class="wrap">
  <div class="head"><a href="/"><img src="/logo.png" alt=""></a><a href="/"><strong>${esc(site.name)}</strong><small>${esc(site.tagline)}</small></a></div>
  <form class="search" action="/search" method="get" role="search">
    <input type="search" name="q" value="${esc(o.query ?? '')}" placeholder="${esc(t.searchPlaceholder)}" aria-label="${esc(t.search)}" maxlength="50" enterkeyhint="search">
    <button type="submit">${esc(t.searchButton)}</button>
  </form>
  <nav class="personas">
    <a href="/" class="${o.section === 'top' ? 'on' : ''}">${esc(t.top)}</a>
    <a href="/articles" class="${o.section === 'articles' ? 'on' : ''}">${esc(t.articles)}</a>
    <a href="/products" class="${o.section === 'products' ? 'on' : ''}">${esc(t.products)}</a>
  </nav>
</div></header>
<main class="wrap">${body}</main>
<footer class="site"><div class="wrap">
  <nav><a href="/products">${esc(t.products)}</a><a href="/about">${esc(t.about)}</a><a href="/privacy">${esc(t.privacy)}</a><a href="/ad">${esc(t.ad)}</a>${c.ga && c.consent ? `<a href="/privacy" data-consent="settings">${esc(t.cookieSettings)}</a>` : ''}</nav>
  <p>${amazonStatement(c)}</p>
  <p>${esc(t.sourceRights)}</p>
  <p>© ${esc(site.name)}</p>
</div></footer>
${c.ga && c.consent ? `<div class="consent" id="consent" role="dialog" aria-label="${esc(t.cookieSettings)}" hidden>
  <p>${t.consentText}</p>
  <div class="row"><button class="yes" data-consent="granted">${esc(t.consentAccept)}</button><button data-consent="denied">${esc(t.consentDecline)}</button></div>
</div>` : ''}
<script>${CLICK_SCRIPT}</script>
${c.ga ? `<script data-id="${esc(c.ga)}"${c.consent ? ' data-ask="1"' : ''}>${GA_SCRIPT}</script>` : ''}
</body>
</html>`;
}
