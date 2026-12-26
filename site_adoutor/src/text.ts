/* 画面の文言（英語）。項目は site/src/text.ts の Text と同じ。
 * 広告の表示は、海外の読者向けに米国 FTC の考え方（リンクの近くと、サイト全体で分かるように示す）に合わせている */
import type { Text } from '../../site/src/text';

export const en: Text = {
  lang: 'en',
  dateLocale: 'en-US',
  font: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif',

  all: 'All',
  personaFilter: 'Filter by theme',
  top: 'Home',
  articles: 'Stories',
  articlesLead: 'Stories our editors picked from news and social media, each with a short note on why it matters.',
  digests: 'Editors’ roundup',
  noDigests: 'Our first roundup is coming soon.',
  digestCount: (n) => `${n} ${n === 1 ? 'story' : 'stories'}`,
  digestArticles: 'Stories in this roundup',
  bookmark: 'Bookmark',
  bookmarkLabel: (title, n) => `Bookmark “${title}”${n ? ` (${n})` : ''}`,
  bookmarkNeedsLogin: 'You need to be logged in to bookmark. Login is coming soon.',
  latestArticles: 'Latest stories',
  moreArticles: 'See all stories',
  products: 'Recommended',
  about: 'About',
  privacy: 'Privacy Policy',
  ad: 'Affiliate Disclosure',
  adLabel: 'Ad',
  notice: 'This site contains affiliate links. We may earn a commission when you book or buy through them, at no extra cost to you. <a href="/ad">Learn more</a>',
  sourceRights: 'Summaries and quotes belong to their original publishers. Please read the full stories at the source.',

  heroLead: 'Hand-picked stories and videos about Japan — the outdoors, food and culture — each with a short note from our editors.',
  noArticles: 'No stories published yet.',
  noPersonaArticles: 'No stories on this topic yet.',
  allMonths: 'All months',
  monthLabel: (y, m) => `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`,
  noMonthArticles: 'No stories published this month.',
  homePicks: 'Editor’s picks',
  search: 'Search',
  searchPlaceholder: 'Search our editors’ notes',
  searchButton: 'Search',
  searchLead: 'Find stories by what our editors wrote about them. Separate words with spaces to find stories that contain all of them.',
  searchTitle: (k) => `Results for “${k}”`,
  searchCount: (n, more) => (n ? `${n}${more ? '+' : ''} ${n === 1 ? 'story' : 'stories'} found.` : ''),
  noSearchResults: 'No stories found. Try a shorter or different word.',
  popularSearches: 'Popular searches',
  recentSearches: 'Your recent searches',
  clearRecentSearches: 'Clear history',
  personaHero: (name) => name,
  personaPicks: (name) => `Picks for ${name}`,

  articlePicks: 'Related picks',
  relatedArticles: 'More to read',
  newBadge: 'NEW',
  editorNote: 'Editor’s note',
  source: 'Source',
  readOriginal: 'Read the original',

  productsDescription: 'Tours, passes and gear for your trip to Japan, picked by our editors (contains affiliate links).',
  productsLead: 'Tours, passes and gear for your trip to Japan, picked by our editors. All links on this page are affiliate links. <a href="/ad">Learn more</a>',
  noProducts: 'No recommendations yet.',
  otherCategory: 'Other',

  kind: { NEWS: 'News', YOUTUBE: 'YouTube', NOTE: 'note', X: 'X', THREADS: 'Threads', MEDIUM: 'Medium' },
  aspButton: { amazon: 'View on Amazon', rakuten: 'View on Rakuten', a8: 'Learn more', moshimo: 'Learn more', other: 'Learn more' },
  amazonStatement: () => 'As an Amazon Associate, we earn from qualifying purchases.',

  siteName: 'Site name',
  operator: 'Run by',
  preparing: 'Coming soon',
  operatorSite: 'Operator’s website',
  operatorX: 'X (Twitter)',
  contact: 'Contact',
  formLead: (href) => `Please use the form below. If it doesn’t load, <a href="${href}" target="_blank" rel="noopener">open it here</a>.`,
  formTitle: 'Contact form',
  loading: 'Loading…',
  contactLink: 'Contact us',
  aboutHeading: 'About this site',
  aboutBody: 'We pick useful stories and videos about traveling in Japan — outdoors, food and culture — and add a short note from our editors. We don’t republish full articles; we quote a short summary and link to the original source.',
  privacyBody: (_site, _amazon, ga) => `
    <h2>What we record</h2>
    <p>When a page is viewed or a recommended link is clicked, we record which page or item it was, on which page and section, and when. We use this only to improve the site and our recommendations. So that repeat views and clicks are not counted twice, we also store a one-way value derived from your IP address and browser type, which changes every day and cannot be turned back into your IP address. We do not record IP addresses themselves, device information or anything else that identifies you, and we do not use cookies for this.</p>
    <p>We also record the words entered in the site search, in the same way (together with that one-way value), to help us choose stories. Please do not enter personal information in the search box. Words that found stories and were searched by several people may be shown to others as “Popular searches”. Your “Recent searches” are stored only in your own browser and are never sent to us.</p>
    ${ga ? `<h2>Analytics (Google Analytics)</h2>
    <p>Only if you choose “Accept”, we use Google Analytics, a service provided by Google LLC, to understand how visitors use this site. Google Analytics sets cookies and sends Google information such as the pages you view, the page you came from, the time of your visit, your browser and device type, an approximate location derived from your IP address, a cookie identifier, and clicks on recommended links. We use it only to measure and improve this site, never for advertising. The legal basis is your consent.</p>
    <p>Until you accept, Google Analytics is not loaded and no analytics cookies are set. You can change your choice at any time in <a href="/privacy" data-consent="settings">Cookie settings</a>; if you withdraw consent, we stop loading Google Analytics and remove its cookies. For how Google uses this information, see <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">How Google uses information from sites or apps that use our services</a> and the <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google Privacy Policy</a>.</p>` : ''}
    <h2>Server logs</h2>
    <p>This site is served by Cloudflare. Cloudflare may keep access logs for a short time for troubleshooting and security.</p>
    <h2>Affiliate partners</h2>
    <p>Links marked “Ad” go to our affiliate partners. Those sites may use cookies to track bookings and purchases. Their handling of your data is governed by their own privacy policies.</p>
    <h2>Changes</h2>
    <p>We may update this policy from time to time.</p>`,
  adBody: (_site, amazon) => `
    <p>This site contains affiliate links. If you click a link marked “Ad” and then book or buy something, we may earn a commission, at no extra cost to you.</p>
    <p>${amazon}</p>
    <p>Our editors choose the stories and write their notes independently, whether or not a recommendation earns us a commission. Please check the latest prices and availability on the linked site.</p>`,

  consentText: 'We’d like to use Google Analytics (cookies) to understand how visitors use this site and improve it. It is off unless you accept. See our <a href="/privacy">Privacy Policy</a>.',
  consentAccept: 'Accept',
  consentDecline: 'Decline',
  cookieSettings: 'Cookie settings',
  notFoundTitle: 'Page not found',
  notFoundBody: 'The story may have been unpublished, or the URL may have changed.',
  toTop: 'Back to home',
  error: 'Sorry, this page is temporarily unavailable. Please try again later.',
};
