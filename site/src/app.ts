/* 公開サイトの共通の Worker（Cloudflare Workers）。各サイトは createSite() に言語の文言と見た目を渡して使う
 *   Persona Wire（日本語）: site/src/index.ts、海外の旅行者向け（英語）: site_adoutor/src/index.ts
 *
 *   /               TOP（編集部まとめと、新着の記事を少し）
 *   /articles       記事紹介（公開記事の一覧。?p=<handle> でペルソナ、?m=YYYY-MM で月ごとに絞る）
 *   /d/<番号>       編集部まとめ（本文と、取り上げた記事）
 *   /p/<handle>     もとのペルソナ別のページ。/articles?p=<handle> へ転送する（301）
 *   /a/<番号>       記事ページ（編集部のひとこと・要約の引用・出典・関連商品）
 *   /products       おすすめ商品の一覧
 *   /search?q=      検索（編集部のひとことを探す）。キーワードを DB に記録する（同じ人・同じキーワードは 1 日 1 回。ロボットなどは記録しない）
 *   /about /privacy /ad   運営者情報・プライバシーポリシー・広告について
 *   POST /c         商品リンクのクリックを数える（ページの中のスクリプトから）
 *   POST /v         ページの表示（PV）を数える（ページの中のスクリプトから。同じ人・同じページは 1 日 1 回）
 *   /go/<商品ID>    クリックを数えてからアフィリエイトリンクへ転送する。メールなどスクリプトが動かない場所用。
 *                   Amazon は規約上、転送やメールでの利用ができないので受け付けない
 *   /no-count       このブラウザのクリックを数えない（運営者の確認用。?off で元に戻す）
 *   /robots.txt /sitemap.xml
 * クリックは、同じ人・同じ商品なら 1 日 1 回だけ数える。ロボットと /no-count を開いたブラウザは数えない（visitorOf()）
 * GA4 は、Worker の変数 GA_MEASUREMENT_ID があるときだけタグを出す。consent のサイトは、訪問者が同意してから読み込む
 * ロゴなどの画像は、各サイトの public/ から配信される（Worker より先に返る）
 * サイトの名前・言語・運営者情報は DB の sites（SITE_CODE の行）から読み、記事・商品もそのサイトの分だけを出す
 */
import { api, type Api, type Ctx, type Env } from './data';
import { CLICK_SCRIPT, GA_SCRIPT, gaId } from './html';
import { aboutPage, adPage, articlePage, articlesPage, articlesUrl, digestPage, notFound, privacyPage, productsPage, searchKeyword, searchPage, top } from './pages';
import type { Text } from './text';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HANDLE = /^[A-Za-z0-9_-]{1,64}$/;

const html = (body: string, status = 200, cache = status === 200 ? 'public, max-age=300' : 'no-store'): Response =>
  new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache } });

// ロボット（検索エンジン、リンクの下見、メールの安全確認、スクリプト）。押したのが人ではないので数えない
const BOT_UA = /bot|crawl|spider|slurp|preview|scan|monitor|headless|lighthouse|facebookexternalhit|python|curl|wget|java\/|go-http|axios|node-fetch|okhttp|httpclient/i;

/** 自分たちのクリックを数えない印（/no-count で付ける）。このサイトだけの Cookie */
const NO_COUNT_COOKIE = 'pw_nocount';

/**
 * クリックした人を見分ける値。IP アドレス・ブラウザの種類・日付（日本時間）・合言葉のハッシュ。
 * 元の IP アドレスには戻せず、日が変わると別の値になる。数えないクリック（ロボット・自分たち・合言葉が無い）は null
 */
async function visitorOf(request: Request, env: Env): Promise<string | null> {
  const ua = request.headers.get('User-Agent') ?? '';
  if (!env.CLICK_TOKEN || !ua || BOT_UA.test(ua)) return null;
  if ((request.headers.get('Cookie') ?? '').split(/;\s*/).includes(`${NO_COUNT_COOKIE}=1`)) return null;
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${day}|${ip}|${ua}|${env.CLICK_TOKEN}`));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** /no-count: このブラウザの PV とクリックを数えない（?off で元に戻す）。運営者が確認用に使う */
function noCount(url: URL): Response {
  const off = url.searchParams.has('off');
  const cookie = off ? `${NO_COUNT_COOKIE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax` : `${NO_COUNT_COOKIE}=1; Max-Age=31536000; Path=/; Secure; HttpOnly; SameSite=Lax`;
  const body = off
    ? '<p>このブラウザのページの表示とクリックを、また数えるようにしました。</p><p><a href="/no-count">数えないようにする</a></p>'
    : '<p>このブラウザで、このサイトのページを開いたり商品リンクを押したりしても、PV とクリック数に入れないようにしました（1 年間）。GA4 には別に数えられます。</p><p><a href="/no-count?off">元に戻す</a> · <a href="/">トップへ</a></p>';
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>PV・クリックの計測</title>${body}`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': cookie },
  });
}

