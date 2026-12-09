/* 商品・リンク（アフィリエイト）。Supabase の products 表と同期する。追加・編集・削除は管理者だけ */
import { store } from '../store';
import { db, type ProductFields } from '../db';
import { auth } from '../auth';
import * as ui from '../ui';
import type { Asp, ClickDay, ClickStats, PersonaId, Product, View } from '../types';

let personaFilter: PersonaId = '';

export const ASPS: Record<Asp, string> = { amazon: 'Amazon', rakuten: '楽天', a8: 'A8.net', moshimo: 'もしも', other: 'その他' };

/** メールなど、スクリプトが動かない場所で使う計測リンク。Amazon は規約上使えない（メール内のリンク・転送の禁止） */
export const mailLink = (pr: Product): string | null => (pr.asp === 'amazon' ? null : `${store.state.site.url}/go/${pr.id}?s=email`);

const rate = (cv: number, clicks: number): string => (clicks ? ((cv / clicks) * 100).toFixed(1) : '0.0');
const dateOnly = (iso: string | null): string => (iso ? ui.localDay(iso) : '');
/** 日付の入力（YYYY-MM-DD、日本時間）を、その日の始まり（期限なら翌日の始まり）にする */
const fromDate = (v: string, end = false): string | null => {
  if (!v) return null;
  const d = new Date(`${v}T00:00:00+09:00`);
  if (end) d.setDate(d.getDate() + 1);
  return d.toISOString();
};

/** 掲載中か（有効で、掲載期間の中） */
export function isLive(pr: Product, now = Date.now()): boolean {
  return pr.active && (!pr.startsAt || Date.parse(pr.startsAt) <= now) && (!pr.endsAt || Date.parse(pr.endsAt) > now);
}

/** 商品のカテゴリ。DB の category には「書籍, IT」のようにカンマ区切りで複数入る */
export const categoriesOf = (category: string): string[] => [...new Set(category.split(/[,、]/).map((c) => c.trim()).filter(Boolean))];

/** 登録済みの商品のカテゴリ（重複なし、名前の順）。編集画面の選択肢に出す */
function categories(): string[] {
  return [...new Set(store.state.products.flatMap((pr) => categoriesOf(pr.category)))].sort((a, b) => a.localeCompare(b, 'ja'));
}

