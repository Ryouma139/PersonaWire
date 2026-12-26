/* 各ページ。データを読んで HTML を返す。文言は c.t（サイトの言語）、サイトの名前などは c.site から取る */
import type { Ctx, Digest, Persona, Product } from './data';
import { amazonStatement, articleCard, linkCard, markKeywords, sharedKeywords, categoriesOf, day, esc, layout, linkify, productBox, productCard, safeUrl } from './html';

/** そのペルソナ向けの商品（ペルソナ指定なしなら全商品）から最大 n 件。ペルソナ未指定の商品は誰にでも出す */
function pickProducts(products: Product[], handle: string | undefined, n: number, exclude: string[] = []): Product[] {
  return products
    .filter((p) => !exclude.includes(p.id))
    .filter((p) => !handle || !p.persona_handles.length || p.persona_handles.includes(handle))
    .slice(0, n);
}

/*
 * 月ごとの表示。?m=2026-10 で、その月（日本時間）に公開した記事だけを出す。
 * 記事の一覧の上に、記事のある月を新しい順に並べる（例: すべての月 / 2026年10月 (12) / 2026年9月 (3)）
 */
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
/** 月を選んだときに出す記事の最大数 */
const MONTH_LIMIT = 300;

/** 日時を、日本時間の「YYYY-MM」にする */
const monthOf = (iso: string): string => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 7);

/** ?m= の月。正しくなければ undefined */
function selectedMonth(c: Ctx): { key: string; range: { from: string; to: string } } | undefined {
  const m = MONTH.exec(c.url.searchParams.get('m') ?? '');
  if (!m) return undefined;
  const y = Number(m[1]), mo = Number(m[2]);
  const next = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
  return { key: m[0], range: { from: `${m[0]}-01T00:00:00+09:00`, to: `${next}-01T00:00:00+09:00` } };
}

/** 記事のある月の切り替え。記事が 1 件も無ければ出さない */
function monthNav(c: Ctx, handle: string | undefined, dates: string[], current: string | undefined): string {
  const counts = new Map<string, number>();
  for (const d of dates) counts.set(monthOf(d), (counts.get(monthOf(d)) ?? 0) + 1);
  if (!counts.size) return '';
  const link = (key: string | undefined, label: string): string =>
    `<a href="${esc(articlesUrl(handle, key))}" class="${current === key ? 'on' : ''}">${esc(label)}</a>`;
  return `<nav class="personas months">${link(undefined, c.t.allMonths)}${[...counts]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, n]) => link(key, `${c.t.monthLabel(Number(key.slice(0, 4)), Number(key.slice(5)))} (${n})`))
    .join('')}</nav>`;
}

/** TOP に出す、編集部まとめと新着の記事の数 */
const TOP_DIGESTS = 5;
const TOP_ARTICLES = 6;

/** 一覧に出す、まとめの本文の長さ（文字） */
const DIGEST_EXCERPT = 140;

/** ブックマークのボタン。読者のログインがまだ無いので、押すと、ログインが必要なことを CLICK_SCRIPT が知らせる */
function bookmarkButton(c: Ctx, d: Digest): string {
  const n = d.bookmark_count ?? 0;
  return `<button type="button" class="bookmark" data-bookmark="${esc(c.t.bookmarkNeedsLogin)}" aria-label="${esc(c.t.bookmarkLabel(d.title, n))}">☆ ${esc(c.t.bookmark)}${n ? ` ${n}` : ''}</button>`;
}

