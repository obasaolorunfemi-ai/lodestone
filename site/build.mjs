// Builds the Lodestone site into site/public. The error sentences, the trust verdicts and the file map are
// produced here from the real library (dist/) and the real source tree, so the page cannot drift from the code.
//   npm run build && node site/build.mjs        (or: npm run site)
import { execSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(here, 'public');
const lib = await import(join(root, 'dist/index.js'));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const RUNS_ON = JSON.parse(readFileSync(join(here, 'src/runs-on.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SITE = 'https://lodestone.extrafemi.com';
const GH_URL = 'https://github.com/obasaolorunfemi-ai/lodestone';
/** Structured data for search engines: a breadcrumb for every page below the home page, and for the documents a TechArticle. It is data, not script, so the content policy leaves it alone. */
const ldJson = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const DOC_PATHS = new Set(['docs/stores', 'docs/protecting-your-budget', 'docs/runtimes', 'docs/python', 'docs/scorecards', 'security', 'changelog']);
const ldPage = (path, title, desc) => {
  if (!path || path === '404') return '';
  const crumbs = [{ '@type': 'ListItem', position: 1, name: 'Lodestone', item: `${SITE}/` }];
  if (path.startsWith('docs/')) crumbs.push({ '@type': 'ListItem', position: 2, name: 'Docs', item: `${SITE}/docs/` });
  crumbs.push({ '@type': 'ListItem', position: crumbs.length + 1, name: title, item: `${SITE}/${path}/` });
  const graph = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs }];
  if (DOC_PATHS.has(path)) graph.push({ '@context': 'https://schema.org', '@type': 'TechArticle', headline: title, description: desc, url: `${SITE}/${path}/`, inLanguage: 'en', isPartOf: { '@type': 'WebSite', name: 'Lodestone', url: `${SITE}/` }, publisher: { '@type': 'Organization', name: 'Extrafemi', url: 'https://www.extrafemi.com/' } });
  return graph.map(ldJson).join('');
};
const homeLd = ldJson({ '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: 'Lodestone', description: 'Reliable AI calls for tools, running serverless.', inLanguage: 'en', publisher: { '@id': `${SITE}/#org` } },
  { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Extrafemi', url: 'https://www.extrafemi.com/' },
  { '@type': 'SoftwareSourceCode', '@id': `${SITE}/#code`, name: 'Lodestone', description: 'A small library that keeps calls to AI models working inside a time limit: failover across models and providers, spend limits and plain-language errors. No dependencies.', url: `${SITE}/`, codeRepository: GH_URL, programmingLanguage: ['TypeScript', 'Python'], license: 'https://opensource.org/license/mit', version: pkg.version, runtimePlatform: ['Node.js', 'Cloudflare Workers', 'Deno', 'Bun'], isAccessibleForFree: true, publisher: { '@id': `${SITE}/#org` } },
] });
/** Every link on the site, in groups: [title, description]. The menu and the footer both read this, so a page is added once. */
const PAGES = {
  home: ['/', 'Home', 'The short version'],
  using: ['/using-it/', 'Using it', 'What a tool writes'],
  lists: ['/model-lists/', 'Model lists', 'Lists that keep themselves alive'],
  smarter: ['/getting-smarter/', 'Getting smarter', 'Scorecards choose the order'],
  fails: ['/when-everything-fails/', 'When everything fails', 'Each failure, in plain words'],
  limits: ['/limits/', 'Honest limits', 'What it does not do yet'],
  providers: ['/providers/', 'Providers', 'How far each was checked'],
  runs: ['/where-it-runs/', 'Where it runs', 'Netlify, Workers, Base44, Vercel, Render'],
  runson: ['/runs-on-lodestone/', 'Runs on Lodestone', 'The tools that use it'],
  models: ['/models/', 'Free Model Index', 'Which free models answer'],
  paper: ['/paper/', 'Technical paper', 'Design, security, evaluation, limits'],
  docs: ['/docs/', 'Docs', 'Stores, budgets, runtimes'],
  python: ['/docs/python/', 'Python port', 'Alpha, and what it lacks'],
  map: ['/code-map/', 'Code map', 'Where each piece lives'],
  changelog: ['/changelog/', 'Changelog', 'What changed, and what broke'],
  security: ['/security/', 'Security', 'Reporting, and what is checked'],
  github: [GH_URL, 'GitHub', 'Source and issues'],
  npm: ['https://www.npmjs.com/package/@extrafemi-ai/lodestone', 'npm', '@extrafemi-ai/lodestone'],
};
/** The menu's categories, as on extrafemi.com. The index at /models is published by its own repository, so its pages are listed here by address. */
const INDEX_REPO = 'https://github.com/obasaolorunfemi-ai/free-model-index';
const MENU_CATS = [
  ['How it works', ['using', 'lists', 'smarter', 'fails', 'limits']],
  ['Proof', ['providers', 'runs', 'runson', 'paper']],
  ['Free Model Index', [['/models/', 'Dashboard', 'Which free models answer'], ['/models/changes', 'Changes', 'Models that appeared and left'], [`${INDEX_REPO}/blob/main/METHODOLOGY.md`, 'How the tests work', 'What counts as a usable answer'], [`${INDEX_REPO}/tree/data`, 'Raw records', 'Every test, to download']]],
  ['Reference', ['docs', 'map', 'changelog', 'security']],
  ['Project', ['github', 'npm', ['https://naija-eval.extrafemi.com/', 'Naija Eval', 'N-ATLaS tested in the open'], ['https://labs.extrafemi.com/', 'Extrafemi Labs', 'The studio that builds these']]],
];
const FOOT_GROUPS = [
  ['Learn', ['using', 'lists', 'smarter', 'fails', 'limits']],
  ['Proof', ['providers', 'runs', 'runson', 'models', 'paper']],
  ['Reference', ['docs', 'python', 'map', 'changelog', 'security']],
  ['Project', ['github', 'npm']],
];
const SECTIONS = [['for', 'Who for'], ['problem', 'Problem'], ['watch', 'Watch a call'], ['measured', 'Measured'], ['weather', 'Weather']];
const isHere = (href, path) => (href === '/' ? path === '' : href.startsWith('/') && (path === href.slice(1, -1) || (href === '/docs/' && path.startsWith('docs'))));
/** The menu, the same on every page: Home, then categories that each open their pages, then the sections of the home page. On the home page a section link is an in-page anchor; elsewhere it points at the home page. Weather stays hidden until the home page has counts to show. */
const navHtml = (path) => {
  const home = path === '';
  const current = (h) => (isHere(h, path) ? ' aria-current="page"' : '');
  const item = (entry) => { const [h, t, d] = typeof entry === 'string' ? PAGES[entry] : entry; return `<a href="${h}"${current(h)}><span class="t">${t}</span><span class="d">${d}</span></a>`; };
  const cat = (title, links, open) => `<details name="cat"${open ? ' open' : ''}><summary class="cat">${title}</summary><div class="cat-list">${links}</div></details>`;
  const sections = SECTIONS.map(([id, t]) => `<a href="${home ? '' : '/'}#${id}"${id === 'weather' ? ' id="nav-weather" hidden' : ''}><span class="t">${t}</span></a>`).join('');
  const groups = MENU_CATS.map(([title, entries]) => cat(title, entries.map(item).join(''), entries.some((e) => isHere(typeof e === 'string' ? PAGES[e][0] : e[0], path)))).join('');
  return `<div class="menu-cats"><a class="cat" href="/"${current('/')}>Home</a>${groups}${cat('On the home page', sections, false)}</div>`;
};

/** A logo from the Simple Icons set (CC0), drawn inline in the text colour so it follows the light and dark theme. The marks are their owners' trademarks, shown to say what Lodestone can call and where it runs. */
const LOGO_PATHS = (file) => [...readFileSync(join(here, 'src/logos', file + '.svg'), 'utf8').matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
const logo = (file, name) => {
  const d = LOGO_PATHS(file);
  return d.length ? `<svg class="logo" viewBox="0 0 24 24" role="img" aria-label="${name} logo" fill="currentColor">${d.map((x) => `<path d="${x}"/>`).join('')}</svg>` : '';
};
// The scroll of providers on the home page. A dot says how far each has been checked, the same as the Providers page.
const STRIP = [['OpenRouter', 'live', 'openrouter'], ['Groq', 'live', 'groq'], ['Cencori', 'live', 'cencori'], ['Requesty', 'list', 'requesty'], ['OmniaKey', 'list', 'omniakey'], ['Cerebras', 'preset', 'cerebras'], ['OpenAI', 'preset', 'openai'], ['Mistral', 'preset', 'mistralai'], ['Together', 'preset', 'together'], ['Ollama', 'preset', 'ollama'], ['Anthropic', 'preset', 'anthropic'], ['Google', 'preset', 'google']];
const STRIP_WORDS = { live: 'answered a live call', list: 'model list read', preset: 'preset, not yet called live' };
// Providers with no mark in Simple Icons show their own mark, taken from their site, as an image (see site/src/logos/README.md).
const BRAND_IMG = { groq: '/logos/groq.svg', requesty: '/logos/requesty.png', omniakey: '/logos/omniakey.svg', cerebras: '/logos/cerebras.png', cencori: '/logos/cencori.png', together: '/logos/together.png', llmapi: '/logos/llmapi.svg', base44: '/logos/base44.png' };
const stripLogo = (l, n) => (BRAND_IMG[l] ? `<img class="logo logo-img" src="${BRAND_IMG[l]}" alt="" width="22" height="22">` : l ? logo(l, n) : '');
const stripItems = STRIP.map(([n, k, l]) => `<li><i class="dot ${k}"></i>${stripLogo(l, n)}${n}</li>`).join('');
// Models seen answering in our own live checks on 28 and 29 October 2026 (the Measured section and the checks since). More are added in the browser from KeyStone's live counts once they exist.
const MODELS = [['claude-haiku-5.5', 'OpenRouter', 'anthropic'], ['gemini-3.8-flash', 'OpenRouter', 'googlegemini'], ['gpt-oss-20b', 'Groq', 'openai'], ['nemotron-3.5-lightning (free)', 'OpenRouter', 'nvidia'], ['mistral-small', 'OpenRouter', 'mistralai']];
const modelItems = MODELS.map(([m, p, l]) => `<li><i class="dot live"></i>${logo(l, m)}${m}<small>${p}</small></li>`).join('');
// The lab logos, for models the browser adds from KeyStone's live counts.
const LAB_LOGOS = Object.fromEntries(['anthropic', 'googlegemini', 'openai', 'nvidia', 'mistralai'].map((f) => [f, LOGO_PATHS(f)]));
const providerStrip = `<section class="provider-strip" aria-labelledby="strip-h"><p class="tag" id="strip-h">Calls through</p><div class="marquee" aria-hidden="true"><ul class="marquee-track">${stripItems.repeat(4)}</ul></div><ul class="visually-hidden">${STRIP.map(([n, k]) => `<li>${n}: ${STRIP_WORDS[k]}</li>`).join('')}</ul><p class="cap"><span class="key"><i class="dot live"></i>answered a live call</span><span class="key"><i class="dot list"></i>model list read</span><span class="key"><i class="dot preset"></i>preset, not yet called live</span> <a href="/providers/">How far each was checked</a></p><p class="tag strip-2">Models seen answering</p><div class="marquee rev" aria-hidden="true"><ul class="marquee-track" id="model-track">${modelItems.repeat(4)}</ul></div><ul class="visually-hidden" id="model-list">${MODELS.map(([m, p]) => `<li>${m}, through ${p}</li>`).join('')}</ul><script type="application/json" id="lab-logos">${JSON.stringify(LAB_LOGOS)}</script></section>`;
const THEME_BTN = '<button type="button" class="icon-btn" id="theme" aria-label="Switch to dark mode"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>';
const MENU_BTN = '<button type="button" class="icon-btn menu-btn" id="menu" aria-expanded="false" aria-controls="sections" aria-label="Open menu"><svg class="i-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg><svg class="i-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
/** The top row of the site bar, the same on every page including the 404: brand, the menu with every site link, the light/dark switch and the menu button. */
const siteBar = (path) => `<div class="col sitebar-in"><a class="brand" href="/">Lodestone</a><nav class="sections" id="sections" aria-label="Site">${navHtml(path)}</nav>${THEME_BTN}${MENU_BTN}</div>`;
/** The slim footer, the same on every page except the home page, which has the full one. */
/** Down in Nigeria's status badge for a service, in a light and a dark version; the theme shows one. */
const DOWN = 'https://down.extrafemi.com';
const badge = (slug, style, w, h, alt) => `<img class="b-light" src="${DOWN}/badge/${slug}.svg?style=${style}&amp;accent=6b1410&amp;bg=fffefb&amp;radius=16" width="${w}" height="${h}" alt="${alt}" loading="lazy" decoding="async"><img class="b-dark" src="${DOWN}/badge/${slug}.svg?style=${style}&amp;theme=dark" width="${w}" height="${h}" alt="${alt}" loading="lazy" decoding="async">`;
const STATUS_ALT = 'Lodestone status, monitored by Down in Nigeria';
/** The footer, the same on every page: the status badge, the brand, and four columns (Learn, Proof, Reference, Project) read from the same list as the menu, so a new page cannot be left out of either. */
const footHtml = (home) => {
  const col = ([title, keys]) => `<nav aria-label="${title}"><h3>${title}</h3><ul>${keys.map((k) => { const [h, t] = PAGES[k]; return `<li><a href="${h}">${t}</a></li>`; }).join('')}${title === 'Project' ? '<li><a href="https://labs.extrafemi.com/">Extrafemi Labs</a></li><li><a href="https://naija-eval.extrafemi.com/">Naija Eval</a></li><li><a href="https://keystone.extrafemi.com/">KeyStone</a></li>' : ''}</ul></nav>`;
  return `<footer class="site-foot">${statusBlock}
  <div class="col foot-cols">
    <div><div class="mark">Lodestone</div><p>A small library that keeps AI calls working when a model is withdrawn, slow, rate-limited or down.</p><p class="foot-labs">Lodestone is an <a href="https://labs.extrafemi.com/">Extrafemi Labs</a> build.</p><p class="foot-home"><a href="${home ? '#for' : '/'}">${home ? 'Back to the top of the walkthrough' : 'The walkthrough on the home page'}</a></p></div>
    ${FOOT_GROUPS.map(col).join('\n    ')}
  </div>
  <div class="col foot-base">
    <p>Lodestone ${pkg.version} · built from commit ${commit} on ${date} · MIT licence. Newsreader and Inter are set in the SIL Open Font Licence and are served from this site.</p>
    <p>© 2026 Extrafemi Labs · No cookies, no tracking. Your light or dark choice is kept in your browser, nowhere else.</p>
  </div>
</footer>`;
};
const statusBlock = `<section class="col status" aria-labelledby="status-h"><div class="status-head"><h2 id="status-h">Live status</h2><p>Checked around the clock, independently, by <a href="${DOWN}/developers">Down in Nigeria</a>. Tap a badge for its full record.</p></div><div class="status-grid"><a class="stat" href="${DOWN}/s/lodestone"><span class="tag">This site</span><span class="badges">${badge('lodestone', 'card', 272, 84, STATUS_ALT)}${badge('lodestone', 'chip', 212, 36, STATUS_ALT)}</span></a></div></section>`;

// 1. The failure kinds, with the library's own sentences.
const { LodestoneError, explain } = lib;
const E = (kind, detail = {}) => explain(new LodestoneError(kind, detail), { product: 'MyApp', settingsHint: 'in Settings' });
const errors = [
  ['auth', 'The key was rejected (401). Another model on the same key would fail the same way.', E('auth', { ownKey: false })],
  ['rate_limit', 'A limit was hit. detail.rateLimit says which: daily, per-minute, or a busy upstream.', E('rate_limit', { rateLimit: { kind: 'daily' }, ownKey: false })],
  ['slow', 'Every attempt timed out inside the time budget.', E('slow')],
  ['credit', 'The paid model needs credit that is not there (402).', E('credit')],
  ['withdrawn', 'The provider no longer has the model (404).', E('withdrawn')],
  ['unavailable', 'The provider returned a server error.', E('unavailable')],
  ['bad_output', 'Answers came back but none was usable: empty, not JSON, or failed your check.', E('bad_output')],
  ['budget', "The platform's spend limit stopped every paid option.", E('budget')],
  ['aborted', 'The caller stopped the call by aborting its signal.', E('aborted')],
  ['not_configured', 'No provider has a key.', E('not_configured')],
  ['throttled', 'This caller has used their allowance (rateLimit). detail.retryAfterMs says when to try again.', E('throttled', { retryAfterMs: 20 * 60_000 })],
  ['other', "Anything else. detail.providerMessage keeps the provider's own words.", E('other')],
].map(([kind, what, say]) => ({ kind, what, say }));
errors.push({ kind: 'auth_own', what: '', say: E('auth', { ownKey: true }), hidden: true }); // for the simulator: a customer's own key was rejected
errors.push({ kind: 'rate_limit_own', what: '', say: E('rate_limit', { rateLimit: { kind: 'daily' }, ownKey: true }), hidden: true });

// 2. What the trust policy decides, on rows shaped like real lists, with the library's own vet().
const NOW = Date.parse('2026-10-28T12:00:00Z');
const rows = [
  ['google/gemma-4-31b-it:free', 'OpenRouter, publishes nothing on data use', { id: 'google/gemma-4-31b-it:free' }],
  ['shady-lab/free-llm:free', 'OpenRouter, a lab nobody has heard of', { id: 'shady-lab/free-llm:free' }],
  ['poolside/laguna-s-2.1:free', 'OpenRouter, retiring on 31 Oct 2026', { id: 'poolside/laguna-s-2.1:free', expiration_date: '2026-10-31' }],
  ['bedrock/claude-haiku-5-5', 'Requesty: not trained on, prompts kept 0 days', { id: 'bedrock/claude-haiku-5-5', publisher: 'anthropic', data_used_for_training: false, data_retention_days: 0 }],
  ['openai/gpt-6.1-terra:flex', 'Requesty: marked as trained on', { id: 'openai/gpt-6.1-terra:flex', publisher: 'openai', data_used_for_training: true, data_retention_days: 30 }],
  ['gemini-3.8-flash', 'LLM API, family "gemini-flash", publishes nothing on data use', { id: 'gemini-3.8-flash', publisher: 'gemini-flash' }],
];
const REASON = { 'untrusted-publisher': 'refused: lab not on the trusted list', 'unknown-data-policy': 'refused: provider does not say what happens to prompts', 'trains-on-data': 'refused: trained on', retention: 'refused: keeps prompts too long', expiring: 'refused: retiring within a week', blocked: 'refused: blocked' };
const cell = (v) => (v.ok ? '<span class="chip ok">used</span>' : `<span class="chip no">${esc(REASON[v.reason] ?? v.reason)}</span>`);
const vet = rows.map(([id, from, m]) => {
  const a = lib.vet(m, undefined, { discovered: true, now: NOW });
  const b = lib.vet(m, { requireNoTraining: true, maxRetentionDays: 30 }, { discovered: true, now: NOW });
  return `<tr><td><code>${esc(id)}</code><br><small>${esc(from)}</small></td><td>${cell(a)}</td><td>${cell(b)}</td></tr>`;
}).join('');

// 3. How far each provider preset has been checked. Edit this when that changes; it is a claim, so it is written by hand.
const SVC_LOGO = { Groq: 'groq', Requesty: 'requesty', 'LLM API': 'llmapi', OmniaKey: 'omniakey', Cencori: 'cencori', Cerebras: 'cerebras', OpenRouter: 'openrouter' };
const providers = [
  ['groq()', 'Groq', 'ok', 'a chat call answered live on 28 Oct 2026 (openai/gpt-oss-20b, about 1 s); the model list was read, 11 entries of which 4 are chat models', 'the list also holds speech and safety models, which Lodestone now leaves out; the model Lodestone first listed, llama-3.3-70b-versatile, had been withdrawn (a 404, reported as withdrawn)'],
  ['requesty()', 'Requesty', 'warn', 'key accepted and the model list read live (807 chat models, with price, lab and data policy)', 'the chat call was refused with 402, payment required, because the account had no credit, so no answer has been seen from it'],
  ['llmapi()', 'LLM API', 'ok', 'model list read live (152 chat of 393 models; image, video, speech and embedding ignored)', 'chat call not made: no key'],
  ['omniakey()', 'OmniaKey', 'warn', 'key accepted and the model list read live on 29 Oct 2026 (98 entries)', 'the list mixes chat, image, video and music models with nothing to tell them apart, so name your models and do not use discovery with it; the chat call was refused with 403, insufficient quota, because the account had no credit, so no answer has been seen from it'],
  ['cencori()', 'Cencori', 'ok', 'a chat call answered live on 18 Nov 2026 (gpt-4o-mini, about 4 s); the model list was read, 63 chat models available among 95 entries, with price and context; failover to it, a withdrawn model dropped using its list, discovery with a price limit, and the private rule were each seen working', 'its docs say it logs the full prompt and response of every request and do not say whether prompts are trained on, so a private call skips it unless you vouch for it; no rate limits found; the account needs credit, and a 403 saying so is reported as credit'],
  ['cerebras()', 'Cerebras', 'warn', 'endpoint answers (needs a key); free-tier terms not checked', 'untested with a key'],
  ['openai(), mistral(), together()', 'the providers themselves', 'warn', 'endpoint answers (needs a key)', 'untested with a key'],
  ['ollama()', 'a local server', 'warn', 'the standard local endpoint', 'untested here'],
  ['(built in) openrouter', 'OpenRouter', 'ok', 'used in production for the default path', 'catalogue, calls, cost and expiry dates all seen live'],
  ['anthropic(), google()', 'direct', 'warn', 'request shape tested against the documented format', 'not called live'],
].map(([preset, svc, tone, what, note]) => `<tr><td><code>${esc(preset)}</code></td><td>${SVC_LOGO[svc] ? stripLogo(SVC_LOGO[svc], svc) + ' ' : ''}${esc(svc)}</td><td><span class="chip ${tone}">${tone === 'ok' ? 'checked' : 'partly'}</span> ${esc(what)}<br><small>${esc(note)}</small></td></tr>`).join('');

// 4. The code map, from the real tree.
const DESC = {
  'lodestone.ts': 'The core: createLodestone, the phases, the time budget, complete() and json()',
  'catalog.ts': "Reads a provider's catalogue; picks and ranks models; drops withdrawn ones",
  'trust.ts': 'The trust policy: trusted labs, block list, privacy and expiry checks',
  'discover.ts': "Keeps a provider's list alive and short: prune, then fill within a price limit",
  'health.ts': 'The circuit breaker: skips models that keep failing, shared across instances',
  'models.ts': 'Default free model lists per tier',
  'rateLimit.ts': 'Tells the four kinds of 429 apart',
  'errors.ts': 'LodestoneError, ProviderError and the failure kinds',
  'explain.ts': 'Turns an error into a sentence a person can read',
  'json.ts': 'Strips code fences and parses; json() uses it to skip bad answers',
  'scorecard.ts': 'Reads model-scorecard/1 and orders models by it',
  'stats.ts': 'Live success rate and speed per model, as a scorecard',
  'usage.ts': 'What each model answered, what it did not and why, counted in your store by default',
  'candidates.ts': 'model-candidates/1: the models in use, for an evaluator',
  'store.ts': 'A key-value store: memory by default, yours to share between functions',
  'spend.ts': 'createSpendLimit: a daily and monthly limit that takes a hold per attempt, so a burst cannot overshoot',
  'limiter.ts': 'createRateLimiter: an allowance for each caller, stored as a hash',
  'util.ts': 'A hash, a mutex and shape checks, shared by the pieces above',
  'types.ts': 'Shared types',
  'index.ts': 'Public exports',
};
const src = join(root, 'src');
const hasTest = (f) => existsSync(join(src, f.replace(/\.ts$/, '.test.ts')));
const BASE = 'https://github.com/obasaolorunfemi-ai/lodestone/blob/main/';
const files = readdirSync(src).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).sort();
const providerFiles = readdirSync(join(src, 'providers')).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => f.replace('.ts', ''));
const filemap = files.map((f) => `<a class="src" href="${BASE}src/${f}"><code>${f}</code>${hasTest(f) ? '<span class="t">+tests</span>' : ''}<p>${esc(DESC[f] ?? '')}</p></a>`).join('')
  + `<a class="src" href="${BASE}src/providers"><code>providers/</code><p>Adapters: ${providerFiles.join(', ')}</p></a>`
  + `<a class="src" href="${BASE}src/stores"><code>stores/</code><p>Adapters: Netlify Blobs, Cloudflare KV, Upstash, Deno KV</p></a>`
  + `<a class="src" href="${BASE}python"><code>python/</code><p>The Python port (alpha), with its own tests</p></a>`
  + `<a class="src" href="${BASE}scripts"><code>scripts/</code><p>The smoke checks that run on Node, Workers, Deno and Bun</p></a>`
  + `<a class="src" href="${BASE}examples"><code>examples/</code><p>A Netlify function, the daily check and a multi-provider setup, all type-checked in CI</p></a>`
  + `<a class="src" href="${BASE}.github/workflows"><code>.github/workflows</code><p>Tests, builds and publishes to npm with provenance on a version tag</p></a>`
  + `<a class="src" href="${BASE}docs/scorecards.md"><code>docs/scorecards.md</code><p>The two JSON formats in full</p></a>`;
const missing = files.filter((f) => !DESC[f]);
if (missing.length) throw new Error(`site/build.mjs has no description for: ${missing.join(', ')}`);

// 5. Write it out.
let commit = 'unknown';
try { commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch { /* not a git checkout */ }
const date = new Date().toISOString().slice(0, 10);
const css = readFileSync(join(here, 'src/style.css'));
const js = readFileSync(join(here, 'src/app.js'));
const theme = readFileSync(join(here, 'src/theme.js'));
const menu = readFileSync(join(here, 'src/menu.js'));
const v = createHash('sha256').update(css).update(js).update(theme).update(menu).digest('hex').slice(0, 10);

const kinds = errors.filter((e) => !e.hidden).length;
const WORD = { 10: 'Ten', 11: 'Eleven', 12: 'Twelve', 13: 'Thirteen', 14: 'Fourteen' };
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const html = readFileSync(join(here, 'src/index.html'), 'utf8')
  .replaceAll('{{v}}', v).replaceAll('{{sitebar}}', siteBar('')).replaceAll('{{ld}}', homeLd).replaceAll('{{footer}}', footHtml(true)).replaceAll('{{provider_strip}}', providerStrip).replaceAll('{{kinds}}', String(kinds)).replaceAll('{{Kinds}}', WORD[kinds] ?? String(kinds)).replaceAll('{{version}}', pkg.version).replaceAll('{{commit}}', commit).replaceAll('{{date}}', date)
  .replace('{{providers}}', providers).replace('{{vet}}', vet).replace('{{filemap}}', filemap)
  .replace('{{data}}', JSON.stringify({ errors }).replace(/</g, '\\u003c'));
writeFileSync(join(out, 'index.html'), html);
copyFileSync(join(here, 'src/style.css'), join(out, 'style.css'));
copyFileSync(join(here, 'src/app.js'), join(out, 'app.js'));
copyFileSync(join(here, 'src/theme.js'), join(out, 'theme.js'));
copyFileSync(join(here, 'src/menu.js'), join(out, 'menu.js'));
cpSync(join(here, 'src/fonts'), join(out, 'fonts'), { recursive: true });
copyFileSync(join(here, 'src/favicon.svg'), join(out, 'favicon.svg'));
copyFileSync(join(here, 'src/runs-on.js'), join(out, 'runs-on.js'));
copyFileSync(join(here, 'src/og-card.png'), join(out, 'og-card.png'));
cpSync(join(here, 'src/logos'), join(out, 'logos'), { recursive: true, filter: (f) => !f.endsWith('README.md') });
// connect-src lists exactly the origins of the live summaries named in runs-on.json (the home page's weather reads KeyStone's too).
const connectOrigins = [...new Set([...RUNS_ON.map((r) => r.weather).filter(Boolean), 'https://keystone.extrafemi.com/api/ai-weather'].map((u) => new URL(u).origin))];
writeFileSync(join(out, '_headers'), readFileSync(join(here, 'src/_headers'), 'utf8').replace(/connect-src [^;]*;/, `connect-src ${connectOrigins.join(' ')};`));
copyFileSync(join(here, 'src/robots.txt'), join(out, 'robots.txt'));

// 6. Documentation pages, built from the repository's own markdown, so they cannot drift from it.
const GH = 'https://github.com/obasaolorunfemi-ai/lodestone/blob/main/';
const DOCS = [
  { path: 'docs/stores', file: 'docs/stores.md', title: 'Stores', desc: 'Where Lodestone keeps the catalogue, the circuit breaker and counters: Netlify Blobs, Cloudflare KV, Upstash and Deno KV adapters.' },
  { path: 'docs/protecting-your-budget', file: 'docs/protecting-your-budget.md', title: 'Protecting your budget on a public tool', desc: 'Per-caller allowances, a spend limit that holds under a burst, and what is exact and what is approximate.' },
  { path: 'docs/runtimes', file: 'docs/runtimes.md', title: 'Runtimes', desc: 'Node, Cloudflare Workers, Deno and Bun: how each is checked and what that does and does not show.' },
  { path: 'docs/python', file: 'python/README.md', title: 'Lodestone for Python', desc: 'Lodestone for Python: failover, a time budget, spend limits and plain-language errors with no dependencies. An alpha port; what it lacks is listed.' },
  { path: 'docs/scorecards', file: 'docs/scorecards.md', title: 'Scorecards', desc: 'The two JSON formats that let an evaluator and Lodestone feed each other.' },
  { path: 'security', file: 'SECURITY.md', title: 'Security', desc: 'How to report a problem, what the package does for supply-chain safety, and exactly what is and is not checked.' },
  { path: 'changelog', file: 'CHANGELOG.md', title: 'Changelog', desc: 'Every Lodestone version and what changed in it, with the changes that could break your code marked clearly.' },
];
const byFile = new Map(DOCS.map((d) => [d.file, d]));
const slug = (t) => t.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9 -]/g, '').trim().replace(/ +/g, '-');

