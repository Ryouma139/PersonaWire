/* Persona Wire — Supabase の表との読み書き（ペルソナ・記事・スコア・商品・操作ログ） */
import { supabase } from './auth';
import type { Activity, Asp, ClickDay, Digest, DigestCandidate, DigestStatus, SiteRef, ClickStats, CollectRun, Revenue, RevenueSource, Item, ItemStatus, NotionDbName, Persona, PersonaId, Product, SourceKind, Verdict } from './types';

interface PersonaRow {
  id: string;
  code: string;
  name: string;
  handle: string;
  color: string;
  description: string;
  keywords: string[];
  ng_words: string[];
  tone: string;
  threshold: number;
  active: boolean;
}

interface ArticleRow {
  id: string;
  no: number;
  source_id: string | null;
  created_at: string;
  updated_at: string;
  type: 'news' | 'sns';
  kind: SourceKind;
  source_name: string;
  category: string;
  title: string;
  excerpt: string;
  url: string;
  collected_at: string;
  status: ItemStatus;
  primary_persona_id: string | null;
  verdict: Verdict | null;
  editor_comment: string;
  notion_db: NotionDbName;
  article_persona_scores: Array<{ persona_id: string; relevance_score: number; reasons: string[] }>;
  article_products: Array<{ product_id: string }>;
}

interface ProductRow {
  id: string;
  name: string;
  category: string;
  asp: Asp;
  url: string;
  image_url: string | null;
  price: number;
  note: string;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  conversions: number;
  revenue: number;
  product_personas: Array<{ persona_id: string }>;
}

interface ClickRow {
  product_id: string;
  clicks_30d: number;
  clicks_total: number;
}

interface RevenueRow {
  month: string;
  source: RevenueSource;
  amount: number;
}

interface ArticleClickRow {
  article_id: string;
  clicks_30d: number;
  clicks_total: number;
}

interface PersonaClickRow {
  persona_id: string | null;
  clicks_30d: number;
  clicks_total: number;
}

/** 画面から追加・編集できる商品の項目 */
export type ProductFields = Omit<Product, 'id' | 'clicks30' | 'clicksTotal'>;

const toProduct = (r: ProductRow, clicks: ClickRow | undefined): Product => ({
  id: r.id, name: r.name, category: r.category, asp: r.asp, url: r.url, imageUrl: r.image_url, price: r.price, note: r.note,
  personaIds: r.product_personas.map((x) => x.persona_id), active: r.active, startsAt: r.starts_at, endsAt: r.ends_at,
  conversions: r.conversions, revenue: r.revenue, clicks30: clicks?.clicks_30d ?? 0, clicksTotal: clicks?.clicks_total ?? 0,
});

const fromProduct = (p: Partial<ProductFields>): Partial<Omit<ProductRow, 'id' | 'product_personas'>> => {
  const row: Partial<Omit<ProductRow, 'id' | 'product_personas'>> = {};
  if (p.name !== undefined) row.name = p.name;
  if (p.category !== undefined) row.category = p.category;
  if (p.asp !== undefined) row.asp = p.asp;
  if (p.url !== undefined) row.url = p.url;
  if (p.imageUrl !== undefined) row.image_url = p.imageUrl;
  if (p.price !== undefined) row.price = p.price;
  if (p.note !== undefined) row.note = p.note;
  if (p.active !== undefined) row.active = p.active;
  if (p.startsAt !== undefined) row.starts_at = p.startsAt;
  if (p.endsAt !== undefined) row.ends_at = p.endsAt;
  if (p.conversions !== undefined) row.conversions = p.conversions;
  if (p.revenue !== undefined) row.revenue = p.revenue;
  return row;
};

interface RunRow {
  started_at: string;
  finished_at: string | null;
  trigger: 'cron' | 'manual';
  ok: boolean | null;
  inserted: number;
  skipped: number;
  purged: number;
  message: string;
}