/** 編集部まとめの一覧の 1 件 */
function digestCard(c: Ctx, d: Digest): string {
  const text = d.body.replace(/\s+/g, ' ').trim();
  const img = safeUrl(d.image_url);
  return `
    <article class="card digest${img ? ' has-image' : ''}">
      ${img ? `<a class="digest-thumb" href="/d/${d.no}" tabindex="-1" aria-hidden="true"><img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer"></a>` : ''}
      <div>
      <div class="meta">
        <span class="digest-badge">${esc(c.t.digests)}</span>
        <time datetime="${esc(d.published_at)}">${day(c, d.published_at)}</time>
        ${d.article_count ? `<span>${esc(c.t.digestCount(d.article_count))}</span>` : ''}
        ${bookmarkButton(c, d)}
      </div>
      <h2><a href="/d/${d.no}">${esc(d.title)}</a></h2>
      <p class="comment">${esc(text.length > DIGEST_EXCERPT ? text.slice(0, DIGEST_EXCERPT) + '…' : text)}</p>
      </div>
    </article>`;
}

/** TOP（/）。編集部まとめと、新着の記事を少しだけ出す。記事の一覧は /articles */
export async function top(c: Ctx): Promise<string> {
  const [personas, digests, articles, products] = await Promise.all([
    c.db.personas(),
    // まとめのビューが無い（migration 前）などで読めなくても、TOP は出す
    c.db.digests(TOP_DIGESTS).catch((e) => { console.error('public_digests', e instanceof Error ? e.message : e); return [] as Digest[]; }),
    c.db.articles(undefined, TOP_ARTICLES),
    c.db.products(),
  ]);
  const side = pickProducts(products, undefined, 3).map((p) => productCard(c, p, 'side'));
  return layout(c, { canonical: c.url.origin + '/', personas, section: 'top' }, `
    <section class="hero"><h1>${esc(c.site.tagline)}</h1><p>${esc(c.t.heroLead)}</p></section>
    <div class="layout">
      <div>
        <section><h2 class="cat">${esc(c.t.digests)}</h2>${digests.map((d) => digestCard(c, d)).join('') || `<p class="empty">${esc(c.t.noDigests)}</p>`}</section>
        <section><h2 class="cat">${esc(c.t.latestArticles)}</h2>${articles.map((a) => articleCard(c, a)).join('') || `<p class="empty">${esc(c.t.noArticles)}</p>`}
          ${articles.length ? `<p class="more"><a class="btn" href="/articles">${esc(c.t.moreArticles)} →</a></p>` : ''}</section>
      </div>
      <aside>${productBox(c, c.t.homePicks, side)}</aside>
    </div>`);
}

/** 記事紹介の URL。ペルソナ（?p=）と月（?m=）で絞る */
export const articlesUrl = (handle?: string, month?: string): string => {
  const q = new URLSearchParams();
  if (handle) q.set('p', handle);
  if (month) q.set('m', month);
  const qs = q.toString();
  return '/articles' + (qs ? '?' + qs : '');
};

/** 記事紹介のペルソナの切り替え（すべて / 各ペルソナ）。切り替えると月の絞り込みは外す */
function personaFilter(c: Ctx, personas: Persona[], current: string | undefined): string {
  if (!personas.length) return '';
  const link = (handle: string | undefined, label: string, color?: string): string =>
    `<a href="${esc(articlesUrl(handle))}" class="${current === handle ? 'on' : ''}"${color ? ` style="--c:${esc(color)}"` : ''}>${esc(label)}</a>`;
  return `<nav class="personas filter" aria-label="${esc(c.t.personaFilter)}">${link(undefined, c.t.all)}${personas.map((p) => link(p.handle, p.name, p.color)).join('')}</nav>`;
}

/**
 * 記事紹介（/articles）。公開記事の一覧（もとのトップ）。
 * ?p=<handle> でペルソナ、?m=YYYY-MM で月ごとに絞る（両方も可）。知らないペルソナは、絞らずに出す
 */
export async function articlesPage(c: Ctx): Promise<string> {
  const month = selectedMonth(c);
  const personas = await c.db.personas();
  const p = personas.find((x) => x.handle === c.url.searchParams.get('p'));
  const handle = p?.handle;
  const [articles, dates, products] = await Promise.all([
    c.db.articles(handle, month ? MONTH_LIMIT : 30, month?.range), c.db.publishedDates(handle), c.db.products(),
  ]);
  const side = pickProducts(products, handle, 3).map((pr) => productCard(c, pr, 'side', handle ? { personaHandle: handle } : {}));
  return layout(c, {
    title: p ? c.t.personaHero(p.name) : c.t.articles,
    description: p ? p.description : c.t.articlesLead,
    canonical: c.url.origin + articlesUrl(handle),
    personas, section: 'articles', activeHandle: handle,
  }, `
    <section class="hero"><h1>${esc(p ? c.t.personaHero(p.name) : c.t.articles)}</h1><p>${esc(p ? p.description : c.t.articlesLead)}</p></section>
    ${personaFilter(c, personas, handle)}
    ${monthNav(c, handle, dates, month?.key)}
    <div class="layout">
      <div>${articles.map((a) => articleCard(c, a)).join('') || `<p class="empty">${esc(month ? c.t.noMonthArticles : p ? c.t.noPersonaArticles : c.t.noArticles)}</p>`}</div>
      <aside>${productBox(c, p ? c.t.personaPicks(p.name) : c.t.homePicks, side)}</aside>
    </div>`);
}

/** 記事ページの下に出す関連記事の数 */
const RELATED = 4;

export async function articlePage(c: Ctx, no: number): Promise<string | null> {
  const [personas, a, products, linked] = await Promise.all([c.db.personas(), c.db.article(no), c.db.products(), c.db.articleProductIds(no)]);
  if (!a) return null;
  const href = safeUrl(a.url);
  const handle = a.persona_handle ?? undefined;
  // 関連記事: 同じペルソナの新しい記事から。足りなければ、ほかの新しい記事で埋める
  const [samePersona, latest] = await Promise.all([handle ? c.db.articles(handle, RELATED + 1) : [], c.db.articles(undefined, RELATED * 2 + 1)]);
  const related = [...new Map([...samePersona, ...latest].filter((x) => x.no !== a.no).map((x) => [x.no, x])).values()].slice(0, RELATED);
  // 記事に紐づけた商品（このサイトで掲載中のもの）だけを出す。紐づけが無ければ商品の枠は出さない
  const chosen = linked.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p);
  const cards = chosen.map((p) => productCard(c, p, 'article', { articleNo: a.no, personaHandle: handle }));

  return layout(c, { title: a.title, description: a.editor_comment, canonical: `${c.url.origin}/a/${a.no}`, personas, activeHandle: handle, section: 'articles', ogType: 'article' }, `
    <div class="layout detail">
      <article class="full">
        <div class="meta">
          ${a.persona_name ? `<a class="persona" href="${esc(articlesUrl(a.persona_handle ?? undefined))}" style="--c:${esc(a.persona_color)}">${esc(a.persona_name)}</a>` : ''}
          <span>${esc(a.category)}</span><time datetime="${esc(a.published_at)}">${day(c, a.published_at)}</time>
        </div>
        <h1>${esc(a.title)}</h1>
        <div class="editor"><b>${esc(c.t.editorNote)}</b><p>${linkify(a.editor_comment)}</p></div>
        ${a.excerpt ? `<blockquote class="quote"${href ? ` cite="${esc(href)}"` : ''}>${esc(a.excerpt)}</blockquote>` : ''}
        <p class="src">${esc(c.t.source)}: ${href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(a.source_name)}</a>` : esc(a.source_name)}</p>
        ${href ? `<p><a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${esc(c.t.readOriginal)} ↗</a></p>` : ''}
      </article>
      ${related.length ? `<section class="related"><h2 class="cat">${esc(c.t.relatedArticles)}</h2>${related.map((x) => articleCard(c, x)).join('')}</section>` : ''}
      <aside>${productBox(c, c.t.articlePicks, cards)}</aside>
    </div>`);
}