async function clickBeacon(request: Request, env: Env, db: Api, url: URL): Promise<Response> {
  // 他のサイトから数を水増しされないよう、このサイトのページからの送信だけ受け付ける
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return new Response(null, { status: 403 });
  const b = (await request.json().catch(() => null)) as { p?: unknown; s?: unknown; a?: unknown; h?: unknown } | null;
  if (!b || typeof b.p !== 'string' || !UUID.test(b.p)) return new Response(null, { status: 400 });
  const placement = b.s === 'side' || b.s === 'article' ? b.s : 'other';
  const articleNo = typeof b.a === 'number' && Number.isInteger(b.a) && b.a > 0 ? b.a : null;
  const handle = typeof b.h === 'string' && HANDLE.test(b.h) ? b.h : null;
  await db.recordClick(b.p, placement, articleNo, handle, await visitorOf(request, env));
  return new Response(null, { status: 204 });
}

const PAGES = new Set(['home', 'articles', 'persona', 'article', 'digest', 'products', 'about', 'privacy', 'ad']);

/** POST /v: ページの表示を数える。数えない表示（ロボット・自分たち・合言葉が無い）は、何もせずに 204 を返す */
async function viewBeacon(request: Request, env: Env, db: Api, url: URL): Promise<Response> {
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return new Response(null, { status: 403 });
  const b = (await request.json().catch(() => null)) as { t?: unknown; a?: unknown; h?: unknown; d?: unknown } | null;
  if (!b || typeof b.t !== 'string' || !PAGES.has(b.t)) return new Response(null, { status: 400 });
  const digestNo = typeof b.d === 'number' && Number.isInteger(b.d) && b.d > 0 ? b.d : null;
  if (b.t === 'digest' && !digestNo) return new Response(null, { status: 400 });
  const articleNo = typeof b.a === 'number' && Number.isInteger(b.a) && b.a > 0 ? b.a : null;
  const handle = typeof b.h === 'string' && HANDLE.test(b.h) ? b.h : null;
  if ((b.t === 'article' && !articleNo) || (b.t === 'persona' && !handle)) return new Response(null, { status: 400 });
  const visitor = await visitorOf(request, env);
  if (visitor) await db.recordPageView(b.t, articleNo, handle, visitor, b.t === 'digest' ? digestNo : null);
  return new Response(null, { status: 204 });
}

