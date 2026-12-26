/* 公開中の記事に、画像（元記事のページの og:image など。YouTube は動画のサムネイル）を入れる。
 * 公開サイトの編集部まとめのページで、取り上げた記事を画像つきのカードにするのに使う */
import type { Fetch } from './budget';
import { readHead } from './excerpt';
import type { Rest } from './supabase';

/** YouTube の動画 ID（watch?v=・youtu.be/・shorts/・embed/）。動画でなければ null */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m)\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com') id = u.searchParams.get('v') ?? /^\/(shorts|embed|live)\/([^/]+)/.exec(u.pathname)?.[2] ?? null;
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** <head> の中の画像。og:image:secure_url → og:image → twitter:image の順に探す。相対 URL は記事の URL から直す。https だけを返す */
export function findImage(html: string, pageUrl: string): string {
  const head = html.split(/<\/head>/i)[0];
  const metas = head.match(/<meta\b[^>]*>/gi) ?? [];
  const attr = (tag: string, name: string): string =>
    new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(2).find((v) => v !== undefined) ?? '';
  for (const key of ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']) {
    const tag = metas.find((m) => (attr(m, 'property') || attr(m, 'name')).toLowerCase() === key);
    const content = tag ? attr(tag, 'content').trim().replace(/&amp;/g, '&') : '';
    if (!content) continue;
    try {
      const u = new URL(content, pageUrl);
      if (u.protocol === 'https:') return u.href;
    } catch {
      // 壊れた URL は次の候補へ
    }
  }
  return '';
}

/**
 * 公開中で、まだ画像を試していない記事を、公開の新しい順に取りに行き、まとめて書き込む。
 * YouTube は通信せずにサムネイルの URL を作るので、通信の回数（limit）に数えない。
 * Notion のページ自体の URL（中身は非公開）は対象にしない
 */
export async function fillImages(db: Rest, limit: number, f: Fetch = fetch): Promise<{ tried: number; filled: number }> {
  if (limit <= 0) return { tried: 0, filled: 0 };
  // YouTube の分は通信しないので、多めに読んでおく
  const rows = await db.select<{ id: string; url: string }>(
    `articles?select=id,url&status=eq.published&image_checked_at=is.null&url=not.like.*notion.so*&order=published_at.desc&limit=${limit * 3}`,
  );
  if (!rows.length) return { tried: 0, filled: 0 };
  const youtube = rows.filter((r) => youtubeId(r.url));
  const pages = rows.filter((r) => !youtubeId(r.url)).slice(0, limit);
  const items = [
    ...youtube.map((r) => ({ id: r.id, image_url: `https://i.ytimg.com/vi/${youtubeId(r.url)}/hqdefault.jpg` })),
    ...(await Promise.all(pages.map(async (r) => {
      try {
        return { id: r.id, image_url: findImage(await readHead(f, r.url), r.url) };
      } catch {
        return { id: r.id, image_url: '' }; // 時間切れ・接続できないなど。試したことだけ記録する
      }
    }))),
  ];
  if (!items.length) return { tried: 0, filled: 0 };
  await db.rpc<number>('set_article_images', { items });
  return { tried: items.length, filled: items.filter((i) => i.image_url).length };
}
