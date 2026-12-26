/* 編集部まとめ。公開サイトの TOP に出す、編集部が書くまとめ（DB の digests）。
 * 下書きは編集者も書ける・直せる・消せる。公開する・下書きに戻す・公開中のものを直すのは管理者だけ */
import { store } from '../store';
import { db, dbMessage } from '../db';
import { auth } from '../auth';
import * as ui from '../ui';
import type { Digest, DigestCandidate, DigestStatus, SiteRef, View } from '../types';

const STATUS: Record<DigestStatus, ui.BadgeDef> = {
  draft: { label: '下書き', cls: 'muted' },
  published: { label: '公開中', cls: 'info' },
};

/** 公開するのに必要な本文の長さ（DB の digests_publishable と同じ） */
const MIN_BODY = 20;

// この画面だけで使うデータ。画面を開いたときに読む（ほかの画面の読み込みを重くしない）
let sites: SiteRef[] = [];
let digests: Digest[] = [];
let candidates: DigestCandidate[] = [];
let loaded = false;
let loading = false;
let loadError = '';

async function load(): Promise<void> {
  if (loading) return;
  loading = true;
  try {
    ({ sites, digests, candidates } = await db.loadDigests());
    loadError = '';
  } catch (e) {
    loadError = dbMessage(e);
  } finally {
    loaded = true;
    loading = false;
    store.update(() => {}); // 描き直す
  }
}

const siteName = (id: string): string => sites.find((s) => s.id === id)?.name ?? '—';
const siteUrl = (d: Digest): string | null => {
  // 管理画面が知っている公開 URL は Persona Wire（日本語）の分だけ
  const code = sites.find((s) => s.id === d.siteId)?.code;
  return code === 'persona-wire' && store.state.site.url ? `${store.state.site.url}/d/${d.no}` : null;
};
const canEdit = (d: Digest): boolean => auth.isAdmin() || d.status === 'draft';

