/* Supabase の公開用ビュー（public_*）を読む。鍵は公開用（Publishable key）だけを使う。
 * どのビューも、このサイトのコード（SITE_CODE）で絞り込む */
import type { Text } from './text';

export interface Env {
  ASSETS: Fetcher;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  /** sites.code。サイトの名前・言語・運営者情報は、DB の sites から読む */
  SITE_CODE: string;
  /** クリックを数えるための合言葉（Secret。DB の app_secrets の click_token と同じ値）。無いとクリックは数えない */
  CLICK_TOKEN?: string;
  /** Google アナリティクス 4 の測定 ID（G-XXXXXXX）。空ならタグを出さない */
  GA_MEASUREMENT_ID?: string;
}

/** サイトの設定（public_sites） */
export interface Site {
  code: string;
  name: string;
  tagline: string;
  locale: string;
  url: string;
  operator_name: string;
  operator_site_url: string;
  operator_x_url: string;
  contact_url: string;
}

export interface Persona {
  code: string;
  name: string;
  handle: string;
  color: string;
  description: string;
}

export interface Article {
  no: number;
  kind: string;
  source_name: string;
  category: string;
  title: string;
  excerpt: string;
  url: string;
  editor_comment: string;
  collected_at: string;
  published_at: string;
  persona_handle: string | null;
  persona_code: string | null;
  persona_name: string | null;
  persona_color: string | null;
  /** 元記事の画像（https）。編集部まとめのページでだけ読む（digestArticles） */
  image_url?: string | null;
}

/** 公開中の編集部まとめ（public_digests） */
export interface Digest {
  no: number;
  title: string;
  body: string;
  published_at: string;
  /** 取り上げた記事のうち、公開中のものの数 */
  article_count: number;
  /** まとめの画像（手で入れたもの。無ければ、取り上げた記事の画像）。無ければ null */
  image_url?: string | null;
  /** ブックマークされた数（20261227030000_digest_bookmarks.sql の前は無い） */
  bookmark_count?: number;
}

export type Asp = 'amazon' | 'rakuten' | 'a8' | 'moshimo' | 'other';

export interface Product {
  id: string;
  name: string;
  category: string;
  asp: Asp;
  /** このサイト用のアフィリエイトリンク */
  url: string;
  image_url: string | null;
  price: number;
  persona_handles: string[];
}

/** 1 回のリクエストで使うもの。各ページに渡す */
export interface Ctx {
  env: Env;
  db: Api;
  url: URL;
  site: Site;
  t: Text;
  /** サイトごとの見た目（CSS の上書き） */
  theme: string;
  /** GA4 の測定 ID（正しい形のときだけ。無ければ GA4 は使わない） */
  ga: string | null;
  /** GA4 を、訪問者の同意を得てから読み込むか（EU からの訪問者がいるサイト） */
  consent: boolean;
}

const DIGEST_COLS = 'no,title,body,published_at,article_count';
const ARTICLE_COLS = 'no,kind,source_name,category,title,excerpt,url,editor_comment,collected_at,published_at,persona_handle,persona_code,persona_name,persona_color';

