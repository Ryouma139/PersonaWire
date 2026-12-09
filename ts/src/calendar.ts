/* 左サイドバーのカレンダー。記事がある日には件数を出し、日・月を押すと収集・AI判定をその日・その月の記事に絞る */
import { store } from './store';
import * as ui from './ui';
import { ARTICLE_LIMIT } from './db';

const DOW = ['日', '月', '火', '水', '木', '金', '土'];

// 表示中の月（0 = 1 月）。最初は今月
const today = new Date();
let year = today.getFullYear();
let month = today.getMonth();

const pad = (n: number): string => String(n).padStart(2, '0');

/** カレンダーに出している月（'YYYY-MM'） */
export const calendarMonth = (): string => `${year}-${pad(month + 1)}`;

/**
 * カレンダーを描く。selected は今の絞り込み（'YYYY-MM' か 'YYYY-MM-DD'、無ければ ''）。
 * 押されたときの動きは bindCalendar() で決める
 */
export function renderCalendar(el: HTMLElement, selected: string, note?: (ym: string) => string): void {
  // 日ごとの記事数（収集日時。一覧の日付と同じ基準）
  const counts = new Map<string, number>();
  for (const it of store.state.items) {
    const key = ui.localDay(it.collectedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const ym = `${year}-${pad(month + 1)}`;
  const monthTotal = [...counts].filter(([k]) => k.startsWith(ym)).reduce((a, [, n]) => a + n, 0);
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const todayKey = ui.localDay(new Date());

  const cells: string[] = DOW.map((d, i) => `<span class="cal-dow ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${d}</span>`);
  for (let i = 0; i < first; i++) cells.push('<span></span>');
  for (let d = 1; d <= days; d++) {
    const key = `${ym}-${pad(d)}`;
    const n = counts.get(key) ?? 0;
    const cls = ['cal-day', n ? 'has' : '', key === todayKey ? 'today' : '', key === selected ? 'on' : ''].filter(Boolean).join(' ');
    cells.push(`<button class="${cls}" data-cal="day" data-v="${key}" title="${month + 1}月${d}日 ${n} 件">${d}${n ? `<i>${n}</i>` : ''}</button>`);
  }

  el.innerHTML = `
    <div class="cal-head">
      <button class="icon-btn" data-cal="prev" aria-label="前の月">‹</button>
      <button class="cal-title ${selected === ym ? 'on' : ''}" data-cal="month" data-v="${ym}" title="${year}年${month + 1}月の記事を見る">${year}年${month + 1}月 <small>${note ? ui.esc(note(ym)) : `${monthTotal}件`}</small></button>
      <button class="icon-btn" data-cal="next" aria-label="次の月">›</button>
    </div>
    <div class="cal-grid">${cells.join('')}</div>`;
}

/** 月の移動はカレンダーの中で（動かしたら onMove）、日・月を選んだときは onPick（同じものをもう一度押すと解除 = ''）を呼ぶ */
export function bindCalendar(el: HTMLElement, current: () => string, onPick: (value: string) => void, onMove?: () => void): void {
  el.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-cal]') : null;
    if (!b) return;
    const act = b.dataset.cal;
    if (act === 'prev' || act === 'next') {
      month += act === 'prev' ? -1 : 1;
      if (month < 0) { month = 11; year--; }
      if (month > 11) { month = 0; year++; }
      if (onMove) onMove();
      else renderCalendar(el, current());
    } else {
      const v = b.dataset.v ?? '';
      onPick(v === current() ? '' : v);
    }
  });
}

/** カレンダーを、'YYYY-MM-DD' か 'YYYY-MM' の月に動かす（描き直しは次の renderCalendar で） */
function showMonth(value: string): void {
  const m = /^(\d{4})-(\d{2})/.exec(value);
  if (!m) return;
  year = Number(m[1]);
  month = Number(m[2]) - 1;
}

// ---------- 記事の取得期間 ----------
// 一度に読める記事は ARTICLE_LIMIT 件まで。古い記事は、期間を決めて読み直すと出る

const shortDay = (day: string): string => day.slice(5).replace('-', '/').replace(/^0/, '').replace(/\/0/, '/');

/** 取得期間の入力欄を作り、押されたときの動きを付ける。表示の更新は renderRange() */
export function bindRange(el: HTMLElement): void {
  el.innerHTML = `
    <div class="fr-head">記事の取得期間</div>
    <label class="fr-row"><span>開始</span><input type="date" name="from"></label>
    <label class="fr-row"><span>終了</span><input type="date" name="to"></label>
    <div class="fr-btns">
      <button class="btn btn-sm btn-primary" data-fr="apply">読み込む</button>
      <button class="btn btn-sm" data-fr="clear">最新に戻す</button>
    </div>
    <p class="fr-note"></p>`;
  const input = (name: string): HTMLInputElement => el.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;

  el.addEventListener('click', async (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-fr]') : null;
    if (!b) return;
    const clear = b.dataset.fr === 'clear';
    const from = clear ? '' : input('from').value;
    const to = clear ? '' : input('to').value;
    if (from && to && from > to) { ui.toast('開始日は終了日より前にしてください', 'warn'); return; }
    if (!clear && !from && !to) { ui.toast('開始日か終了日を入れてください', 'warn'); return; }
    el.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    try {
      // 読み込んだ期間の月（終了日、無ければ開始日。最新に戻すなら今月）をカレンダーに出す
      showMonth(to || from || ui.localDay(new Date()));
      await store.setRange({ from, to });
      ui.toast(clear ? '最新の記事を読み込みました' : `${store.state.items.length} 件の記事を読み込みました`);
    } catch (err) {
      ui.toast('読み込めませんでした: ' + (err instanceof Error ? err.message : String(err)), 'warn');
    } finally {
      el.querySelectorAll('button').forEach((x) => { x.disabled = false; });
      renderRange(el);
    }
  });
}

/** 今の取得期間と件数を出す。入力中の欄は書き換えない */
export function renderRange(el: HTMLElement): void {
  const { from, to } = store.range;
  for (const [name, v] of [['from', from], ['to', to]] as const) {
    const box = el.querySelector<HTMLInputElement>(`input[name="${name}"]`);
    if (box && document.activeElement !== box) box.value = v;
  }
  const note = el.querySelector<HTMLElement>('.fr-note');
  if (!note) return;
  const n = store.state.items.length;
  const span = from || to ? `${from ? shortDay(from) : ''}〜${to ? shortDay(to) : ''}` : '最新';
  note.classList.toggle('warn', store.capped);
  note.textContent = store.capped
    ? `${span} · 上限の ${ARTICLE_LIMIT} 件に達したため、これより古い記事は出ていません。期間を狭めてください`
    : `${span} · ${n} 件を表示中`;
}