function edit(pr?: Product): void {
  const s = store.state;
  const asp = pr?.asp ?? 'amazon';
  const cats = categories();
  const mine = categoriesOf(pr?.category ?? '');
  ui.modal({
    title: pr ? '商品・リンクを編集' : '商品・リンクを追加',
    wide: true,
    body: `
      <label class="field"><span>商品名</span><input name="name" required value="${ui.esc(pr?.name ?? '')}"></label>
      <div class="field-row">
        <label class="field"><span>ASP</span>
          <select name="asp">${(Object.keys(ASPS) as Asp[]).map((k) => `<option value="${k}" ${k === asp ? 'selected' : ''}>${ASPS[k]}</option>`).join('')}</select>
        </label>
        <label class="field field-xs"><span>価格（円）</span><input name="price" type="number" min="0" value="${pr?.price ?? 0}"></label>
      </div>
      <fieldset class="field"><span>カテゴリ（複数選べます）</span>
        ${cats.length ? `<div class="check-row">${cats.map((c, i) => `<label class="check"><input type="checkbox" name="cat_${i}" ${mine.includes(c) ? 'checked' : ''}> ${ui.esc(c)}</label>`).join('')}</div>` : ''}
        <input name="newCategories" autocomplete="off" placeholder="新しいカテゴリ（複数はカンマ区切り。例：書籍, IT）">
      </fieldset>
      <label class="field"><span>アフィリエイトリンク（ASP の管理画面で発行した URL をそのまま貼る）</span><input name="url" type="url" required value="${ui.esc(pr?.url ?? '')}" placeholder="https://"></label>
      <p class="muted small">Amazon のリンクは、規約によりメール配信には使えません。公開サイトでは、どの ASP のリンクも短縮・転送せずにそのまま載せます。</p>
      <label class="field"><span>画像の URL（任意。ASP が発行した画像のみ）</span><input name="imageUrl" type="url" value="${ui.esc(pr?.imageUrl ?? '')}" placeholder="https://"></label>
      <div class="field-row">
        <label class="field"><span>掲載開始日（任意）</span><input name="startsAt" type="date" value="${dateOnly(pr?.startsAt ?? null)}"></label>
        <label class="field"><span>掲載終了日（任意。この日まで）</span><input name="endsAt" type="date" value="${pr?.endsAt ? ui.localDay(new Date(Date.parse(pr.endsAt) - 864e5)) : ''}"></label>
      </div>
      <fieldset class="field"><span>表示するペルソナ（どれも選ばないと、すべてのペルソナに出ます）</span>
        <div class="check-row">${s.personas.map((p) => `<label class="check"><input type="checkbox" name="persona_${p.id}" ${pr?.personaIds.includes(p.id) ? 'checked' : ''}> ${ui.esc(p.code + ' ' + p.name)}</label>`).join('')}</div>
      </fieldset>
      <div class="field-row">
        <label class="field"><span>成果（件・累計）</span><input name="conversions" type="number" min="0" value="${pr?.conversions ?? 0}"></label>
        <label class="field"><span>報酬（円・累計）</span><input name="revenue" type="number" min="0" value="${pr?.revenue ?? 0}"></label>
      </div>
      <p class="muted small">成果と報酬は ASP から自動では届きません。各 ASP の管理画面の数字を見て入力してください。</p>
      <label class="field"><span>社内メモ（公開されません）</span><textarea name="note" rows="2">${ui.esc(pr?.note ?? '')}</textarea></label>`,
    onSubmit: (v) => {
      const url = ui.safeUrl(v.url);
      if (!v.name.trim() || !url || !url.startsWith('https://')) { ui.toast('商品名と、https:// で始まるリンクを入力してください', 'warn'); return false; }
      const image = v.imageUrl.trim() ? ui.safeUrl(v.imageUrl) : null;
      if (v.imageUrl.trim() && (!image || !image.startsWith('https://'))) { ui.toast('画像の URL は https:// で始めてください', 'warn'); return false; }
      const startsAt = fromDate(v.startsAt), endsAt = fromDate(v.endsAt, true);
      if (startsAt && endsAt && startsAt >= endsAt) { ui.toast('掲載終了日は、開始日より後にしてください', 'warn'); return false; }
      const data: ProductFields = {
        name: v.name.trim(), asp: v.asp as Asp, category: categoriesOf([...cats.filter((_, i) => v['cat_' + i]), v.newCategories].join(',')).join(', '), price: Math.max(0, Number(v.price) || 0), url, imageUrl: image,
        startsAt, endsAt, note: v.note, conversions: Math.max(0, Number(v.conversions) || 0), revenue: Math.max(0, Number(v.revenue) || 0),
        personaIds: s.personas.filter((p) => v['persona_' + p.id]).map((p) => p.id), active: pr?.active ?? true,
      };
      if (pr) {
        store.update(() => { Object.assign(pr, data); });
        void store.commit(db.updateProduct(pr.id, data), '保存しました').then((ok) => { if (ok) store.log(`商品「${data.name}」を編集`, 'product.update'); });
      } else {
        void store.commit(db.insertProduct(data).then(() => store.reload()), '追加しました').then((ok) => { if (ok) store.log(`商品「${data.name}」を追加`, 'product.create'); });
      }
    },
  });
}

const CLICK_DAYS = 30;

/** 日本時間の YYYY-MM-DD（k 日前） */
const jstDay = (k: number): string => new Date(Date.now() + 9 * 3600e3 - k * 864e5).toISOString().slice(0, 10);
const monthLabel = (m: string): string => `${m.slice(0, 4)}年${Number(m.slice(5))}月`;

// ---------- 月ごとの表示 ----------
// サイドバーのカレンダーで月を押すと、クリックをその月の数にする（'' = 直近 30 日）。
// 月の数は click_day_counts から、その月の分だけ読む（読んだ月は覚えておき、選び直すたびに読み直す）
let picked = '';
const monthRows = new Map<string, ClickDay[]>();
let loadingMonth = '';

export const productsMonth = (): string => picked;
/** 読み込んだ月のクリック数の合計（まだ読んでいなければ undefined） */
export const monthClicks = (ym: string): number | undefined => monthRows.get(ym)?.reduce((a, r) => a + r.clicks, 0);

export function setProductsMonth(value: string): void {
  picked = value;
  if (!value) return;
  loadingMonth = value;
  db.loadMonthClicks(value)
    .then((rows) => { monthRows.set(value, rows); })
    .catch((e: unknown) => {
      ui.toast('月のクリック数を読めませんでした（DB に click_day_counts が無い場合は、マイグレーションを実行してください）: ' + (e instanceof Error ? e.message : String(e)), 'warn');
      if (picked === value) picked = '';
    })
    .finally(() => {
      if (loadingMonth === value) loadingMonth = '';
      store.update(() => {});
    });
}