const toRun = (r: RunRow): CollectRun => ({
  startedAt: r.started_at, finishedAt: r.finished_at, trigger: r.trigger, ok: r.ok, inserted: r.inserted, skipped: r.skipped, purged: r.purged, message: r.message,
});

interface LogRow {
  created_at: string;
  action: string;
  detail: { text?: string };
  actor: 'user' | 'system';
  users: { name: string } | null;
}

/** 画面から追加・編集できる記事の項目 */
export type ArticleFields = Pick<Item, 'kind' | 'source' | 'category' | 'title' | 'excerpt' | 'url'>;

const NOTION_DB: Record<SourceKind, NotionDbName> = { NEWS: 'articles', YOUTUBE: 'sns_posts', NOTE: 'sns_posts', X: 'sns_posts', THREADS: 'sns_posts', MEDIUM: 'sns_posts' };

function fromFields(a: Partial<ArticleFields>): Partial<ArticleRow> {
  const row: Partial<ArticleRow> = {};
  if (a.kind !== undefined) { row.kind = a.kind; row.type = a.kind === 'NEWS' ? 'news' : 'sns'; }
  if (a.source !== undefined) row.source_name = a.source;
  if (a.category !== undefined) row.category = a.category;
  if (a.title !== undefined) row.title = a.title;
  if (a.excerpt !== undefined) row.excerpt = a.excerpt;
  if (a.url !== undefined) row.url = a.url;
  return row;
}

const toPersona = (r: PersonaRow): Persona => ({
  id: r.id, code: r.code, name: r.name, handle: r.handle, color: r.color, description: r.description,
  keywords: r.keywords, ngWords: r.ng_words, tone: r.tone, threshold: r.threshold, active: r.active,
});

const fromPersona = (p: Omit<Persona, 'id'>): Omit<PersonaRow, 'id'> => ({
  code: p.code, name: p.name, handle: p.handle, color: p.color, description: p.description,
  keywords: p.keywords, ng_words: p.ngWords, tone: p.tone, threshold: p.threshold, active: p.active,
});

function toItem(r: ArticleRow): Item {
  const scores: Record<PersonaId, number> = {};
  const reasons: Record<PersonaId, string[]> = {};
  for (const s of r.article_persona_scores) {
    scores[s.persona_id] = s.relevance_score;
    if (s.reasons.length) reasons[s.persona_id] = s.reasons;
  }
  return {
    id: r.id, no: r.no, type: r.type, kind: r.kind, source: r.source_name, category: r.category, title: r.title,
    excerpt: r.excerpt, url: r.url, comment: r.editor_comment, notionDb: r.notion_db, status: r.status,
    collectedAt: r.collected_at, fetchedAt: r.created_at, updatedAt: r.updated_at, sourceId: r.source_id, verdict: r.verdict, persona: r.primary_persona_id, scores, reasons,
    productIds: r.article_products.map((x) => x.product_id),
  };
}

const toActivity = (r: LogRow): Activity => ({
  at: r.created_at,
  text: r.detail.text ?? r.action,
  who: r.actor === 'system' ? 'システム' : r.users?.name ?? '',
});

/** 権限ルールで拒否された更新は、エラーではなく「0 行」で返ってくるので、ここでエラーにする */
function changed<T>(data: T[] | null): T[] {
  if (!data || !data.length) throw new Error('権限がないか、対象が見つかりません');
  return data;
}

/** Supabase のエラーを、画面に出す日本語にする */
export function dbMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e);
  if (/row-level security/i.test(raw)) return '権限がありません';
  if (/duplicate key.*url/i.test(raw)) return 'その URL の記事はすでにあります';
  if (/articles_url_check/i.test(raw)) return 'URL は http:// か https:// で始めてください';
  if (/duplicate key.*code/i.test(raw)) return 'そのコードは使われています';
  if (/duplicate key.*handle/i.test(raw)) return 'そのスラッグは使われています';
  if (/personas_color_check/i.test(raw)) return 'カラーの形式が正しくありません';
  if (/products_url_check/i.test(raw)) return 'リンクは https:// で始まる URL にしてください';
  if (/products_image_url_check/i.test(raw)) return '画像の URL は https:// で始めてください';
  return raw;
}