/** 掲載中の商品の一覧。?p=<ペルソナ> でそのペルソナ向けに絞り、カテゴリごとに並べる */
export async function productsPage(c: Ctx): Promise<string> {
  const [personas, products] = await Promise.all([c.db.personas(), c.db.products()]);
  const p = personas.find((x) => x.handle === c.url.searchParams.get('p'));
  const list = pickProducts(products, p?.handle, products.length);
  const groups = new Map<string, Product[]>();
  for (const pr of list) {
    // カテゴリが複数（カンマ区切り）の商品は、それぞれのカテゴリに出す
    const cats = categoriesOf(pr.category);
    for (const cat of cats.length ? cats : [c.t.otherCategory]) groups.set(cat, [...(groups.get(cat) ?? []), pr]);
  }
  const chip = (handle: string | undefined, label: string): string =>
    `<a href="/products${handle ? '?p=' + encodeURIComponent(handle) : ''}" class="${p?.handle === handle ? 'on' : ''}">${esc(label)}</a>`;
  return layout(c, { title: c.t.products, description: c.t.productsDescription, canonical: `${c.url.origin}/products`, personas, section: 'products' }, `
    <section class="hero"><h1>${esc(c.t.products)} <small class="pr-tag">${esc(c.t.adLabel)}</small></h1>
      <p>${c.t.productsLead}</p></section>
    <nav class="personas" style="padding-top:12px">${chip(undefined, c.t.all)}${personas.map((x) => chip(x.handle, x.name)).join('')}</nav>
    ${[...groups].map(([cat, items]) => `
      <h2 class="cat">${esc(cat)}</h2>
      <div class="product-grid">${items.map((pr) => productCard(c, pr, 'list', { personaHandle: p?.handle })).join('')}</div>`).join('')
      || `<p class="empty">${esc(c.t.noProducts)}</p>`}`);
}

