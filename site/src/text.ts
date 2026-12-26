/* 画面の文言。サイトの言語ごとに 1 つ用意する（日本語はここ、英語は site_adoutor/src/text.ts）。
 * 法律やASPの規約に関わる文（広告の表示・Amazon の定型文・プライバシーポリシー）もここに置く */
import type { Asp, Site } from './data';

export interface Text {
  /** <html lang> */
  lang: string;
  /** 日付・数値の書式（toLocaleDateString に渡す） */
  dateLocale: string;
  /** 本文の文字（font-family の先頭） */
  font: string;

  all: string;
  /** 記事紹介の、ペルソナで絞る項目の名前（読み上げ用） */
  personaFilter: string;
  /** ヘッダーの TOP・記事紹介 */
  top: string;
  articles: string;
  articlesLead: string;
  /** 編集部まとめ（TOP の見出し・まとめのページの印） */
  digests: string;
  noDigests: string;
  /** まとめで取り上げた記事の数 */
  digestCount: (n: number) => string;
  /** まとめのページの、取り上げた記事の見出し */
  digestArticles: string;
  bookmark: string;
  /** ボタンの読み上げ用（どのまとめか、いくつ付いているか） */
  bookmarkLabel: (title: string, n: number) => string;
  /** ログインしないでブックマークを押したときのエラー */
  bookmarkNeedsLogin: string;
  /** TOP の新着の記事の見出しと、記事紹介へのボタン */
  latestArticles: string;
  moreArticles: string;
  products: string;
  about: string;
  privacy: string;
  ad: string;
  /** 広告の枠に付ける小さな表示（「広告」） */
  adLabel: string;
  /** ページ上部の帯。広告を使っていることの表示（HTML） */
  notice: string;
  sourceRights: string;

  heroLead: string;
  noArticles: string;
  noPersonaArticles: string;
  /** 月ごとの絞り込みの「すべて」 */
  allMonths: string;
  /** 月の表示（例: 2026年10月） */
  monthLabel: (year: number, month: number) => string;
  noMonthArticles: string;
  homePicks: string;
  personaHero: (name: string) => string;
  personaPicks: (name: string) => string;

  /** 検索（ヘッダーの検索欄と /search） */
  search: string;
  searchPlaceholder: string;
  searchButton: string;
  /** キーワードが空のときの説明 */
  searchLead: string;
  searchTitle: (keyword: string) => string;
  /** 見つかった数。more は上限まで見つかった（もっとある）とき */
  searchCount: (n: number, more: boolean) => string;
  noSearchResults: string;
  /** 検索ページの右の枠: よく検索されている言葉（全体）・この読者の最近の検索（ブラウザの中だけ） */
  popularSearches: string;
  recentSearches: string;
  clearRecentSearches: string;

  articlePicks: string;
  /** 記事ページの下の、ほかの記事の見出し */
  relatedArticles: string;
  /** 公開から NEW_DAYS 日以内の記事に付ける印 */
  newBadge: string;
  editorNote: string;
  source: string;
  readOriginal: string;

  productsDescription: string;
  /** おすすめ商品のページの説明（HTML） */
  productsLead: string;
  noProducts: string;
  otherCategory: string;

  kind: Record<string, string>;
  aspButton: Record<Asp, string>;
  /** Amazon アソシエイトの規約で、サイトに載せることが求められている文 */
  amazonStatement: (siteName: string) => string;

  siteName: string;
  operator: string;
  preparing: string;
  operatorSite: string;
  operatorX: string;
  contact: string;
  /** 埋め込みフォームの上の説明（HTML）。href は、フォームを直接開く URL（エスケープ済み） */
  formLead: (href: string) => string;
  formTitle: string;
  loading: string;
  contactLink: string;
  aboutHeading: string;
  aboutBody: string;
  /** プライバシーポリシー・広告についての本文（HTML）。ga は GA4 を使っているか */
  privacyBody: (site: Site, amazon: string, ga: boolean) => string;
  adBody: (site: Site, amazon: string) => string;

  /** GA4 の同意のバナー（同意を得てから読み込むサイトだけで出る）。consentText は HTML */
  consentText: string;
  consentAccept: string;
  consentDecline: string;
  /** フッターの、同意を選び直すリンク */
  cookieSettings: string;

  notFoundTitle: string;
  notFoundBody: string;
  toTop: string;
  error: string;
}