/** A small markdown renderer for the subset these files use: headings, paragraphs, lists, tables, fenced code, quotes, and inline code, bold, italic, links. */
function md(src, fromFile) {
  const dir = dirname(fromFile);
  const href = (h) => {
    if (/^(https?:|mailto:|#|\/)/.test(h)) return h;
    const [path, hash] = h.split('#');
    const target = join(dir, path).replace(/^\.\//, '');
    const doc = byFile.get(target);
    return (doc ? `/${doc.path}/` : GH + target) + (hash ? '#' + hash : '');
  };
  const inline = (t) => {
    const codes = [];
    let x = esc(t).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    x = x.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, h) => `<a href="${esc(href(h.replace(/&amp;/g, '&')))}">${text}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    return x.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  };
  const lines = src.replace(/\r/g, '').split('\n');
  const out = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (l.startsWith('```')) { const code = []; i++; while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]); i++; out.push(`<pre${code.length <= 3 ? ' class="wrap"' : ''}><code>${esc(code.join('\n'))}</code></pre>`); continue; }
    const h = /^(#{1,4}) (.*)$/.exec(l);
    if (h) { const n = h[1].length; out.push(`<h${n} id="${slug(h[2])}">${inline(h[2])}</h${n}>`); i++; continue; }
    if (l.startsWith('|') && /^\|[\s:|-]+\|$/.test(lines[i + 1] ?? '')) {
      const cells = (r) => r.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
      const head = cells(l); i += 2; const body = [];
      while (i < lines.length && lines[i].startsWith('|')) body.push(cells(lines[i++]));
      out.push(`<div class="tablewrap"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^(- |\d+\. )/.test(l)) {
      const ordered = /^\d+\. /.test(l); const items = [];
      while (i < lines.length && (/^(- |\d+\. )/.test(lines[i]) || (/^ {2,}\S/.test(lines[i]) && items.length))) {
        if (/^(- |\d+\. )/.test(lines[i])) items.push(lines[i++].replace(/^(- |\d+\. )/, '')); else items[items.length - 1] += ' ' + lines[i++].trim();
      }
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    if (l.startsWith('> ')) { const q = []; while (i < lines.length && lines[i].startsWith('> ')) q.push(lines[i++].slice(2)); out.push(`<blockquote>${inline(q.join(' '))}</blockquote>`); continue; }
    const para = []; while (i < lines.length && lines[i].trim() && !/^(```|#{1,4} |\||- |\d+\. |> )/.test(lines[i])) para.push(lines[i++]);
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return out.join('\n');
}

const css1 = `<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/fonts/fonts.css"><link rel="stylesheet" href="/style.css?v=${v}"><script src="/theme.js?v=${v}"></script><script src="/menu.js?v=${v}" defer></script>`;
/** What a search result shows for each page: more specific than the page's name. */
const SEO_TITLE = {
  docs: 'Lodestone docs: stores, budgets, runtimes, Python',
  'docs/stores': 'Lodestone stores: Netlify Blobs, Cloudflare KV, Upstash',
  'docs/protecting-your-budget': 'Protecting your AI budget on a public tool · Lodestone',
  'docs/runtimes': 'Lodestone runtimes: Node, Workers, Deno and Bun',
  'docs/python': 'Lodestone for Python: AI failover port (alpha)',
  'docs/scorecards': 'Scorecards: pick AI models by measured quality · Lodestone',
  paper: 'Lodestone technical paper: AI calls on unreliable free models',
  security: 'Lodestone security: reporting and supply chain',
  changelog: 'Lodestone changelog: every version and breaking change',
  providers: 'AI providers Lodestone supports, and how far each was checked',
  'model-lists': 'Model lists that keep themselves alive · Lodestone',
  'when-everything-fails': 'When every AI model fails: plain-language errors · Lodestone',
  limits: 'What Lodestone does not do yet: honest limits',
  'getting-smarter': 'Getting smarter: scorecards choose the model order · Lodestone',
  'using-it': 'Using Lodestone: one setup, task-named AI calls',
  'where-it-runs': 'Where Lodestone runs: Netlify, Workers, Vercel, Render',
  'runs-on-lodestone': 'Tools that run on Lodestone: KeyStone, TouchStone, Inkstone, Fieldstone, Whetstone',
  'code-map': 'Lodestone code map: where each piece lives',
};
const page = ({ path, title, desc, body, crumbs = true, crumb = '<a href="/docs/">Docs</a>', cls = '', wide = false, scripts = '', side = '', stacked = false }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(SEO_TITLE[path] ?? `${title} · Lodestone`)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}/${path}${path ? '/' : ''}">
<meta name="robots" content="index,follow,max-image-preview:large"><meta property="og:type" content="article"><meta property="og:site_name" content="Lodestone"><meta property="og:title" content="${esc(SEO_TITLE[path] ?? `${title} · Lodestone`)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}/${path}/"><meta property="og:image" content="${SITE}/og-card.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Lodestone: 1 in 15 free-model attempts gave a usable answer. Reliable AI calls for tools, running serverless."><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(SEO_TITLE[path] ?? `${title} · Lodestone`)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${SITE}/og-card.png">${ldPage(path, title, desc)}
<meta name="theme-color" content="#faf9f5" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#141413" media="(prefers-color-scheme: dark)">
${css1}${scripts}</head>
<body><a class="skip" href="#main">Skip to content</a>
<header class="sitebar">${siteBar(path)}</header>
<main id="main" class="doc${cls ? ' ' + cls : ''}${wide ? ' wide' : ''}${stacked ? ' stacked' : ''}${side ? ' docs' : ''}">${side ? `<aside class="docs-side">${side}</aside><div class="docs-body">` : ''}${crumbs ? `<p class="crumbs tag">${crumb}</p>` : ''}
${body}${side ? '</div>' : ''}
</main>
${footHtml(false)}
</body></html>
`;

const lastmod = (file) => { try { return execSync(`git log -1 --format=%cs -- "${file}"`, { cwd: root }).toString().trim() || date; } catch { return date; } };
const pages = [{ loc: '/', lastmod: date }];
for (const d of DOCS) {
  const dest = join(out, d.path);
  mkdirSync(dest, { recursive: true });
  let body = md(readFileSync(join(root, d.file), 'utf8'), d.file);
  if (!/^<h1/.test(body)) body = `<h1>${esc(d.title)}</h1>\n` + body;
  const heads = [...body.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/g)].map(([, id, t]) => [id, t.replace(/<[^>]+>/g, '')]);
  const tocLinks = heads.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('');
  const docsNav = `<nav class="docs-nav" aria-label="Docs"><span class="tag">Docs</span><a href="/docs/">All docs</a>${DOCS.map((x) => `<a href="/${x.path}/"${x.path === d.path ? ' aria-current="page"' : ''}>${esc(x.title)}</a>`).join('')}</nav>`;
  const side = docsNav + (heads.length ? `<nav class="toc-d" aria-label="On this page"><span class="tag">On this page</span>${tocLinks}</nav><details class="toc-m"><summary>On this page</summary>${tocLinks}</details>` : '');
  writeFileSync(join(dest, 'index.html'), page({ path: d.path, title: d.title, desc: d.desc, body, side }));
  pages.push({ loc: `/${d.path}/`, lastmod: lastmod(d.file) });
}
// The technical paper: its own page, not a doc, so it has no Docs sidebar. Authors, affiliation and date are read from the paper itself.
{
  const file = 'docs/technical-paper.md';
  const src = readFileSync(join(root, file), 'utf8').replace(/\r/g, '');
  const title = src.match(/^# (.*)$/m)[1];
  const authors = src.match(/^\*\*Authors:\*\* (.*)$/m)[1].split(';').map((a) => a.trim());
  const affil = src.match(/^\*\*Affiliation:\*\* (.*)$/m)[1];
  const desc = `Technical report by ${authors.join(' and ')} (${affil}): how Lodestone keeps AI calls working on unreliable free models inside a serverless time limit, with its security analysis, evaluation and limits.`;
  const status = src.match(/^\*(.*)\*$/m)[1];
  const [main, refs] = src.replace(/^# .*$/m, '').replace(/^\*\*(Authors|Affiliation):\*\*.*$/mg, '').replace(/^\*.*\*$/m, '').split('\n## References\n');
  const inline = (t) => md(t, file).replace(/^<p>|<\/p>$/g, '');
  const body = `<h1>${esc(title)}</h1><p class="authors">${esc(authors.join('; '))}</p><p class="affil">${esc(affil)}</p><p class="lede">${inline(status)}</p>${md(main, file)}<section class="refs"><h2 id="references">References</h2>${md(refs, file)}</section>`;
  const heads = [...body.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/g)].map(([, id, t]) => [id, t.replace(/<[^>]+>/g, '')]);
  const tocLinks = heads.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('');
  const side = `<nav class="toc-d" aria-label="On this page"><span class="tag">On this page</span>${tocLinks}</nav><details class="toc-m"><summary>On this page</summary>${tocLinks}</details>`;
  const ld = ldJson({ '@context': 'https://schema.org', '@type': 'ScholarlyArticle', headline: title, author: authors.map((name) => ({ '@type': 'Person', name, affiliation: { '@type': 'Organization', name: affil } })), datePublished: '2026-11', inLanguage: 'en', license: 'https://opensource.org/license/mit', url: `${SITE}/paper/`, about: 'Lodestone', isPartOf: { '@id': `${SITE}/#site` } });
  mkdirSync(join(out, 'paper'), { recursive: true });
  writeFileSync(join(out, 'paper/index.html'), page({ path: 'paper', title: 'Technical paper', desc, body, side, crumb: 'Technical paper', cls: 'paper', scripts: ld }));
  pages.push({ loc: '/paper/', lastmod: lastmod(file) });
}
mkdirSync(join(out, 'docs'), { recursive: true });
const docCard = (href, title, desc, ext = false) => `<li><a href="${href}"${ext ? ' rel="noopener"' : ''}><b>${esc(title)}</b><span>${esc(desc)}</span><i class="go">${ext ? 'Open on GitHub' : 'Read'} <u aria-hidden="true">→</u></i></a></li>`;
const byPath = (paths) => paths.map((x) => DOCS.find((d) => d.path === x)).filter(Boolean).map((d) => docCard(`/${d.path}/`, d.title, d.desc)).join('');
writeFileSync(join(out, 'docs/index.html'), page({ path: 'docs', title: 'Docs', desc: 'Documentation for Lodestone: stores, protecting your budget, runtimes, the Python port, scorecards, security and the changelog.', crumbs: false, wide: true, stacked: true,
  body: `<h1>Docs</h1><p class="lead">The details behind the walkthrough, written once in the repository and shown here, so these pages cannot drift from the code. New here? <a href="/using-it/">Start with what a tool writes</a>.</p>
<div class="install-row"><div><span class="tag">TypeScript</span><code class="install-code">npm install @extrafemi-ai/lodestone</code></div><div><span class="tag">Python (alpha)</span><code class="install-code">pip install "git+https://github.com/obasaolorunfemi-ai/lodestone#subdirectory=python"</code></div></div>
<h2>Guides</h2><ul class="doc-grid">${byPath(['docs/stores', 'docs/protecting-your-budget', 'docs/runtimes', 'docs/scorecards'])}</ul>
<h2>Languages</h2><ul class="doc-grid">${byPath(['docs/python'])}${docCard(GH + 'README.md', 'README', 'The full reference for the TypeScript library: every option, with examples.', true)}</ul>
<h2>The project</h2><ul class="doc-grid">${byPath(['security', 'changelog'])}</ul>` }));
pages.splice(1, 0, { loc: '/docs/', lastmod: date });

// 6b. Pages that used to be sections of the home page, and the platforms page.
const providersCap = 'A "model list read" means Lodestone\'s reader was run against the service\'s real list and parsed it correctly. A chat call has been seen to answer only on Groq (and on OpenRouter, in production); the others are tested against fakes of the documented request, not against the service itself. A live check on 28 October 2026 is how the withdrawn Groq model and the non-chat entries in its list were found, which is why those are in the notes. Requesty and LLM API have no free models; they add redundancy on the paid path. Free redundancy comes from providers with free tiers, such as Groq and Cerebras.';

const failList = errors.filter((e) => !e.hidden).map((e) => `<details><summary><code>${esc(e.kind)}</code><span>${esc(e.what)}</span></summary><p class="say">“${esc(e.say)}”</p></details>`).join('');
const host = (u) => u.replace(/^https:\/\//, '').replace(/\/$/, '');
/** One row of the table of tools. The last-7-days cell is filled in by runs-on.js for the tools that publish counts. */
const runRow = (r) => `<tr><th scope="row" data-label="App"><span class="app">${r.logo ? `<img class="logo-img" src="/logos/${esc(r.logo)}" alt="" width="28" height="28">` : ''}<a href="${esc(r.url)}">${esc(r.name)}</a></span></th><td data-label="${r.kind === 'runs' ? 'What Lodestone does there' : 'What it does'}">${esc(r.does)}</td>${r.kind === 'runs' ? '' : `<td data-label="What it feeds Lodestone">${esc(r.runsOn)}</td>`}${r.kind === 'runs' ? `<td class="live" data-label="Last 7 days"${r.weather ? ` data-weather="${esc(r.weather)}" data-name="${esc(r.name)}" data-compact="true"><p class="live-note">Reading the live counts…</p>` : `><p class="live-note">No public counts</p>`}</td>` : ''}<td data-label="Link"><a href="${esc(r.url)}">${esc(host(r.url))}</a></td></tr>`;
const runTable = (kind, cols) => `<div class="tablewrap runs-table"><table><thead><tr>${cols.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${RUNS_ON.filter((r) => r.kind === kind).map(runRow).join('')}</tbody></table></div>`;
const extras = [
  { path: 'providers', title: 'Providers', desc: 'Every fallback provider Lodestone has a preset for, and exactly how far each has been checked.', wide: true,
    body: `<h1>Providers</h1><p class="lead">Any service that speaks OpenAI's chat API works through <code>openaiCompatible()</code>, and presets exist for the ones Lodestone has been checked against. Here is exactly how far each check went.</p><div class="tablewrap"><table><thead><tr><th>Preset</th><th>Service</th><th>What was checked</th></tr></thead><tbody>${providers}</tbody></table></div><p class="cap">${esc(providersCap)}</p><p class="cap">Checking a provider yourself: <code>node scripts/live-check.mjs</code> in the repository calls each one once with keys from your environment and prints what happened, without printing a key.</p>` },
  { path: 'model-lists', title: 'Model lists', desc: 'How Lodestone keeps a provider\'s model list alive, short and safe: gone models drop out, a pool of eight with three tried, and a trust policy.', wide: true,
    body: `<h1>Lists that keep themselves alive</h1><p class="lead">A model list that nobody edits goes stale; one that fills itself can grow until it is slow, or admit something you would not choose. Lodestone does the first and bounds the second.</p>
<div class="three">
<div class="card"><span class="tag">Alive</span><h3>Outdated models drop out</h3><p>A daily <code>checkModels()</code> saves each provider's catalogue. A model it no longer lists is dropped. One with an expiry date within a week is left out (OpenRouter publishes the date; 14 models carried one the day this was written). One failing right now is skipped by the breaker.</p></div>
<div class="card"><span class="tag">Short</span><h3>A pool of 8, three tried</h3><p>The ranked pool lives in the background. Models that are down are filtered out, and a request tries at most three. When one fails, the next best takes its place for later requests, so adding models adds choice, not delay.</p></div>
<div class="card"><span class="tag">Safe</span><h3>Trust is checked, not assumed</h3><p>A discovered model must come from a trusted lab. You can block labs or models, refuse any a provider says is trained on or keeps prompts too long, and mark a single call <code>private</code>.</p></div>
</div>
<div class="pool" aria-label="Example pool"><span class="down">gemma-4-26b (429)</span><span class="down">nemotron-lightning (hung)</span><span class="live">nemotron-ultra</span><span class="live">gemma-4-31b</span><span class="live">qwen3.5-flash</span><span>mistral-small</span><span>deepseek-v4</span><span>phi-5-mini</span></div>
<p class="cap">Illustrative: a pool of eight. The two that are down are skipped; the next three live ones are tried.</p>
<h2>What the trust policy decides</h2>
<div class="tablewrap"><table><thead><tr><th>Model found by discovery</th><th>Default policy</th><th>Strict: no training, prompts kept ≤ 30 days</th></tr></thead><tbody>${vet}</tbody></table></div>
<p class="cap">Verdicts are computed by the library's own <code>vet()</code> as this page is built, on rows shaped like real lists. On 28 Oct 2026, of Requesty's 807 chat models, 205 came from a lab not on the default list and 9 were marked as trained on. LLM API publishes nothing about what happens to prompts, so under a strict policy none of its models can be <em>discovered</em>; models you name yourself still work.</p>
<p class="cap"><b>What this is not.</b> There is no vulnerability database for hosted AI models, so Lodestone does not claim to scan one. It checks what providers actually publish, and enforces your rules on it. Those facts are self-reported by providers. <a href="/security/">The security page</a> lists exactly what is and is not checked.</p>` },
  { path: 'when-everything-fails', title: 'When everything fails', desc: 'The kinds of failure Lodestone reports, and the plain-language sentence explain() gives a person for each.', wide: true,
    body: `<h1>${WORD[kinds] ?? kinds} kinds of failure, each with its own advice</h1><p class="lead"><code>complete()</code> and <code>json()</code> throw a <code>LodestoneError</code> with one of these <code>kind</code> values. Open one to read the sentence <code>explain(err, { product: 'MyApp', settingsHint: 'in Settings' })</code> gives a person.</p><div class="fail-list">${failList}</div><p class="cap">The sentences are the library's own: this page calls <code>explain()</code> for each kind when it is built, so they cannot drift from the code.</p>` },
  { path: 'limits', title: 'Honest limits', desc: 'What Lodestone does not do yet: streaming, tool calling, embeddings and speech, and what is missing from the alpha Python port.', wide: true,
    body: `<h1>What it does not do yet</h1><p class="lead">Lodestone is for one-shot text and JSON calls today. These are the gaps, stated plainly.</p>
<div class="three">
<div class="card"><h3>Streaming</h3><p><code>complete()</code> and <code>json()</code> wait for the whole answer. Streaming needs a rule for a model that fails halfway; the likely one is to fail over only before the first token.</p></div>
<div class="card"><h3>Tool calling, embeddings, speech</h3><p>Lodestone is for one-shot text and JSON calls today. It does not let a model call functions, and it has no tier for embeddings or speech.</p></div>
<div class="card"><h3>The Python port is alpha</h3><p>It can't read provider model lists other than OpenRouter's, so Requesty's price, lab and data-policy details and <code>discover</code> are TypeScript-only, and a private call uses a fallback only if you vouch for it. A hung request is cut off at its slice and the next model is tried, but its thread only ends at its socket timeout. Images, streaming, tool calling and scorecards do not exist in Python. It has been tested against a local HTTP server and fake providers, and has made live calls to Groq and OpenRouter, which both answered; Requesty was refused for lack of credit and no other provider has been tried live from Python, which is the main reason it is alpha. <a href="/docs/python/">Details</a>.</p></div>
</div>
<p class="cap">Also worth knowing: only Groq and OpenRouter have been seen to answer a live call, so every other provider is checked against fakes. <a href="/providers/">The Providers page</a> says exactly how far each check went, and <a href="/where-it-runs/">Where it runs</a> says what has been deployed where.</p>` },
  { path: 'runs-on-lodestone', title: 'Runs on Lodestone', desc: 'The tools that call AI models through Lodestone, and the evaluators that feed it scorecards.', wide: true, scripts: '<script src="/runs-on.js?v=' + v + '" defer></script>',
    body: `<h1>Runs on Lodestone</h1><p class="lead">The tools that use Lodestone, and the evaluators that feed it. This page is read from one file in the repository, so it grows as more tools join.</p>
<h2>Runs on Lodestone</h2>${runTable('runs', ['App', 'What Lodestone does there', 'Last 7 days', 'Link'])}
<p class="cap">Counts are read live from each tool's own public summary. A tool that does not publish one says so, and no figure is made up for it.</p>
<h2>Feeds scorecards to Lodestone</h2>${runTable('feeds', ['App', 'What it does', 'What it feeds Lodestone', 'Link'])}
<h2>Add yours</h2><p>Using Lodestone? <a href="https://github.com/obasaolorunfemi-ai/lodestone/issues/new">Open an issue</a> with the name, the address and what it uses Lodestone for, or send a pull request that adds a line to <code>site/src/runs-on.json</code>. Tools are added by hand, after checking that they really use it.</p>
<p>To get a live line like KeyStone's, publish a small public summary of your attempts: for each model, how many were tried, how many answered, how many timed out and how long the answers took. Counts and times only, never a prompt or an answer, with <code>Access-Control-Allow-Origin</code> set to this site. <a href="https://github.com/obasaolorunfemi-ai/lodestone/blob/main/docs/protecting-your-budget.md">KeyStone's is a good model to copy</a>. Lodestone itself never reports where it runs: it makes no network calls except to the providers you configure.</p>` },
  { path: 'getting-smarter', title: 'Getting smarter over time', desc: 'Scorecards: how an evaluator and Lodestone feed each other, and let measured quality choose the order models are tried in.', wide: true,
    body: `<h1>Scorecards: let measurements choose the order</h1><p class="lead">Two small JSON formats let an evaluator and Lodestone feed each other without sharing code. <a href="https://naija-eval.extrafemi.com">Naija Eval</a>, which measures translation and speech quality for Hausa, Igbo and Yoruba, is the first to use them. Its scores are translation quality, so they help tasks in those languages, not every task.</p>
<div class="loop">
    <div class="node"><h3>Evaluator (Naija Eval)</h3><p>Measures answer quality, such as chrF++ for English→Yoruba, per model.</p></div>
    <div class="arrows" aria-hidden="true"><div class="r">model-scorecard/1 →</div><div class="l">← model-candidates/1</div><div class="l">← live reliability</div></div>
    <div class="node"><h3>Lodestone (in your tool)</h3><p>Tries the best-measured models first for tasks you name, lists the models it can call, and records its own success rates and speeds.</p></div>
  </div>
  <ul class="method">
    <li>A scorecard only changes the <i>order</i> models are tried in. Nothing is added or dropped.</li>
    <li>Scores from fewer than 30 items, or over a year old, are ignored.</li>
    <li>Unmeasured models keep their slot, so a good unmeasured model is never pushed down.</li>
    <li>An explicit <code>route</code> is never reordered.</li>
    <li>If the scorecard fetch fails or takes over 1.5 s, the order is left alone.</li>
    <li>Live stats keep the last 200 attempts per model and never see prompts or answers.</li>
  </ul>` },
  { path: 'using-it', title: 'Using it', desc: 'What a tool writes with Lodestone: one setup, then task-named calls, with the stores, runtimes and Python port it can use.', wide: true,
    body: `<h1>What a tool writes</h1><p class="lead">Set it up once and share the store. Each call names a task, not a model; Lodestone picks the order, the time slices and the fallbacks.</p>
<div class="two">
<pre class="snip"><span class="c">// set up once, and share the store</span>
const ai = createLodestone({
  openrouter: { apiKey: OPENROUTER_KEY,
    allowPaid: true, paidFirst: true,
    paidModels: ['anthropic/claude-haiku-5.5'],
    reasoning: (m) => m.startsWith('anthropic/')
      ? { enabled: false } : { effort: 'low', exclude: true } },
  fallbacks: [
    { provider: requesty(), apiKey: REQUESTY_KEY,
      models: ['bedrock/claude-haiku-5-5'],
      discover: { fill: { maxPromptUsdPerMTok: 1,
                          maxCompletionUsdPerMTok: 5 } } },
    { provider: groq(), apiKey: GROQ_KEY,
      models: ['openai/gpt-oss-20b'], free: true },
  ],
  store, health: createHealth({ store }),
  spend: createSpendLimit({ store, dailyUsd: 2 }),
  rateLimit: { limiter: createRateLimiter({ store, max: 20 }),
               whenOver: 'free-only' },
  trust: { requireNoTraining: true },
});

<span class="c">// each call names a task, not a model</span>
try {
  const { data } = await ai.json({
    prompt, validate: isJob, signal: req.signal,
    caller: userId, private: true });   <span class="c">// a CV: do not keep or train on it</span>
} catch (err) {
  return explain(err, { product: 'MyApp' });
}</pre>
    <ol class="steps">
      <li><b>Tiers, not model ids.</b> A task maps to <code>fast</code>, <code>strong</code> or <code>vision</code> (picked automatically when a message has an image). Or pass a fixed <code>route</code> to name provider, model and key yourself.</li>
      <li><b>Customer keys stay separate.</b> A caller's own key replaces yours and unlocks the paid model, but your fallback providers and your spend ledger are never touched by that call.</li>
      <li><b>One person cannot empty the budget.</b> Name the <code>caller</code> and each one gets their own allowance (stored as a hash). Over it, they are refused or served from free models only. The spend limit takes a hold per attempt, so a burst cannot overshoot it. <a href="/docs/protecting-your-budget/">How, and what is approximate</a>.</li>
      <li><b>Daily upkeep.</b> <code>checkModels()</code> refreshes every provider's catalogue and reports what has gone or is retiring. <code>cacheKey</code> and <code>peek()</code> reuse answers for repeatable tasks.</li>
      <li><b>Cancelling.</b> Pass a <code>signal</code>; when the person leaves, the call and every model after it stop.</li>
      <li><b>Private by design.</b> <code>onAttempt</code> reports provider, model, outcome and timing only. Prompts and answers are never logged, and a <code>private</code> call is never cached.</li>
    </ol>
    <div class="three">
      <a class="card" href="/docs/stores/"><span class="tag">Shared state</span><h3>Stores for where you deploy</h3><p>Netlify Blobs, Cloudflare KV, Upstash (and Vercel KV) and Deno KV adapters, so the circuit breaker and rate limits are shared between functions.</p></a>
      <a class="card" href="/docs/runtimes/"><span class="tag">Checked, not assumed</span><h3>Node, Workers, Deno, Bun</h3><p>The same smoke checks run on all four in CI, Workers without the Node compatibility flag.</p></a>
      <a class="card" href="/docs/python/"><span class="tag">Alpha</span><h3>A Python port</h3><p>Failover, time budget, breaker, spend holds, per-caller limits and <code>explain()</code>, with the standard library only. What it lacks is listed.</p></a>
    </div>
  </div>` },
  { path: 'code-map', title: 'Code map', desc: 'Where each piece of Lodestone lives in src/, generated from the repository.', wide: true, stacked: true,
    body: `<h1>Code map</h1><p class="lead">Where each piece lives in <code>src/</code>.</p><p class="legend-line"><span class="chip ok">+tests</span> has its own test file. The others are covered by a shared test file or by the call-path tests. Generated from the repository when the site is built.</p><div class="map">${filemap}</div>` },
  { path: 'where-it-runs', title: 'Where it runs', desc: 'Netlify, Cloudflare Workers, Base44, Vercel and Render: which run Lodestone in production, which are checked in CI, and which are not tested yet.', wide: true,
    body: `<h1>Where it runs</h1><p class="lead">Lodestone uses only <code>fetch</code>, <code>AbortSignal</code> and <code>URL</code>, so it runs wherever your function does. This page says, for each platform, how much of that has been seen and not just assumed.</p>
<div class="legend-chips"><span><span class="chip ok">In production</span> a real app runs on it</span><span><span class="chip info">Runtime tested</span> the same checks run on that platform's runtime in CI, but nothing of ours is deployed there</span></div>
<div class="platforms">
<div class="plat prod"><div class="plat-head">${logo('netlify', 'Netlify')}<h2>Netlify</h2></div><span class="chip ok">In production</span><p>KeyStone calls AI models through Lodestone from Netlify Functions, with the 30 second function limit and a 24 second time budget.</p><p class="store">Shared state: <code>netlifyBlobsStore</code></p></div>
<div class="plat"><div class="plat-head">${logo('cloudflareworkers', 'Cloudflare Workers')}<h2>Cloudflare Workers</h2></div><span class="chip info">Runtime tested</span><p>The checks run inside Cloudflare's own Workers runtime (called <code>workerd</code>), with no Node compatibility flag, on every change. Not deployed to a live Worker yet.</p><p class="store">Shared state: <code>cloudflareKvStore</code> for the catalogue and cached answers; Upstash for counters</p></div>
<div class="plat"><div class="plat-head"><img class="logo logo-img" src="/logos/base44.png" alt="" width="28" height="28"><h2>Base44</h2></div><span class="chip info">Runtime tested</span><p>Base44 says <a href="https://docs.base44.com/developers/backend/resources/backend-functions/overview">its backend functions run on Deno</a>, and the checks run on Deno. Not deployed on Base44 yet. Import it with the <code>npm:</code> prefix.</p><p class="store">Shared state: <code>upstashStore</code> over HTTP, or memory</p></div>
<div class="plat"><div class="plat-head">${logo('vercel', 'Vercel')}<h2>Vercel</h2></div><span class="chip info">Runtime tested</span><p>Vercel's Node.js functions run the same code the checks run on Node 20, 22 and 24. Not deployed on Vercel yet, and its Edge runtime has not been checked separately.</p><p class="store">Shared state: <code>upstashStore</code> over HTTP, or memory</p></div>
<div class="plat"><div class="plat-head">${logo('render', 'Render')}<h2>Render</h2></div><span class="chip info">Runtime tested</span><p>A Render web service is a Node server, covered by the Node checks. Not deployed on Render yet. A server has no function time limit, but the time budget still protects the person who is waiting.</p><p class="store">Shared state: <code>upstashStore</code>, or memory on a single instance</p></div>
</div>
<h2>Runtimes checked on every change</h2>
<div class="runtimes-row"><span>Node 20</span><span>Node 22</span><span>Node 24</span><span>Cloudflare Workers (workerd)</span><span>Deno</span><span>Bun</span><span>Python 3.10, 3.12, 3.13 (alpha port: live calls to Groq and OpenRouter answered; everything else tested against fakes)</span></div>
<p class="cap logo-note">Logos are from the <a href="https://simpleicons.org">Simple Icons</a> set (CC0) where it has them, and otherwise each company's own mark from its site. They belong to their owners and are here to say where Lodestone runs, not to imply endorsement.</p>
<p class="cap">"Runtime tested" is a claim about the runtime, not the platform: a platform can add limits of its own, such as a smaller time limit or no writable disk. It moves to "In production" only when something real is deployed there.</p>
<p class="cap">Deployed it somewhere not listed, or on one of these? <a href="https://github.com/obasaolorunfemi-ai/lodestone/issues/new">Tell us in an issue</a>. More detail: <a href="/docs/runtimes/">Runtimes</a>, <a href="/docs/stores/">Stores</a>, <a href="/docs/python/">the Python port</a>.</p>` },
];
for (const x of extras) {
  mkdirSync(join(out, x.path), { recursive: true });
  writeFileSync(join(out, x.path, 'index.html'), page({ path: x.path, title: x.title, desc: x.desc, body: x.body, crumbs: false, wide: x.wide, scripts: x.scripts, stacked: x.stacked }));
  pages.push({ loc: `/${x.path}/`, lastmod: date });
}
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map((p) => `<url><loc>${SITE}${p.loc}</loc><lastmod>${p.lastmod}</lastmod></url>`).join('')}<url><loc>${SITE}/models/</loc></url></urlset>\n`);

// 7. Files for machines: security.txt (RFC 9116), and llms.txt / llms-full.txt for AI assistants that read the site.
mkdirSync(join(out, '.well-known'), { recursive: true });
const expires = new Date(Date.now() + 330 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
writeFileSync(join(out, '.well-known/security.txt'), `Contact: https://github.com/obasaolorunfemi-ai/lodestone/security/advisories/new
Expires: ${expires}
Preferred-Languages: en
Canonical: ${SITE}/.well-known/security.txt
Policy: ${SITE}/security/
`);
const summary = 'Lodestone is a small library (TypeScript, with an alpha Python port) that sits between a tool and AI models. When a model is withdrawn, slow, rate-limited or down it moves to the next one, stays inside a time limit, spends only what you allow, limits each caller, and if everything fails explains the failure in plain words. No dependencies; runs on Node, Cloudflare Workers, Deno and Bun. MIT.';
writeFileSync(join(out, 'llms.txt'), `# Lodestone

> ${summary}

## Start here

- [Home](${SITE}/): an interactive walkthrough with a simulator, measurements and the failure messages
- [README](${GH}README.md): the full reference for the TypeScript library
- [Python port](${SITE}/docs/python/): the alpha Python package and what it lacks
- [Providers](${SITE}/providers/): every fallback provider and how far each was checked
- [Model lists](${SITE}/model-lists/): how a model list drops what is gone, stays short and admits only trusted models
- [Where it runs](${SITE}/where-it-runs/): Netlify, Cloudflare Workers, Base44, Vercel and Render, and what has been verified on each
- [Code map](${SITE}/code-map/): where each piece lives in src/
- [Free Model Index](${SITE}/models/): which free models on OpenRouter answer reliably, tested three times a day

## Docs

${DOCS.filter((d) => d.path.startsWith('docs/')).map((d) => `- [${d.title}](${SITE}/${d.path}/): ${d.desc}`).join('\n')}

## Project

- [Technical paper](${SITE}/paper/): design, security analysis, evaluation and limits, by Obasa Olorunfemi and Precious Olusegun
- [Security](${SITE}/security/): reporting, supply chain, what is and is not checked
- [Changelog](${SITE}/changelog/)
- [Source](https://github.com/obasaolorunfemi-ai/lodestone)
- [npm](https://www.npmjs.com/package/@extrafemi-ai/lodestone)

## Optional

- [Everything in one file](${SITE}/llms-full.txt)
`);
writeFileSync(join(out, 'llms-full.txt'), ['README.md', 'docs/technical-paper.md', ...DOCS.map((d) => d.file)].map((f) => `<!-- ${f} -->\n${readFileSync(join(root, f), 'utf8')}`).join('\n\n---\n\n'));
writeFileSync(join(out, '404.html'), readFileSync(join(here, 'src/404.html'), 'utf8').replaceAll('{{v}}', v).replaceAll('{{sitebar}}', siteBar('404')).replaceAll('{{foot}}', footHtml(false)));
console.log(`site/public: Lodestone ${pkg.version} @ ${commit}, ${kinds} failure kinds, ${pages.length} pages, ${files.length} source files, ${rows.length} trust rows`);