function prose(c: Ctx, personas: Persona[], title: string, body: string): string {
  return layout(c, { title, canonical: c.url.origin + c.url.pathname, personas }, `<div class="prose" style="max-width:760px;padding:24px 0 48px"><h1>${esc(title)}</h1>${body}</div>`);
}

export async function aboutPage(c: Ctx): Promise<string> {
  const { site, t } = c;
  const contact = safeUrl(site.contact_url) ?? (site.contact_url.startsWith('mailto:') ? site.contact_url : null);
  // Google フォームなら、そのページに埋め込む（https://docs.google.com/forms/... だけ）
  const form = contact?.startsWith('https://docs.google.com/forms/') ? new URL(contact) : null;
  form?.searchParams.set('embedded', 'true');
  const links = [
    [safeUrl(site.operator_site_url), t.operatorSite],
    [safeUrl(site.operator_x_url), t.operatorX],
  ].filter((l): l is [string, string] => !!l[0]);
  return prose(c, await c.db.personas(), t.about, `
    <h2>${esc(t.siteName)}</h2><p>${esc(site.name)}</p>
    <h2>${esc(t.operator)}</h2><p>${esc(site.operator_name || t.preparing)}</p>
    ${links.length ? `<ul>${links.map(([href, label]) => `<li><a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a></li>`).join('')}</ul>` : ''}
    <h2>${esc(t.contact)}</h2>
    ${form && contact ? `<p>${t.formLead(esc(contact))}</p>
    <iframe class="form" src="${esc(form.href)}" title="${esc(t.formTitle)}" loading="lazy">${esc(t.loading)}</iframe>`
      : `<p>${contact ? `<a href="${esc(contact)}">${esc(t.contactLink)}</a>` : esc(t.preparing)}</p>`}
    <h2>${esc(t.aboutHeading)}</h2>
    <p>${esc(t.aboutBody)}</p>`);
}

export async function privacyPage(c: Ctx): Promise<string> {
  return prose(c, await c.db.personas(), c.t.privacy, c.t.privacyBody(c.site, amazonStatement(c), !!c.ga));
}

export async function adPage(c: Ctx): Promise<string> {
  return prose(c, await c.db.personas(), c.t.ad, c.t.adBody(c.site, amazonStatement(c)));
}

export async function notFound(c: Ctx): Promise<string> {
  const personas = await c.db.personas().catch(() => []);
  return layout(c, { title: c.t.notFoundTitle, canonical: c.url.origin + c.url.pathname, personas, noindex: true },
    `<div class="prose" style="padding:32px 0 48px"><h1>${esc(c.t.notFoundTitle)}</h1><p>${esc(c.t.notFoundBody)}</p><p><a class="btn" href="/">${esc(c.t.toTop)}</a></p></div>`);
}

/*
 * 検索（/search?q=）。編集部のひとことに、キーワードのすべてを含む公開記事を出す。
 * 空白（全角も）で区切ると、すべてを含むものに絞り込む。キーワードの記録は app.ts（ロボットなどを除くため）
 */
const SEARCH_MAX = 50;

/** 入力を整えたキーワード（前後の空白を除き、空白を 1 つにまとめ、50 文字まで）。空なら '' */
export const searchKeyword = (q: string | null): string => (q ?? '').replace(/\s+/g, ' ').trim().slice(0, 50);

/** 検索に使う語（最大 5 語）。PostgREST・SQL のワイルドカードになる文字（* % _ \）は除く */
export const searchWords = (keyword: string): string[] =>
  [...new Set(keyword.split(' ').map((w) => w.replace(/[*%_\\]/g, '')).filter(Boolean))].slice(0, 5);