/** 表示する期間のクリック数。商品・記事・ペルソナごとの数と、グラフの日ごとの数 */
interface Period {
  /** 表の見出し（30日 / 11月） */
  label: string;
  /** KPI の説明（過去30日 / 2026年11月） */
  title: string;
  loading: boolean;
  product: (id: string, pr: Product) => number;
  article: Map<string, number>;
  persona: (id: string | null, fallback: number) => number;
  days: Array<{ day: string; n: number }>;
}

function period(s: typeof store.state): Period {
  if (!picked) {
    const byDay = new Map(s.clicks.daily.map((d) => [d.day, d.clicks]));
    return {
      label: `${CLICK_DAYS}日`, title: `過去${CLICK_DAYS}日`, loading: false,
      product: (_id, pr) => pr.clicks30,
      article: new Map(s.clicks.articles.map((a) => [a.articleId, a.clicks30])),
      persona: (_id, fallback) => fallback,
      days: Array.from({ length: CLICK_DAYS }, (_, i) => jstDay(CLICK_DAYS - 1 - i)).map((day) => ({ day, n: byDay.get(day) ?? 0 })),
    };
  }
  const rows = monthRows.get(picked) ?? [];
  const sum = (key: (r: ClickDay) => string | null): Map<string | null, number> => {
    const m = new Map<string | null, number>();
    for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + r.clicks);
    return m;
  };
  const byProduct = sum((r) => r.productId), byPersona = sum((r) => r.personaId), byDay = sum((r) => r.day);
  const article = new Map<string, number>();
  for (const [k, n] of sum((r) => r.articleId)) if (k) article.set(k, n);
  const [y, m] = picked.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return {
    label: `${m}月`, title: monthLabel(picked), loading: loadingMonth === picked || !monthRows.has(picked),
    product: (id) => byProduct.get(id) ?? 0,
    article,
    persona: (id) => byPersona.get(id) ?? 0,
    days: Array.from({ length: last }, (_, i) => `${picked}-${String(i + 1).padStart(2, '0')}`).map((day) => ({ day, n: byDay.get(day) ?? 0 })),
  };
}