export function api(env: Env) {
  const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY };
  const site = `site_code=eq.${encodeURIComponent(env.SITE_CODE)}`;

  async function get<T>(path: string): Promise<T[]> {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers });
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    return (await res.json()) as T[];
  }

  return {
    /** このサイトの設定。無効か、無いときは undefined */
    site: async () => (await get<Site>(`public_sites?select=*&code=eq.${encodeURIComponent(env.SITE_CODE)}`))[0],
    personas: () => get<Persona>(`public_personas?select=code,name,handle,color,description&${site}&order=code`),
    /** 公開記事を新しい順に。range を渡すと、その期間（from 以上 to 未満）に公開したものだけ */
    articles: (personaHandle?: string, limit = 30, range?: { from: string; to: string }) =>
      get<Article>(`public_articles?select=${ARTICLE_COLS}&${site}${personaHandle ? `&persona_handle=eq.${encodeURIComponent(personaHandle)}` : ''}${range ? `&published_at=gte.${encodeURIComponent(range.from)}&published_at=lt.${encodeURIComponent(range.to)}` : ''}&order=published_at.desc&limit=${limit}`),
    /** 公開日時だけ（月ごとの一覧を作るため） */
    publishedDates: async (personaHandle?: string) =>
      (await get<{ published_at: string }>(`public_articles?select=published_at&${site}${personaHandle ? `&persona_handle=eq.${encodeURIComponent(personaHandle)}` : ''}&order=published_at.desc&limit=5000`)).map((r) => r.published_at),
    article: async (no: number) => (await get<Article>(`public_articles?select=${ARTICLE_COLS}&${site}&no=eq.${no}`))[0],
    products: () => get<Product>(`public_products?select=id,name,category,asp,url,image_url,price,persona_handles&${site}&order=name`),
    /**
     * 編集部まとめで取り上げた記事を、画像つきで読む（順番は決めない）。
     * 画像の列が無い（20261227000000_article_images.sql の前）ときは、画像なしで読み直す
     */
    digestArticles: async (nos: number[]): Promise<Article[]> => {
      const list = nos.filter((n) => Number.isInteger(n));
      if (!list.length) return [];
      const q = (cols: string) => get<Article>(`public_articles?select=${cols}&${site}&no=in.(${list.join(',')})`);
      return q(`${ARTICLE_COLS},image_url`).catch(() => q(ARTICLE_COLS));
    },
    /** 公開中の編集部まとめを、ブックマークの多い順に（同じ数なら、更新の新しい順） */
    // ブックマークの列（20261227030000_digest_bookmarks.sql で足す）が無いときは公開の新しい順、画像の列も無いときは画像なしで読み直す
    digests: (limit = 5) => {
      const q = (cols: string, order: string) => get<Digest>(`public_digests?select=${cols}&${site}&order=${order}&limit=${limit}`);
      return q(`${DIGEST_COLS},image_url,bookmark_count`, 'bookmark_count.desc,updated_at.desc,no.desc')
        .catch(() => q(`${DIGEST_COLS},image_url`, 'published_at.desc'))
        .catch(() => q(DIGEST_COLS, 'published_at.desc'));
    },
    digest: async (no: number) => {
      const q = (cols: string) => get<Digest>(`public_digests?select=${cols}&${site}&no=eq.${no}`);
      return (await q(`${DIGEST_COLS},image_url,bookmark_count`).catch(() => q(`${DIGEST_COLS},image_url`)).catch(() => q(DIGEST_COLS)))[0];
    },
    /** まとめで取り上げた公開記事の番号（並べる順） */
    digestArticleNos: async (no: number) =>
      (await get<{ article_no: number }>(`public_digest_articles?select=article_no&${site}&digest_no=eq.${no}&order=position,article_no`)).map((r) => r.article_no),

    /** 記事に手で紐づけた商品の ID */
    articleProductIds: async (no: number) =>
      (await get<{ product_id: string }>(`public_article_products?select=product_id&${site}&article_no=eq.${no}`)).map((r) => r.product_id),

    /**
     * 編集部のひとことに、words のすべてを含む公開記事を新しい順に（大文字・小文字は区別しない）。
     * words は searchWords() で整えたもの（ワイルドカードの文字は除いてある）
     */
    searchArticles: (words: string[], limit = 50) =>
      get<Article>(`public_articles?select=${ARTICLE_COLS}&${site}${words.map((w) => `&editor_comment=ilike.${encodeURIComponent(`*${w}*`)}`).join('')}&order=published_at.desc&limit=${limit}`),

    /** よく検索されている言葉（直近 30 日。記事が見つかり、2 人以上が検索したものだけ）。検索された回数の多い順 */
    popularKeywords: async (limit = 10) =>
      (await get<{ keyword: string }>(`public_search_keywords?select=keyword&${site}&order=searches.desc,keyword&limit=${limit}`)).map((r) => r.keyword),

    /** 検索したキーワードを記録する（同じ人・同じキーワードは 1 日 1 回。合言葉が合うときだけ DB が記録する） */
    async recordSearch(keyword: string, resultCount: number, visitor: string): Promise<void> {
      if (!env.CLICK_TOKEN) return;
      const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/record_search`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ site: env.SITE_CODE, keyword, visitor, token: env.CLICK_TOKEN, result_count: resultCount }),
      });
      if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    },

    /** ページの表示を記録する（同じ人・同じページは 1 日 1 回。合言葉が合うときだけ DB が記録する） */
    async recordPageView(page: string, articleNo: number | null, personaHandle: string | null, visitor: string, digestNo: number | null = null): Promise<void> {
      if (!env.CLICK_TOKEN) return;
      const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/record_page_view`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        // digest_no は、まとめのページのときだけ送る（20261226000000_digests.sql の前の record_page_view にも、そのまま送れるように）
        body: JSON.stringify({ page, site: env.SITE_CODE, visitor, token: env.CLICK_TOKEN, article_no: articleNo, persona_handle: personaHandle, ...(digestNo ? { digest_no: digestNo } : {}) }),
      });
      if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    },

    /**
     * クリックを記録し、このサイト用の転送先を返す（このサイトで掲載中でない商品なら null）。
     * visitor が null（数えないクリック）なら、記録せずに転送先だけを返す
     */
    async recordClick(product: string, placement: string, articleNo: number | null, personaHandle: string | null, visitor: string | null): Promise<string | null> {
      const counted = visitor && env.CLICK_TOKEN ? { visitor, token: env.CLICK_TOKEN } : {};
      const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/record_click`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ product, placement, article_no: articleNo, persona_handle: personaHandle, site: env.SITE_CODE, ...counted }),
      });
      if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
      return (await res.json()) as string | null;
    },
  };
}

export type Api = ReturnType<typeof api>;