function edit(d?: Digest): void {
  const published = candidates;
  // 選んだ順に並べる。先に、今取り上げている記事（非公開になった記事も、id のまま残す）
  let chosen = [...(d?.articleIds ?? [])];
  const defaultSite = sites.find((s) => s.code === 'persona-wire')?.id ?? sites[0]?.id ?? '';

  const { form } = ui.modal({
    title: d ? 'まとめを編集' : '＋ まとめを書く',
    wide: true,
    body: `
      <label class="field"><span>サイト</span>
        <select name="site" required>${sites.map((s) => `<option value="${s.id}" ${(d?.siteId ?? defaultSite) === s.id ? 'selected' : ''}>${ui.esc(s.name)}</option>`).join('')}</select></label>
      <label class="field"><span>タイトル（100 字まで）</span><input name="title" required maxlength="100" value="${ui.esc(d?.title ?? '')}"></label>
      <label class="field"><span>本文（公開するには ${MIN_BODY} 字以上。URL はリンクになります）</span><textarea name="body" rows="8" maxlength="5000">${ui.esc(d?.body ?? '')}</textarea></label>
      <div class="field"><span>画像のリンク（https。空なら、取り上げた記事の画像を 1 本目から順に探して使います）</span>
        <div class="digest-image">
          <div class="digest-image-inputs">
            <input name="image" type="url" inputmode="url" placeholder="https://…" value="${ui.esc(d?.imageUrl ?? '')}">
            <label class="btn btn-sm digest-upload">画像ファイルを選ぶ<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-upload hidden></label>
            <small class="muted">生成した画像なども使えます（PNG・JPEG・WebP・GIF、3 MB まで）。選ぶとアップロードして、上のリンクに入ります</small>
          </div>
          <div class="digest-image-preview" data-preview></div>
        </div>
      </div>
      <div class="field"><span>取り上げる記事（公開中の記事から。選んだ順に並びます）</span>
        <input type="search" data-filter placeholder="タイトルで絞り込む">
        <ol class="digest-chosen" data-chosen></ol>
        <div class="digest-pick" data-list>
          ${published.map((it) => `<label class="check" data-title="${ui.esc(it.title.toLowerCase())}"><input type="checkbox" value="${it.id}" ${chosen.includes(it.id) ? 'checked' : ''}>#${it.no} ${ui.esc(it.title)}<small class="muted">${it.publishedAt ? ui.fmtDate(it.publishedAt, false) : ''}</small></label>`).join('') || '<p class="muted small">公開中の記事がありません。「収集・AI判定」で記事を公開してから選んでください。</p>'}
        </div>
      </div>`,
    onSubmit: (v) => {
      const title = v.title.trim();
      if (!title) { ui.toast('タイトルを入れてください', 'warn'); return false; }
      if (!v.site) { ui.toast('サイトを選んでください', 'warn'); return false; }
      if (d?.status === 'published' && v.body.trim().length < MIN_BODY) { ui.toast(`公開中のまとめは、本文を ${MIN_BODY} 字以上にしてください`, 'warn'); return false; }
      const image = v.image.trim();
      if (image && !ui.safeUrl(image)?.startsWith('https://')) { ui.toast('画像のリンクは https:// で始まる URL にしてください', 'warn'); return false; }
      // 画像のリンクは、変えたときだけ送る
      const imageUrl = image === (d?.imageUrl ?? '') ? undefined : image || null;
      const fields = { siteId: v.site, title, body: v.body.trim(), articleIds: chosen, imageUrl };
      void db.saveDigest(d?.id ?? null, fields)
        .then(() => { ui.toast(d ? '保存しました' : '下書きを保存しました'); store.log(`編集部まとめ「${title}」を${d ? '保存' : '作成'}`, d ? 'digest.update' : 'digest.create'); })
        .catch((e) => ui.toast('保存できませんでした: ' + dbMessage(e), 'warn'))
        .finally(() => void load());
    },
  });

  // 選んだ記事の並び（選んだ順）。公開をやめた記事は、公開サイトには出ない
  const showChosen = (): void => {
    const ol = form.querySelector('[data-chosen]') as HTMLElement;
    ol.innerHTML = chosen.map((id) => {
      const it = published.find((x) => x.id === id) ?? store.item(id);
      return `<li>${it ? `#${it.no} ${ui.esc(it.title)}${published.some((x) => x.id === id) ? '' : ' <span class="muted">（非公開。公開サイトには出ません）</span>'}` : '<span class="muted">非公開になった記事（公開サイトには出ません）</span>'} <button type="button" class="icon-btn" data-remove="${id}" title="外す">✕</button></li>`;
    }).join('');
    ol.hidden = !chosen.length;
    showPreview();
  };
  // 画像の見本。手で入れたリンクがあればそれ、無ければ取り上げた記事のうち画像のある最初の記事の画像
  const showPreview = (): void => {
    const box = form.querySelector('[data-preview]') as HTMLElement;
    const typed = (form.querySelector<HTMLInputElement>('input[name=image]')?.value ?? '').trim();
    const auto = chosen.map((id) => published.find((x) => x.id === id)).find((x) => x?.imageUrl);
    const url = typed ? ui.safeUrl(typed) : auto?.imageUrl ?? null;
    const note = typed ? '入れたリンクの画像' : auto ? `自動: #${auto.no} の画像` : '画像なし（記事に画像が無いか、まだ取得していません）';
    box.innerHTML = `${url?.startsWith('https://') ? `<img src="${ui.esc(url)}" alt="" referrerpolicy="no-referrer">` : ''}<small class="muted">${ui.esc(note)}</small>`;
  };
  showChosen();
  form.querySelector('input[name=image]')?.addEventListener('input', showPreview);
  // 画像ファイルを選んだら、すぐ Storage にアップロードして、その URL を画像のリンクに入れる
  form.querySelector<HTMLInputElement>('[data-upload]')?.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const label = input.closest('label') as HTMLElement;
    const submit = form.querySelector<HTMLButtonElement>('button[type=submit]');
    label.classList.add('busy');
    if (submit) submit.disabled = true;
    void db.uploadDigestImage(file)
      .then((url) => {
        const field = form.querySelector<HTMLInputElement>('input[name=image]');
        if (field) field.value = url;
        showPreview();
        ui.toast('画像をアップロードしました。「保存」で、まとめに付きます');
      })
      .catch((err) => ui.toast('アップロードできませんでした: ' + dbMessage(err), 'warn'))
      .finally(() => { label.classList.remove('busy'); if (submit) submit.disabled = false; });
  });
  form.addEventListener('change', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || el.type !== 'checkbox' || !el.closest('[data-list]')) return;
    chosen = el.checked ? [...chosen.filter((id) => id !== el.value), el.value] : chosen.filter((id) => id !== el.value);
    showChosen();
  });
  form.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-remove]') : null;
    if (!b) return;
    const id = b.dataset.remove ?? '';
    chosen = chosen.filter((x) => x !== id);
    const box = form.querySelector<HTMLInputElement>(`[data-list] input[value="${CSS.escape(id)}"]`);
    if (box) box.checked = false;
    showChosen();
  });
  form.querySelector('[data-filter]')?.addEventListener('input', (e) => {
    const q = (e.target as HTMLInputElement).value.trim().toLowerCase();
    form.querySelectorAll<HTMLElement>('[data-list] label').forEach((l) => { l.hidden = !!q && !(l.dataset.title ?? '').includes(q); });
  });
}