/** 記事を一度に読む最大数（Supabase が 1 回に返す行数の上限と同じ） */
export const ARTICLE_LIMIT = 1000;

/** 記事を読む期間（収集日時、日本時間の 'YYYY-MM-DD'）。空なら端を決めない */
export interface FetchRange {
  from: string;
  to: string;
}

/** 'YYYY-MM-DD' のその日（ブラウザの時刻）の 0 時を ISO にする。add 日だけずらす */
const dayStart = (day: string, add = 0): string => {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() + add);
  return d.toISOString();
};

/** まとめの画像ファイルの最大の大きさ（Storage のバケット digest-images と同じ） */
export const DIGEST_IMAGE_MAX = 3 * 1024 * 1024;

export const db = {
  /** range を渡すと、その期間に収集した記事だけを、新しい順に最大 ARTICLE_LIMIT 件読む。capped は上限に達したか */
  async loadAll(range: FetchRange = { from: '', to: '' }): Promise<{ personas: Persona[]; items: Item[]; capped: boolean; products: Product[]; clicks: ClickStats; revenues: Revenue[]; activity: Activity[]; runs: CollectRun[] }> {
    let articles = supabase.from('articles').select('*, article_persona_scores(persona_id, relevance_score, reasons), article_products(product_id)');
    if (range.from) articles = articles.gte('collected_at', dayStart(range.from));
    if (range.to) articles = articles.lt('collected_at', dayStart(range.to, 1));
    const [p, a, pr, c, ac, pc, dc, rv, l, r] = await Promise.all([
      supabase.from('personas').select('*').order('code'),
      articles.order('collected_at', { ascending: false }).limit(ARTICLE_LIMIT),
      supabase.from('products').select('*, product_personas(persona_id)').order('created_at', { ascending: false }),
      supabase.from('product_click_counts').select('*'),
      supabase.from('article_click_counts').select('*'),
      supabase.from('persona_click_counts').select('*'),
      supabase.from('daily_click_counts').select('day, clicks').order('day'),
      supabase.from('revenues').select('month, source, amount').order('month', { ascending: false }),
      supabase.from('activity_logs').select('created_at, action, detail, actor, users(name)').order('created_at', { ascending: false }).limit(30),
      supabase.from('collect_runs').select('started_at, finished_at, trigger, ok, inserted, skipped, purged, message').order('started_at', { ascending: false }).limit(10),
    ]);
    for (const res of [p, a, pr, c, ac, pc, dc, rv, l, r]) if (res.error) throw res.error;
    const clicks = new Map((c.data as ClickRow[]).map((x) => [x.product_id, x]));
    return {
      personas: (p.data as PersonaRow[]).map(toPersona),
      items: (a.data as unknown as ArticleRow[]).map(toItem),
      capped: (a.data?.length ?? 0) >= ARTICLE_LIMIT,
      products: (pr.data as ProductRow[]).map((x) => toProduct(x, clicks.get(x.id))),
      clicks: {
        articles: (ac.data as ArticleClickRow[]).map((x) => ({ articleId: x.article_id, clicks30: x.clicks_30d, clicksTotal: x.clicks_total })),
        personas: (pc.data as PersonaClickRow[]).map((x) => ({ personaId: x.persona_id, clicks30: x.clicks_30d, clicksTotal: x.clicks_total })),
        daily: dc.data as Array<{ day: string; clicks: number }>,
      },
      revenues: (rv.data as RevenueRow[]).map((x) => ({ month: x.month.slice(0, 7), source: x.source, amount: x.amount })),
      activity: (l.data as unknown as LogRow[]).map(toActivity),
      runs: (r.data as RunRow[]).map(toRun),
    };
  },

  /** ある月（'YYYY-MM'）の、日ごと × 商品・記事・ペルソナごとのクリック数。1000 行ずつ、すべて読む */
  async loadMonthClicks(ym: string): Promise<ClickDay[]> {
    const [y, m] = ym.split('-').map(Number);
    const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const out: ClickDay[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('click_day_counts').select('day, product_id, article_id, persona_id, clicks')
        .gte('day', `${ym}-01`).lt('day', next)
        .order('day').order('product_id').order('article_id').order('persona_id')
        .range(from, from + 999);
      if (error) throw error;
      const rows = data as Array<{ day: string; product_id: string; article_id: string | null; persona_id: string | null; clicks: number }>;
      out.push(...rows.map((r) => ({ day: r.day, productId: r.product_id, articleId: r.article_id, personaId: r.persona_id, clicks: r.clicks })));
      if (rows.length < 1000) return out;
    }
  },

  /** ある月の売上を、種類ごとにまとめて保存する（あれば上書き） */
  async saveRevenues(month: string, amounts: Partial<Record<RevenueSource, number>>): Promise<void> {
    const rows = Object.entries(amounts).map(([source, amount]) => ({ month: `${month}-01`, source, amount }));
    const { data, error } = await supabase.from('revenues').upsert(rows, { onConflict: 'month,source' }).select('month');
    if (error) throw error;
    changed(data);
  },

  /** ある月の売上をすべて消す */
  async deleteRevenues(month: string): Promise<void> {
    const { data, error } = await supabase.from('revenues').delete().eq('month', `${month}-01`).select('month');
    if (error) throw error;
    changed(data);
  },

  /** 編集部まとめと、書き先のサイト。まとめは新しく更新した順 */
  async loadDigests(): Promise<{ sites: SiteRef[]; digests: Digest[]; candidates: DigestCandidate[] }> {
    // 画像の列は 20261227000000_article_images.sql・20261227010000_digest_image.sql で足す。無いときは画像なしで読み直す
    const digestCols = 'id, no, site_id, title, body, status, published_at, updated_at, digest_articles(article_id, position)';
    const loadD = async () => {
      const r = await supabase.from('digests').select(`${digestCols}, image_url`).order('updated_at', { ascending: false });
      return r.error ? supabase.from('digests').select(digestCols).order('updated_at', { ascending: false }) : r;
    };
    // 取り上げる記事の候補: 公開中の記事を、公開の新しい順に（サイドバーの「取得範囲」に関係なく）
    const loadA = async () => {
      const q = (cols: string) => supabase.from('articles').select(cols).eq('status', 'published').order('published_at', { ascending: false }).limit(1000);
      const r = await q('id, no, title, published_at, image_url');
      return r.error ? q('id, no, title, published_at') : r;
    };
    const [s, d, a] = await Promise.all([
      supabase.from('sites').select('id, code, name').eq('active', true).order('code'),
      loadD(),
      loadA(),
    ]);
    if (s.error) throw s.error;
    if (d.error) throw d.error;
    if (a.error) throw a.error;
    type Row = { id: string; no: number; site_id: string; title: string; body: string; status: DigestStatus; published_at: string | null; updated_at: string; image_url?: string | null; digest_articles: Array<{ article_id: string; position: number }> };
    return {
      sites: s.data as SiteRef[],
      digests: (d.data as Row[]).map((r) => ({
        id: r.id, no: r.no, siteId: r.site_id, title: r.title, body: r.body, status: r.status, publishedAt: r.published_at, updatedAt: r.updated_at,
        articleIds: [...r.digest_articles].sort((x, y) => x.position - y.position).map((x) => x.article_id),
        imageUrl: r.image_url ?? null,
      })),
      candidates: (a.data as unknown as Array<{ id: string; no: number; title: string; published_at: string | null; image_url?: string | null }>).map((x) => ({ id: x.id, no: x.no, title: x.title, publishedAt: x.published_at ?? '', imageUrl: x.image_url ?? null })),
    };
  },

  /** 編集部まとめを保存する（id が無ければ下書きで追加）。取り上げる記事も置き換える。まとめの id を返す */
  async saveDigest(id: string | null, f: { siteId: string; title: string; body: string; articleIds: string[]; imageUrl?: string | null }): Promise<string> {
    // image_url は変えるときだけ送る（画像の列を足す SQL の前でも、画像なしなら保存できるように）
    const row = { site_id: f.siteId, title: f.title, body: f.body, ...(f.imageUrl !== undefined ? { image_url: f.imageUrl } : {}) };
    const { data, error } = id
      ? await supabase.from('digests').update(row).eq('id', id).select('id')
      : await supabase.from('digests').insert({ ...row, status: 'draft' }).select('id');
    if (error) throw error;
    const digestId = changed(data)[0].id as string;
    const del = await supabase.from('digest_articles').delete().eq('digest_id', digestId);
    if (del.error) throw del.error;
    if (f.articleIds.length) {
      const ins = await supabase.from('digest_articles').insert(f.articleIds.map((article_id, position) => ({ digest_id: digestId, article_id, position })));
      if (ins.error) throw ins.error;
    }
    return digestId;
  },

  /**
   * まとめの画像ファイルを Storage（digest-images）にアップロードし、公開 URL を返す。
   * 名前は「年月/ランダムな ID.拡張子」にする（同じ名前で上書きしない）
   */
  async uploadDigestImage(file: File): Promise<string> {
    const ext = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' } as Record<string, string>)[file.type];
    if (!ext) throw new Error('PNG・JPEG・WebP・GIF の画像を選んでください');
    if (file.size > DIGEST_IMAGE_MAX) throw new Error('画像は 3 MB までにしてください');
    const now = new Date();
    const path = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('digest-images').upload(path, file, { contentType: file.type, cacheControl: '31536000', upsert: false });
    if (error) throw error;
    return supabase.storage.from('digest-images').getPublicUrl(path).data.publicUrl;
  },

  /** 公開する・下書きに戻す（管理者だけ）。公開日時は、初めて公開したときに DB が入れる */
  async setDigestStatus(id: string, status: DigestStatus): Promise<void> {
    const { data, error } = await supabase.from('digests').update({ status }).eq('id', id).select('id');
    if (error) throw error;
    changed(data);
  },

  async deleteDigest(id: string): Promise<void> {
    const { data, error } = await supabase.from('digests').delete().eq('id', id).select('id');
    if (error) throw error;
    changed(data);
  },

  /** 商品を追加する。追加した商品の id を返す */
  async insertProduct(p: ProductFields): Promise<string> {
    const { data, error } = await supabase.from('products').insert(fromProduct(p)).select('id');
    if (error) throw error;
    const id = changed(data)[0].id as string;
    await db.setProductPersonas(id, p.personaIds);
    return id;
  },

  async updateProduct(id: string, p: Partial<ProductFields>): Promise<void> {
    const row = fromProduct(p);
    if (Object.keys(row).length) {
      const { data, error } = await supabase.from('products').update(row).eq('id', id).select('id');
      if (error) throw error;
      changed(data);
    }
    if (p.personaIds) await db.setProductPersonas(id, p.personaIds);
  },

  async deleteProduct(id: string): Promise<void> {
    const { data, error } = await supabase.from('products').delete().eq('id', id).select('id');
    if (error) throw error;
    changed(data);
  },

  /** 商品を出すペルソナを、渡したものに置き換える */
  async setProductPersonas(productId: string, personaIds: PersonaId[]): Promise<void> {
    const del = await supabase.from('product_personas').delete().eq('product_id', productId);
    if (del.error) throw del.error;
    if (!personaIds.length) return;
    const { error } = await supabase.from('product_personas').insert(personaIds.map((persona_id) => ({ product_id: productId, persona_id })));
    if (error) throw error;
  },

  /** 記事の関連商品を、渡したものに置き換える */
  async setArticleProducts(articleId: string, productIds: string[]): Promise<void> {
    const del = await supabase.from('article_products').delete().eq('article_id', articleId);
    if (del.error) throw del.error;
    if (!productIds.length) return;
    const { error } = await supabase.from('article_products').insert(productIds.map((product_id) => ({ article_id: articleId, product_id })));
    if (error) throw error;
  },

  /** 収集バッチを今すぐ動かす。ログイン中の人の証明書を渡し、バッチ側で承認済みメンバーかを確かめる */
  async runCollector(): Promise<{ inserted: number; message: string }> {
    const base = import.meta.env.VITE_COLLECTOR_URL;
    if (!base) throw new Error('ts/.env.local に VITE_COLLECTOR_URL を書いてください');
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('ログインし直してください');
    const res = await fetch(`${base.replace(/\/$/, '')}/run`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    const body = (await res.json().catch(() => ({}))) as { inserted?: number; message?: string; error?: string };
    if (res.status === 401) throw new Error('収集を実行する権限がありません');
    if (!res.ok) throw new Error(body.error ?? `収集バッチがエラーを返しました（${res.status}）`);
    return { inserted: body.inserted ?? 0, message: body.message ?? '' };
  },

  /** 記事を追加する（状態は要確認）。追加した記事の id を返す */
  async insertArticle(a: ArticleFields & { verdict: Verdict; persona: PersonaId | null }): Promise<string> {
    const { data, error } = await supabase.from('articles').insert({
      ...fromFields(a), verdict: a.verdict, primary_persona_id: a.persona, notion_db: NOTION_DB[a.kind],
    }).select('id');
    if (error) throw error;
    return changed(data)[0].id as string;
  },

  async deleteArticle(id: string): Promise<void> {
    const { data, error } = await supabase.from('articles').delete().eq('id', id).select('id');
    if (error) throw error;
    changed(data);
  },

  /** ペルソナごとのスコアと判定理由を保存する（あれば上書き）。手入力なので model は manual */
  async saveScores(articleId: string, scores: Record<PersonaId, number>, reasons: Record<PersonaId, string[]>): Promise<void> {
    const rows = Object.entries(scores).map(([personaId, score]) => ({
      article_id: articleId, persona_id: personaId, relevance_score: score, reasons: reasons[personaId] ?? [], model: 'manual', judged_at: new Date().toISOString(),
    }));
    if (!rows.length) return;
    const { error } = await supabase.from('article_persona_scores').upsert(rows);
    if (error) throw error;
  },

  async updateArticle(id: string, patch: Partial<ArticleFields> & { status?: ItemStatus; persona?: PersonaId | null; notionDb?: NotionDbName; comment?: string; verdict?: Verdict | null }): Promise<void> {
    const row: Partial<ArticleRow> = fromFields(patch);
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.persona !== undefined) row.primary_persona_id = patch.persona;
    if (patch.notionDb !== undefined) row.notion_db = patch.notionDb;
    if (patch.comment !== undefined) row.editor_comment = patch.comment;
    if (patch.verdict !== undefined) row.verdict = patch.verdict;
    const { data, error } = await supabase.from('articles').update(row).eq('id', id).select('id');
    if (error) throw error;
    changed(data);
  },

  async insertPersona(p: Omit<Persona, 'id'>): Promise<Persona> {
    const { data, error } = await supabase.from('personas').insert(fromPersona(p)).select('*');
    if (error) throw error;
    return toPersona(changed(data as PersonaRow[])[0]);
  },

  async updatePersona(p: Persona): Promise<void> {
    const { data, error } = await supabase.from('personas').update(fromPersona(p)).eq('id', p.id).select('id');
    if (error) throw error;
    changed(data);
  },

  async deletePersona(id: string): Promise<void> {
    const { data, error } = await supabase.from('personas').delete().eq('id', id).select('id');
    if (error) throw error;
    changed(data);
  },

  async insertLog(text: string, action: string): Promise<void> {
    const { error } = await supabase.from('activity_logs').insert({ action, detail: { text } });
    if (error) throw error;
  },
};