export const ja: Text = {
  lang: 'ja',
  dateLocale: 'ja-JP',
  font: '"Noto Sans JP", system-ui, -apple-system, "Hiragino Sans", sans-serif',

  all: 'すべて',
  personaFilter: 'テーマで絞り込む',
  top: 'TOP',
  articles: '記事紹介',
  articlesLead: 'ニュースとSNSの話題から編集部が選んだ記事に、ひとことを添えて紹介しています。',
  digests: '編集部まとめ',
  noDigests: '編集部まとめは準備中です。',
  digestCount: (n) => `記事 ${n} 本`,
  digestArticles: 'このまとめで取り上げた記事',
  bookmark: 'ブックマーク',
  bookmarkLabel: (title, n) => `「${title}」をブックマーク${n ? `（${n} 件）` : ''}`,
  bookmarkNeedsLogin: 'ブックマークはログインユーザーの機能です。ログイン機能は準備中です。',
  latestArticles: '新着の記事',
  moreArticles: '記事紹介をすべて見る',
  products: 'おすすめ商品',
  about: '運営者情報',
  privacy: 'プライバシーポリシー',
  ad: '広告について',
  adLabel: '広告',
  notice: '当サイトはアフィリエイト広告（Amazonアソシエイト・楽天アフィリエイト・A8.net・もしもアフィリエイト）を利用しています。<a href="/ad">広告について</a>',
  sourceRights: '記事の要約・引用は各出典元に帰属します。全文は出典元でお読みください。',

  heroLead: 'ニュースとSNSの話題から、読者像ごとに読むべき記事を選び、編集部のひとことを添えてお届けします。',
  noArticles: '公開中の記事はまだありません。',
  noPersonaArticles: 'このテーマの公開記事はまだありません。',
  allMonths: 'すべての月',
  monthLabel: (y, m) => `${y}年${m}月`,
  noMonthArticles: 'この月の公開記事はありません。',
  homePicks: '編集部のおすすめ',
  personaHero: (name) => `${name} のためのニュース`,
  personaPicks: (name) => `${name} のおすすめ`,

  search: '検索',
  searchPlaceholder: '編集部のひとことを検索',
  searchButton: '検索',
  searchLead: '編集部のひとことから記事を探せます。スペースで区切ると、すべての言葉を含む記事に絞り込みます。',
  searchTitle: (k) => `「${k}」の検索結果`,
  searchCount: (n, more) => (n ? `編集部のひとことに含む記事が ${n} 件${more ? '以上' : ''}見つかりました。` : ''),
  noSearchResults: '見つかりませんでした。言葉を短くするか、別の言葉でお試しください。',
  popularSearches: 'よく検索されている言葉',
  recentSearches: '最近の検索',
  clearRecentSearches: '履歴を消す',

  articlePicks: 'この記事に関連するおすすめ',
  relatedArticles: 'あわせて読みたい',
  newBadge: 'NEW',
  editorNote: '編集部のひとこと',
  source: '出典',
  readOriginal: '元の記事を読む',

  productsDescription: '編集部がおすすめする商品・サービスの一覧です（広告を含みます）。',
  productsLead: '読者像ごとに、編集部が選んだ商品・サービスです。このページのリンクはすべてアフィリエイト広告です。<a href="/ad">広告について</a>',
  noProducts: '掲載中の商品はまだありません。',
  otherCategory: 'その他',

  kind: { NEWS: 'ニュース', YOUTUBE: 'YouTube', NOTE: 'note', X: 'X', THREADS: 'Threads', MEDIUM: 'Medium' },
  aspButton: { amazon: 'Amazonで見る', rakuten: '楽天市場で見る', a8: '詳しく見る', moshimo: '詳しく見る', other: '詳しく見る' },
  amazonStatement: (siteName) => `Amazonのアソシエイトとして、${siteName}は適格販売により収入を得ています。`,

  siteName: 'サイト名',
  operator: '運営者',
  preparing: '準備中',
  operatorSite: '運営者のサイト',
  operatorX: 'X（旧Twitter）',
  contact: 'お問い合わせ',
  formLead: (href) => `下のフォームからお送りください。表示されない場合は<a href="${href}" target="_blank" rel="noopener">こちら</a>から。`,
  formTitle: 'お問い合わせフォーム',
  loading: '読み込んでいます…',
  contactLink: 'お問い合わせはこちら',
  aboutHeading: 'このサイトについて',
  aboutBody: 'ニュースやSNSで話題の記事から、読者像（ペルソナ）ごとに役立つものを編集部が選び、ひとことを添えて紹介しています。記事の本文は掲載せず、要約の引用と出典元へのリンクを載せています。',
  privacyBody: (_site, amazon, ga) => `
    <h2>当サイトが記録する情報</h2>
    <p>ページが表示されたとき、おすすめ商品のリンクが押されたときに、「どのページが」「どの商品が」「どのページのどの枠で」「いつ」表示・クリックされたかを記録し、掲載内容の改善に使います。同じ方を重ねて数えないよう、IPアドレスとブラウザの種類から作った、元に戻せない値（日ごとに変わります）もあわせて記録します。IPアドレスそのものや、端末の情報など、個人を特定できる情報は記録しません。この記録のために Cookie は使いません。</p>
    <p>サイト内の検索で入力されたキーワードも、同じ方法（元に戻せない値とあわせて）で記録し、記事選びの参考にします。検索欄には個人情報を入力しないでください。記事が見つかり、複数の方が検索した言葉は、「よく検索されている言葉」として検索ページに表示することがあります。「最近の検索」の履歴は、お使いのブラウザの中だけに保存され、当サイトには送られません。</p>
    ${ga ? `<h2>アクセス解析ツール（Google アナリティクス）</h2>
    <p>当サイトは、利用状況を把握してサイトを改善するために、Google LLC が提供する「Google アナリティクス」を利用しています。Google アナリティクスは Cookie を使い、次の情報を Google LLC に送信します。</p>
    <ul>
      <li>送信する情報: 閲覧したページの URL とタイトル、参照元（どのページから来たか）、閲覧した日時、ブラウザ・端末の種類、IP アドレスから推定されるおおよその地域、Cookie に保存される識別子、商品リンクのクリック</li>
      <li>送信先: Google LLC</li>
      <li>利用目的: アクセスの集計と、掲載内容の改善（広告の配信には使いません）</li>
    </ul>
    <p>Google による情報の取り扱いは「<a href="https://policies.google.com/technologies/partner-sites?hl=ja" target="_blank" rel="noopener">Google のサービスを使用するサイトやアプリから収集した情報の Google による使用</a>」と「<a href="https://policies.google.com/privacy?hl=ja" target="_blank" rel="noopener">Google プライバシーポリシー</a>」をご覧ください。送信を止めたい場合は、「<a href="https://tools.google.com/dlpage/gaoptout?hl=ja" target="_blank" rel="noopener">Google アナリティクス オプトアウト アドオン</a>」を使うか、ブラウザの設定で Cookie を無効にしてください。</p>` : ''}
    <h2>アクセスの記録</h2>
    <p>当サイトは Cloudflare のサービスで配信しており、障害対応や不正なアクセスへの対策のため、Cloudflare がアクセスの記録を一時的に保持することがあります。</p>
    <h2>アフィリエイトプログラムについて</h2>
    <p>当サイトは、Amazonアソシエイト・プログラム、楽天アフィリエイト、A8.net、もしもアフィリエイトに参加しています。商品のリンクを押して移動した先のサイト（各ショップ・各ASP）では、成果を計測するために Cookie などが使われることがあります。その取り扱いは、移動先の各社のプライバシーポリシーに従います。</p>
    <p>${amazon}</p>
    <h2>改定</h2>
    <p>この内容は、必要に応じて改定することがあります。</p>`,
  adBody: (_site, amazon) => `
    <p>当サイトは、アフィリエイト広告を利用しています。「PR」「広告」と表示した商品のリンクから商品が購入・申し込みされると、当サイトに報酬が支払われることがあります。</p>
    <p>参加しているプログラム: Amazonアソシエイト・プログラム、楽天アフィリエイト、A8.net、もしもアフィリエイト</p>
    <p>${amazon}</p>
    <p>記事の選定と編集部のひとことは、広告の有無にかかわらず編集部の判断で行っています。商品の価格や在庫などの最新の情報は、リンク先でご確認ください。</p>`,

  consentText: '利用状況を把握してサイトを改善するために、Google アナリティクス（Cookie）を使ってもよいですか。詳しくは<a href="/privacy">プライバシーポリシー</a>をご覧ください。',
  consentAccept: '同意する',
  consentDecline: '同意しない',
  cookieSettings: 'Cookie の設定',
  notFoundTitle: 'ページが見つかりません',
  notFoundBody: '記事が非公開になったか、URL が変わった可能性があります。',
  toTop: 'トップへ',
  error: '一時的にページを表示できません。しばらくしてから、もう一度お試しください。',
};