async function go(request: Request, env: Env, db: Api, url: URL, id: string): Promise<Response | null> {
  if (!UUID.test(id)) return null;
  const product = (await db.products()).find((p) => p.id === id);
  if (!product || product.asp === 'amazon') return null;
  const placement = url.searchParams.get('s') === 'email' ? 'email' : 'other';
  // HEAD はリンクの下見（メールの安全確認など）なので数えない
  const visitor = request.method === 'GET' ? await visitorOf(request, env) : null;
  const dest = await db.recordClick(id, placement, null, null, visitor);
  if (!dest) return null;
  return new Response(null, { status: 302, headers: { Location: dest, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

/** /search: 検索結果を返し、キーワードを記録する。記録に失敗しても検索結果は出す */
async function search(c: Ctx, request: Request): Promise<Response> {
  const keyword = searchKeyword(c.url.searchParams.get('q'));
  const page = await searchPage(c, keyword);
  if (keyword && request.method === 'GET') {
    const visitor = await visitorOf(request, c.env);
    if (visitor) await c.db.recordSearch(keyword, page.count, visitor).catch((e) => console.error('record_search', e instanceof Error ? e.message : e));
  }
  // 人ごとに記録したいので、ブラウザや途中のキャッシュには残さない
  return html(page.html, 200, 'no-store');
}

async function sitemap(db: Api, url: URL): Promise<Response> {
  const [personas, articles, digests] = await Promise.all([db.personas(), db.articles(undefined, 1000), db.digests(1000).catch(() => [])]);
  const urls = [
    `${url.origin}/`,
    `${url.origin}/articles`,
    ...digests.map((d) => `${url.origin}/d/${d.no}`),
    `${url.origin}/products`,
    ...personas.map((p) => `${url.origin}${articlesUrl(p.handle)}`),
    ...articles.map((a) => `${url.origin}/a/${a.no}`),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

/**
 * すべての応答に付けるセキュリティヘッダー。
 * スクリプトは CLICK_SCRIPT（と、GA4 を使うときは GA_SCRIPT）だけを、そのハッシュで許す（記事や商品の文字にスクリプトが紛れ込んでも動かない）。
 * GA4 を使うときは、Google のタグの読み込みと、計測の送り先も許す。
 * 画像は商品画像が ASP のサーバーにあるので https なら許す。埋め込みは問い合わせの Google フォームだけ。
 * ほかのサイトにこのサイトを枠（iframe）で埋め込ませない
 */
const sha256 = async (text: string): Promise<string> =>
  btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))));

const headers = new Map<boolean, Promise<Record<string, string>>>();
function securityHeaders(ga: boolean): Promise<Record<string, string>> {
  let h = headers.get(ga);
  if (!h) {
    h = Promise.all([sha256(CLICK_SCRIPT), sha256(GA_SCRIPT)]).then(([click, tag]) => {
      const csp = [
        "default-src 'self'",
        ga ? `script-src 'sha256-${click}' 'sha256-${tag}' https://*.googletagmanager.com` : `script-src 'sha256-${click}'`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' https: data:",
        'frame-src https://docs.google.com',
        ga ? "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com" : "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join('; ');
      return {
        'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Strict-Transport-Security': 'max-age=31536000',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      };
    });
    headers.set(ga, h);
  }
  return h;
}

async function withSecurityHeaders(res: Response, ga: boolean): Promise<Response> {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(await securityHeaders(ga))) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

export interface SiteOptions {
  /** 画面の文言（サイトの言語） */
  text: Text;
  /** 見た目の上書き（:root の色など）。共通の CSS のあとに入る */
  theme?: string;
  /** GA4 を、訪問者が同意してから読み込む（EU からの訪問者がいるサイト）。既定は同意なしで読み込む */
  consent?: boolean;
}

export function createSite(opts: SiteOptions): ExportedHandler<Env> {
  return {
    async fetch(request, env) {
      return withSecurityHeaders(await handle(opts, request, env), !!gaId(env.GA_MEASUREMENT_ID));
    },
  };
}

async function handle(opts: SiteOptions, request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const db = api(env);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const t = opts.text;
  try {
    if (path === '/c') return request.method === 'POST' ? await clickBeacon(request, env, db, url) : new Response(null, { status: 405 });
    if (path === '/v') return request.method === 'POST' ? await viewBeacon(request, env, db, url) : new Response(null, { status: 405 });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });
    if (path === '/robots.txt') return new Response(`User-agent: *\nDisallow: /go/\nDisallow: /no-count\nDisallow: /search\nSitemap: ${url.origin}/sitemap.xml\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (path === '/sitemap.xml') return await sitemap(db, url);
    if (path === '/no-count') return noCount(url);
    let m = /^\/go\/([^/]+)$/.exec(path);
    if (m) {
      const res = await go(request, env, db, url, m[1]);
      if (res) return res;
    }

    const site = await db.site();
    if (!site) throw new Error(`サイト ${env.SITE_CODE} が DB（sites）に無いか、無効です`);
    const c: Ctx = { env, db, url, site, t, theme: opts.theme ?? '', ga: gaId(env.GA_MEASUREMENT_ID), consent: !!opts.consent };

    if (path === '/') return html(await top(c));
    if (path === '/articles') return html(await articlesPage(c));
    if (path === '/products') return html(await productsPage(c));
    if (path === '/search') return await search(c, request);
    if (path === '/about') return html(await aboutPage(c));
    if (path === '/privacy') return html(await privacyPage(c));
    if (path === '/ad') return html(await adPage(c));
    // もとのペルソナ別のページは、記事紹介をそのペルソナで絞ったページへ（月の絞り込みも引き継ぐ）
    m = /^\/p\/([^/]+)$/.exec(path);
    if (m && HANDLE.test(decodeURIComponent(m[1]))) {
      const month = url.searchParams.get('m') ?? undefined;
      return new Response(null, { status: 301, headers: { Location: articlesUrl(decodeURIComponent(m[1]), month && /^\d{4}-\d{2}$/.test(month) ? month : undefined), 'Cache-Control': 'public, max-age=86400' } });
    }
    m = /^\/d\/(\d{1,12})$/.exec(path);
    if (m) {
      const page = await digestPage(c, Number(m[1]));
      if (page) return html(page);
    }
    m = /^\/a\/(\d{1,12})$/.exec(path);
    if (m) {
      const page = await articlePage(c, Number(m[1]));
      if (page) return html(page);
    }
    return html(await notFound(c), 404);
  } catch (e) {
    console.error('site error', e instanceof Error ? e.message : e);
    return new Response(t.error, { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
}