export async function searchPage(c: Ctx, keyword: string): Promise<{ html: string; count: number }> {
  const words = searchWords(keyword);


  const [personas, articles, products, popular] = await Promise.all([
    c.db.personas(), words.length ? c.db.searchArticles(words, SEARCH_MAX) : Promise.resolve([]), c.db.products(),
    // 集計のビューが無い（migration 前）などで読めなくても、検索結果は出す
    c.db.popularKeywords().catch((e) => { console.error('public_search_keywords', e instanceof Error ? e.message : e); return [] as string[]; }),
  ]);
  const side = pickProducts(products, undefined, 3).map((p) => productCard(c, p, 'side'));
  const title = keyword ? c.t.searchTitle(keyword) : c.t.search;
  const html = layout(c, { title, canonical: `${c.url.origin}/search`, personas, query: keyword, section: 'search', noindex: true }, `
    <section class="hero"><h1>${esc(title)}</h1><p>${esc(keyword ? c.t.searchCount(articles.length, articles.length >= SEARCH_MAX) : c.t.searchLead)}</p></section>
    <div class="layout">
      <div>${articles.map((a) => articleCard(c, a, words)).join('') || (keyword ? `<p class="empty">${esc(c.t.noSearchResults)}</p>` : '')}</div>
      <aside>${keywordBox(c, popular, keyword)}${recentBox(c)}${productBox(c, c.t.homePicks, side)}</aside>
    </div>`);
  return { html, count: words.length ? articles.length : 0 };
}

const keywordLink = (k: string, current: string): string =>
  `<a href="/search?q=${encodeURIComponent(k)}"${k === current.toLowerCase() ? ' class="on"' : ''}>${esc(k)}</a>`;

/** よく検索されている言葉（DB の集計）。無ければ枠ごと出さない */
function keywordBox(c: Ctx, keywords: string[], current: string): string {
  if (!keywords.length) return '';
  return `<section class="keywords"><h3>${esc(c.t.popularSearches)}</h3><div class="chips">${keywords.map((k) => keywordLink(k, current)).join('')}</div></section>`;
}

/**
 * この読者の最近の検索。履歴はブラウザの中（localStorage）だけにあり、CLICK_SCRIPT が中身を入れて表示する。
 * スクリプトが動かないとき・履歴が無いときは出ない（hidden のまま）
 */
function recentBox(c: Ctx): string {
  return `<section class="keywords" id="recent-searches" hidden><h3>${esc(c.t.recentSearches)}</h3><div class="chips"></div>
    <button type="button" class="clear" data-clear-searches>${esc(c.t.clearRecentSearches)}</button></section>`;
}

/** 編集部まとめ（/d/<番号>）。本文と、取り上げた記事を出す */
export async function digestPage(c: Ctx, no: number): Promise<string | null> {
  const d = await c.db.digest(no).catch(() => undefined);
  if (!d) return null;
  const [personas, nos, products] = await Promise.all([c.db.personas(), c.db.digestArticleNos(no), c.db.products()]);
  const found = await c.db.digestArticles(nos);
  const articles = nos.map((n) => found.find((a) => a.no === n)).filter((a): a is NonNullable<typeof a> => !!a);
  // 本文の中の、取り上げた記事のタイトルと同じ言葉（その記事のペルソナの色を付ける）
  const keywords = sharedKeywords(d.body, articles);
  const side = pickProducts(products, undefined, 3).map((p) => productCard(c, p, 'side'));
  return layout(c, { title: d.title, description: d.body, canonical: `${c.url.origin}/d/${d.no}`, personas, section: 'top', ogType: 'article' }, `
    <div class="layout detail">
      <article class="full">
        <div class="meta"><span class="digest-badge">${esc(c.t.digests)}</span><time datetime="${esc(d.published_at)}">${day(c, d.published_at)}</time>${bookmarkButton(c, d)}</div>
        <h1>${esc(d.title)}</h1>
        ${safeUrl(d.image_url) ? `<img class="digest-cover" src="${esc(safeUrl(d.image_url))}" alt="" referrerpolicy="no-referrer">` : ''}
        <div class="editor"><b>${esc(c.t.digests)}</b><p>${linkify(d.body, (s) => markKeywords(s, keywords))}</p></div>
      </article>
      ${articles.length ? `<section class="related"><h2 class="cat">${esc(c.t.digestArticles)}</h2>${articles.map((a) => linkCard(c, a)).join('')}</section>` : ''}
      <aside>${productBox(c, c.t.homePicks, side)}</aside>
    </div>`);
}