/** 日別のクリック数（直近 30 日か、選んだ月。クリックが無い日も 0 で並べる） */
function clickChart(p: Period): string {
  const days = p.days;
  const W = 640, H = 180, P = 24;
  const max = Math.max(...days.map((d) => d.n), 5);
  const bw = (W - P * 2) / days.length;
  const y = (v: number): number => H - P - (v / max) * (H - P * 2);
  const label = (day: string): string => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`;
  return `
    <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${p.title}のクリック数">
      <line x1="${P}" x2="${W - P}" y1="${H - P}" y2="${H - P}" class="grid"/>
      ${days.map((d, i) => {
        const x = P + i * bw + bw * 0.15, w = bw * 0.7;
        return `<rect x="${x}" y="${y(d.n)}" width="${w}" height="${H - P - y(d.n)}" class="bar-news"><title>${label(d.day)} ${d.n} クリック</title></rect>
          ${i % 5 === 4 || i === days.length - 1 ? `<text x="${x + w / 2}" y="${H - 6}" class="axis">${label(d.day)}</text>` : ''}`;
      }).join('')}
    </svg>`;
}

/** 記事別のクリック数（多い順に 10 件）。月を選んでいるときは、その月にクリックのあった記事だけ */
function articleRanking(articles: ClickStats['articles'], p: Period): string {
  const site = store.state.site.url;
  const totals = new Map(articles.map((a) => [a.articleId, a.clicksTotal]));
  const ids = picked ? [...p.article.keys()] : articles.map((a) => a.articleId);
  const rows = ids
    .map((id) => ({ id, it: store.item(id), n: p.article.get(id) ?? 0, total: totals.get(id) ?? 0 }))
    .filter((r) => r.it || picked) // 月を選んだときは、読み込み期間の外の記事も数だけ出す
    .sort((a, b) => b.n - a.n || b.total - a.total)
    .slice(0, 10);
  if (!rows.length) return `<p class="empty">${p.loading ? '読み込み中…' : picked ? `${p.title}の、記事ページの商品枠からのクリックはありません` : '記事ページの商品枠からのクリックは、まだありません'}</p>`;
  return `
    <table class="table">
      <thead><tr><th>記事</th><th class="num">${p.label}</th><th class="num">累計</th></tr></thead>
      <tbody>${rows.map(({ it, n, total }) => {
        const href = it && it.status === 'published' && site ? `${site}/a/${it.no}` : null;
        const title = !it ? '<small class="muted">（記事の取得期間の外の記事）</small>'
          : (href ? `<a class="link" href="${ui.esc(href)}" target="_blank" rel="noopener">${ui.esc(it.title)}</a>` : ui.esc(it.title)) + (it.status === 'published' ? '' : ' <small class="muted">（非公開）</small>');
        return `<tr><td>${title}</td><td class="num">${ui.num(n)}</td><td class="num">${ui.num(total)}</td></tr>`;
      }).join('')}</tbody>
    </table>`;
}

/** ペルソナ別のクリック数（期間の多い順。ペルソナの無い場所のクリックは最後） */
function personaClicks(list: ClickStats['personas'], p: Period): string {
  if (!list.length) return '<p class="empty">クリックはまだありません</p>';
  const rows = list.map((r) => ({ ...r, n: p.persona(r.personaId, r.clicks30) }));
  const sorted = rows.sort((a, b) => Number(a.personaId === null) - Number(b.personaId === null) || b.n - a.n || b.clicksTotal - a.clicksTotal);
  const max = Math.max(...rows.map((r) => r.n), 1);
  return `
    <table class="table">
      <thead><tr><th>ペルソナ</th><th></th><th class="num">${p.label}</th><th class="num">累計</th></tr></thead>
      <tbody>${sorted.map((r) => {
        const pe = r.personaId ? store.persona(r.personaId) : undefined;
        const who = r.personaId === null ? '<small class="muted">ペルソナなし（トップページなど）</small>' : pe ? ui.personaChip(pe, true) : '<small class="muted">削除・無効のペルソナ</small>';
        return `<tr>
          <td>${who}</td>
          <td style="width:40%"><span class="click-bar" style="width:${Math.round((r.n / max) * 100)}%"></span></td>
          <td class="num">${ui.num(r.n)}</td><td class="num">${ui.num(r.clicksTotal)}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
}

function render(root: HTMLElement): void {
  const s = store.state;
  const admin = auth.isAdmin();
  const list = s.products.filter((pr) => !personaFilter || !pr.personaIds.length || pr.personaIds.includes(personaFilter));
  const per = period(s);
  const clicks = list.reduce((a, p) => a + per.product(p.id, p), 0);
  const clicksAll = list.reduce((a, p) => a + p.clicksTotal, 0);
  const cvs = list.reduce((a, p) => a + p.conversions, 0);
  const revenue = list.reduce((a, p) => a + p.revenue, 0);

  root.innerHTML = `
    ${ui.pageHead('商品・リンク', '公開サイトと配信に差し込むアフィリエイト商品を管理します', admin ? `<button class="btn btn-primary" data-act="new">＋ 商品を追加</button>` : '')}

    <section class="kpis">
      <div class="kpi"><span>登録商品</span><strong>${list.length}</strong><small>掲載中 ${list.filter((p) => isLive(p)).length}</small></div>
      <div class="kpi"><span>クリック</span><strong>${ui.num(clicks)}</strong><small>${per.loading ? '読み込み中…' : per.title}（累計 ${ui.num(clicksAll)}）</small></div>
      <div class="kpi"><span>成果</span><strong>${ui.num(cvs)}</strong><small>累計クリックの ${rate(cvs, clicksAll)}%</small></div>
      <div class="kpi"><span>報酬</span><strong>${ui.yen(revenue)}</strong><small>手入力の累計</small></div>
    </section>

    ${picked ? `<p class="filter-note">クリックは${per.title}の数を表示中 <button class="btn btn-sm" data-act="all-months">直近${CLICK_DAYS}日に戻す</button></p>` : ''}
    <div class="grid-2">
      <section class="card">
        <div class="card-head"><h2>日別のクリック（${picked ? per.title : `直近${CLICK_DAYS}日`}）</h2></div>
        ${clickChart(per)}
      </section>
      <section class="card table-card">
        <div class="card-head"><h2>記事別のクリック${picked ? `（${per.title}）` : ''}</h2></div>
        ${articleRanking(s.clicks.articles, per)}
      </section>
    </div>

    <section class="card table-card">
      <div class="card-head"><h2>ペルソナ別のクリック${picked ? `（${per.title}）` : ''}</h2></div>
      ${personaClicks(s.clicks.personas, per)}
    </section>

    <div class="tabs">
      <button class="tab ${!personaFilter ? 'active' : ''}" data-act="filter" data-id="">すべて</button>
      ${s.personas.map((p) => `<button class="tab ${personaFilter === p.id ? 'active' : ''}" data-act="filter" data-id="${p.id}">${ui.esc(p.code + ' ' + p.name)}</button>`).join('')}
    </div>

    <section class="card table-card">
      <table class="table">
        <thead><tr><th>商品</th><th>ペルソナ</th><th class="num">価格</th><th class="num">クリック<br><small>${per.label} / 累計</small></th><th class="num">成果 / 報酬</th><th>メール用リンク</th><th>有効</th><th></th></tr></thead>
        <tbody>
          ${list.map((pr) => {
            const mail = mailLink(pr);
            const href = ui.safeUrl(pr.url);
            return `
            <tr class="${isLive(pr) ? '' : 'row-off'}">
              <td><strong>${ui.esc(pr.name)}</strong><br><small class="muted">${ASPS[pr.asp]}${pr.category ? ' · ' + ui.esc(pr.category) : ''}${pr.endsAt ? ` · 〜${ui.esc(ui.localDay(new Date(Date.parse(pr.endsAt) - 864e5)))}` : ''}${pr.active && !isLive(pr) ? ' · 掲載期間外' : ''}</small>
                ${href ? `<br><a class="link" href="${ui.esc(href)}" target="_blank" rel="noopener noreferrer">リンク先を確認 ↗</a>` : ''}</td>
              <td>${pr.personaIds.map((id) => ui.personaChip(store.persona(id))).join(' ') || '<small class="muted">すべて</small>'}</td>
              <td class="num">${pr.price ? ui.yen(pr.price) : '—'}</td>
              <td class="num">${ui.num(per.product(pr.id, pr))} / ${ui.num(pr.clicksTotal)}</td>
              <td class="num">${ui.num(pr.conversions)} 件<br><small class="muted">${ui.yen(pr.revenue)}</small></td>
              <td>${mail ? `<button class="btn btn-sm" data-act="copy" data-id="${pr.id}" title="${ui.esc(mail)}">コピー</button>` : '<small class="muted">使用不可（Amazon）</small>'}</td>
              <td><label class="switch"><input type="checkbox" data-act="toggle" data-id="${pr.id}" ${pr.active ? 'checked' : ''} ${admin ? '' : 'disabled'}><span></span></label></td>
              <td class="row-gap">${admin ? `
                <button class="btn btn-sm" data-act="edit" data-id="${pr.id}">編集</button>
                <button class="icon-btn" data-act="delete" data-id="${pr.id}" title="削除">🗑</button>` : ''}
              </td>
            </tr>`;
          }).join('') || `<tr><td colspan="8" class="empty">商品はまだありません。${admin ? '「＋ 商品を追加」から、ASP で発行したリンクを登録してください' : ''}</td></tr>`}
        </tbody>
      </table>
    </section>
    <p class="muted small">公開サイトでは、商品の枠に「PR」と表示し、リンクに rel="sponsored" を付けています。クリックは個人を特定しない形で記録しています。</p>
    <p class="muted small">クリック数は、同じ人・同じ商品なら 1 日 1 回だけ数えます（日本時間）。ロボットのクリックは数えません。確認のために自分で押すときは、先にそのブラウザで公開サイトの <code>/no-count</code> を開いてください${s.site.url ? `（<a class="link" href="${ui.esc(s.site.url)}/no-count" target="_blank" rel="noopener">Persona Wire</a>）` : ''}。サイトごとに 1 回ずつ必要です。日別・商品別・記事別のどれも、全サイトの合計です。</p>`;

  root.onclick = (e) => {
    const el = ui.actionTarget(e);
    if (!el) return;
    const pr = store.product(el.dataset.id);
    const act = el.dataset.act;
    if (act === 'new') edit();
    else if (act === 'all-months') { picked = ''; store.update(() => {}); } // カレンダーの選択も外す
    else if (act === 'filter') { personaFilter = el.dataset.id ?? ''; render(root); }
    else if (act === 'edit' && pr) edit(pr);
    else if (act === 'copy' && pr) { const m = mailLink(pr); if (m) void ui.copy(m); }
    else if (act === 'delete' && pr) {
      ui.confirmDialog('商品を削除', `「${pr.name}」を削除します。クリックの記録と、記事との紐づけも消えます。`, () => {
        store.update((st) => { st.products = st.products.filter((x) => x.id !== pr.id); });
        void store.commit(db.deleteProduct(pr.id), '削除しました').then((ok) => { if (ok) store.log(`商品「${pr.name}」を削除`, 'product.delete'); });
      }, '削除する');
    }
  };
  root.onchange = (e) => {
    const el = ui.fieldTarget(e);
    const pr = store.product(el.dataset.id);
    if (el.dataset.act === 'toggle' && pr) {
      const active = ui.isChecked(el);
      store.update(() => { pr.active = active; });
      void store.commit(db.updateProduct(pr.id, { active }), active ? '有効にしました' : '無効にしました');
    }
  };
}

export const products: View = { render };