function setStatus(d: Digest, status: DigestStatus): void {
  if (status === 'published' && d.body.trim().length < MIN_BODY) { ui.toast(`公開するには、本文を ${MIN_BODY} 字以上にしてください`, 'warn'); return; }
  void db.setDigestStatus(d.id, status)
    .then(() => { ui.toast(status === 'published' ? '公開しました' : '下書きに戻しました'); store.log(`編集部まとめ「${d.title}」を${status === 'published' ? '公開' : '下書きに戻す'}`, status === 'published' ? 'digest.publish' : 'digest.unpublish'); })
    .catch((e) => ui.toast('変更できませんでした: ' + dbMessage(e), 'warn'))
    .finally(() => void load());
}

function render(root: HTMLElement): void {
  if (!loaded) void load();
  const admin = auth.isAdmin();
  const live = digests.filter((d) => d.status === 'published').length;

  root.innerHTML = `
    ${ui.pageHead('編集部まとめ', '公開サイトの TOP に出す、編集部のまとめを書きます', sites.length ? `<button class="btn btn-primary" data-act="new">＋ まとめを書く</button>` : '')}
    ${loadError ? `<p class="filter-note">読み込めませんでした: ${ui.esc(loadError)}（DB に supabase/migrations/20261226000000_digests.sql を実行したか確認してください）</p>` : ''}
    <section class="card table-card">
      <table class="table">
        <thead><tr><th>状態</th><th>タイトル</th><th>サイト</th><th class="num">記事</th><th>公開日</th><th>更新</th><th></th></tr></thead>
        <tbody>
          ${digests.map((d) => {
            const url = siteUrl(d);
            return `<tr>
              <td>${ui.badge(STATUS, d.status)}</td>
              <td><strong>${ui.esc(d.title)}</strong><div class="muted small">${ui.esc(d.body.slice(0, 60))}${d.body.length > 60 ? '…' : ''}</div></td>
              <td>${ui.esc(siteName(d.siteId))}</td>
              <td class="num">${d.articleIds.length}</td>
              <td>${d.publishedAt ? ui.fmtDate(d.publishedAt, false) : '<span class="muted">—</span>'}</td>
              <td>${ui.relTime(d.updatedAt)}</td>
              <td class="row-gap">
                ${canEdit(d) ? `<button class="btn btn-sm" data-act="edit" data-id="${d.id}">編集</button>` : ''}
                ${admin ? (d.status === 'draft'
                  ? `<button class="btn btn-sm btn-primary" data-act="publish" data-id="${d.id}">公開する</button>`
                  : `<button class="btn btn-sm" data-act="unpublish" data-id="${d.id}">下書きに戻す</button>`) : ''}
                ${d.status === 'published' && url ? `<a class="btn btn-sm" href="${ui.esc(url)}" target="_blank" rel="noopener">表示 ↗</a>` : ''}
                ${canEdit(d) ? `<button class="icon-btn" data-act="delete" data-id="${d.id}" title="削除">🗑</button>` : ''}
              </td>
            </tr>`;
          }).join('') || `<tr><td colspan="7" class="empty">${loaded ? 'まだありません。「＋ まとめを書く」から、最初のまとめを書いてください' : '読み込んでいます…'}</td></tr>`}
        </tbody>
      </table>
    </section>
    <p class="muted small">公開中 ${live} 件。公開サイトの TOP に新しい順に 5 件まで出ます。書いたまとめは下書きで保存され、管理者が「公開する」と公開サイトに出ます。公開中のまとめを直す・消すのは管理者だけです。</p>`;

  root.onclick = (e) => {
    const el = ui.actionTarget(e);
    if (!el) return;
    const d = digests.find((x) => x.id === el.dataset.id);
    // 開くたびに読み直す（ほかの画面で公開した記事も、候補に出るように）
    if (el.dataset.act === 'new') void load().then(() => edit());
    else if (el.dataset.act === 'edit' && d) void load().then(() => edit(digests.find((x) => x.id === d.id)));
    else if (el.dataset.act === 'publish' && d) setStatus(d, 'published');
    else if (el.dataset.act === 'unpublish' && d) setStatus(d, 'draft');
    else if (el.dataset.act === 'delete' && d) {
      ui.confirmDialog('まとめを削除', `「${d.title}」を削除します。元に戻せません。`, () => {
        void db.deleteDigest(d.id)
          .then(() => { ui.toast('削除しました'); store.log(`編集部まとめ「${d.title}」を削除`, 'digest.delete'); })
          .catch((err) => ui.toast('削除できませんでした: ' + dbMessage(err), 'warn'))
          .finally(() => void load());
      }, '削除する');
    }
  };
}

export const digestsView: View = { render };
