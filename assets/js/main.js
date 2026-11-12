import './core/mobileimg.js';
import { videoCfg, imgFor } from './core/media.js';
import './core/quality.js';
import { h, svg, prefersReducedMotion } from './core/dom.js';
import { renderBlocks } from './core/registry.js';
import { localize, getLang, setLang, ui } from './core/i18n.js';
import { startEffects, pageReady, beforeNavigate, afterNavigate } from './effects/index.js';

const ROOT = new URL('../../', import.meta.url);      // Projektwurzel (funktioniert auch unter /<repo>/)
const BASE = ROOT.pathname;
const abs = (p) => new URL(p, ROOT).href;

async function getJSON(path) {
  const r = await fetch(abs(path), { cache: 'no-cache' });
  if (!r.ok) throw Object.assign(new Error(`${path}: ${r.status}`), { status: r.status });
  return r.json();
}

const state = { site: null, index: null, raw: null, fx: {}, els: {} };
function applyLang() { state.site = localize(state.raw.site); Object.assign(videoCfg, state.site.video || {}); state.index = localize(state.raw.index); state.fx.site = state.site; state.fx.index = state.index; }
// Vorschau-Modus (z. B. als gehostete Probe-Seite): Seitenwechsel bleiben im Speicher, die Adresszeile wird nicht verändert.
const VIRT = !!window.__VIRTUAL_ROUTER__;
let V = { pathname: location.pathname, hash: '' };
const loc = () => (VIRT ? V : location);
const push = (u) => { if (VIRT) V = { pathname: u.pathname, hash: u.hash }; else history.pushState({}, '', u); };

const MQ = matchMedia('(max-width: 899px)');

/* ---------- Sprachumschalter ---------- */
function langSwitch(cls) {
  const cur = getLang();
  const box = h('div', { class: `lang ${cls}`, role: 'group', 'aria-label': ui('language'), 'data-l': cur }, h('i', { class: 'lang__t', 'aria-hidden': 'true' }));
  ['de', 'en'].forEach((l, i) => {
    if (i) box.append(h('span', { 'aria-hidden': 'true' }, '/'));
    box.append(h('button', { type: 'button', class: 'lang__b', 'data-lang': l, 'aria-pressed': String(cur === l), lang: l, onclick: () => {
      if (l === getLang()) return;
      box.dataset.l = l;                                             // Schieber läuft sofort rüber
      if (MQ.matches) setTimeout(() => switchLang(l), 280); else switchLang(l);
    } }, l.toUpperCase()));
  });
  return box;
}
async function switchLang(l) {
  if (l === getLang()) return;
  const y = scrollY;
  setLang(l); applyLang(); buildShell(); await render();
  window.scrollTo(0, y);
}

/* ---------- Shell ---------- */
function buildShell() {
  const { site } = state;
  const app = document.getElementById('app');

  const burger = h('button', { class: 'burger', type: 'button', 'aria-label': ui('openMenu'), 'aria-expanded': 'false', 'aria-controls': 'menu' },
    svg('<svg viewBox="0 0 38 24" aria-hidden="true"><line x1="0" y1="2" x2="38" y2="2"/><line x1="13" y1="12" x2="38" y2="12"/><line x1="0" y1="22" x2="38" y2="22"/></svg>'));
  const pillLinks = (site.nav || []).map((n) => h('a', { class: 'pill__a', href: n.href, 'data-link': '' }, n.label));
  const ICO = [
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M10.2 9.4l4.6 2.6-4.6 2.6z" fill="currentColor" stroke="none"/></svg>',
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.5 5.5l-3 13"/></svg>',
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l1.9 5.4 5.6 2.1-5.6 2.1L12 18.5l-1.9-5.4L4.5 11l5.6-2.1z"/><path d="M18.5 3.5v3M17 5h3"/></svg>',
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M4 8l8 5.5L20 8"/></svg>'];
  const mnav = h('nav', { class: 'mnav', 'aria-label': ui('main') }, (site.nav || []).map((n, i) => { const a = h('a', { class: 'mnav__a', href: n.href, 'data-link': '' }, h('span', { class: 'mnav__i' }), h('span', { class: 'mnav__l' }, n.label)); a.querySelector('.mnav__i').innerHTML = ICO[i % ICO.length]; return a; }));
  const header = h('header', { class: 'site-header' },
    h('a', { class: 'site-header__logo', href: 'home', 'data-link': '', 'aria-label': `${site.title} – ${ui('home')}` }, site.title),
    h('nav', { class: 'pill', 'aria-label': ui('main') }, pillLinks), mnav, langSwitch('lang--head'));

  const links = (site.nav || []).map((n, i) => h('li', {}, h('a', { class: 'menu__link', href: n.href, 'data-link': '', 'data-scramble': '1', 'data-n': String(i + 1).padStart(2, '0'), style: { '--i': i } }, n.label)));
  const close = h('button', { class: 'menu__close', type: 'button', 'aria-label': ui('closeMenu') },
    svg('<svg viewBox="0 0 30 30" aria-hidden="true"><line x1="2" y1="2" x2="28" y2="28"/><line x1="28" y1="2" x2="2" y2="28"/></svg>'));
  const menu = h('div', { class: 'menu', id: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu', 'aria-hidden': 'true', inert: '' },
    h('span', { class: 'menu__ghost', 'aria-hidden': 'true' }, site.title), close, langSwitch('lang--menu'), h('ul', { class: 'menu__list' }, links),
    h('p', { class: 'menu__meta' }, site.tagline ? h('span', {}, site.tagline) : null, site.location ? h('span', {}, `${site.location.label} · `, h('time', { class: 'menu__time' }, '--:--:--')) : null));

  const main = h('main', { id: 'main', tabindex: '-1' });
  const footer = h('footer', { class: 'site-footer' }, h('p', {}, site.footer || ''), h('p', { class: 'site-footer__legal' }, h('a', { href: 'home#contact', 'data-link': '' }, 'Impressum'), ' · ', h('a', { href: 'datenschutz', 'data-link': '' }, ui('privacy'))), langSwitch('lang--foot'),
    site.effects?.palette === false ? null : h('button', { class: 'kbd-hint', type: 'button', onclick: () => window.dispatchEvent(new CustomEvent('app:palette')) }, ui('pressKey') + ' ', h('kbd', {}, '⌘K'), ' ' + ui('jumpAnywhere')));
  app.replaceChildren(header, menu, main, footer);
  Object.assign(state.els, { header, menu, main, footer, burger, close });
  measureNav(); document.fonts?.ready.then(measureNav);

  const setMenu = (open) => {
    menu.classList.toggle('is-open', open);
    menu.toggleAttribute('inert', !open);
    menu.setAttribute('aria-hidden', String(!open));
    burger.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('is-locked', open);
    state.clock(open);
    if (open) close.focus(); else if (document.activeElement && menu.contains(document.activeElement)) burger.focus();
  };
  state.setMenu = setMenu;
  let clock;
  const timeEl = menu.querySelector('.menu__time');
  const fmt = site.location ? new Intl.DateTimeFormat(getLang() === 'de' ? 'de-DE' : 'en-GB', { timeZone: site.location.tz || 'Europe/Berlin', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : null;
  const tickClock = () => { if (timeEl && fmt) timeEl.textContent = fmt.format(new Date()); };
  state.clock = (on) => { clearInterval(clock); if (on) { tickClock(); clock = setInterval(tickClock, 1000); } };
  burger.addEventListener('click', () => setMenu(true));
  close.addEventListener('click', () => setMenu(false));
  if (!state.escBound) { state.escBound = true; addEventListener('keydown', (e) => { const m = state.els.menu; if (e.key === 'Escape' && m && m.classList.contains('is-open')) state.setMenu(false); }); }
}

let spyMap = null, spyKey = '';
function spy() {
  // Ziele der Menülinks nur einmal ermitteln (nicht bei jedem Scroll neu parsen/suchen)
  const links = [...document.querySelectorAll('.pill__a, .mnav__a')], key = links.length + loc().pathname;
  if (!spyMap || spyKey !== key || spyMap.some(([, el]) => el && !el.isConnected)) {
    spyKey = key;
    spyMap = links.map((a) => { const u = new URL(a.getAttribute('href'), location.href); return [a, u.hash && u.pathname === loc().pathname ? document.getElementById(decodeURIComponent(u.hash.slice(1))) : null]; });
  }
  let cur = null; const lim = innerHeight * .45;
  for (const [a, el] of spyMap) if (el && el.getBoundingClientRect().top < lim) cur = a;
  // Übersichtsseiten (z. B. /videography) markieren ihren Menüpunkt
  if (!cur) { const pg = document.querySelector('.page')?.dataset.page, id = { videography: 'video', design: 'design' }[pg]; if (id) cur = links.find((a) => (a.getAttribute('href') || '').endsWith('#' + id)) || null; if (!cur && pg) cur = links.find((a) => a.getAttribute('href') === pg) || null; }
  const ch = cur && cur.getAttribute('href'); for (const a of links) a.classList.toggle('is-active', !!ch && a.getAttribute('href') === ch);
}
// Beschriftungen des unteren Menüs: genaue Breite messen, damit nichts aus der Pille rutscht
function measureNav() {
  const nav = document.querySelector('.mnav'); if (!nav) return;
  // Schriftgröße der Leiste so wählen, dass alle Wörter in die Bildschirmbreite passen (möglichst groß, nie abgeschnitten)
  nav.style.setProperty('--nfs', '14px');
  const ls = [...nav.querySelectorAll('.mnav__l')], words = ls.reduce((a, l) => a + l.scrollWidth, 0), n = ls.length || 1;
  const need = words + n * 14 * 1.1 + 12, avail = Math.min(innerWidth, 640) - 20;
  nav.style.setProperty('--nfs', Math.max(8.4, Math.min(15, 14 * avail / need)).toFixed(2) + 'px');
  ls.forEach((l) => l.style.setProperty('--w', Math.ceil(l.scrollWidth) + 3 + 'px'));
}
addEventListener('resize', measureNav);

// Handy: Sobald der NOTUA-Flug am Bildschirm "klebt", verwandelt sich die Menü-Pille in die NOTUA-Leiste – und danach wieder zurück.
let flOn = false, morphTok = 0, morphAnim = [];
const flPinned = () => { if (!MQ.matches) return false; const t = document.querySelector('.fl__track'), s = document.querySelector('.fl__stage'); if (!t || !s) return false; const a = t.getBoundingClientRect(), b = s.getBoundingClientRect(); return a.top <= 1 && a.bottom >= b.height - 1 && Number(s.dataset.st || 0) >= 1; }; // NOTUA-Leiste erst ab „Notizen 1“ (nicht schon beim Logo)
async function morph(on) {
  const hd = document.querySelector('.site-header'), nav = document.querySelector('.mnav'), dk = document.querySelector('.fl__dock');
  const tok = ++morphTok; morphAnim.forEach((a) => { try { a.cancel(); } catch { /* weg */ } }); morphAnim = [];
  if (!hd || !nav || !dk || prefersReducedMotion() || !nav.animate) { hd?.classList.toggle('mnav-off', on); document.body.classList.toggle('fl-pinned', on); return; }
  const cs = getComputedStyle(dk), D = 520, ease = 'cubic-bezier(.65,0,.25,1)';
  const kids = [...nav.children];
  if (on) {
    const A = nav.getBoundingClientRect(), B = dk.getBoundingClientRect(), dy = (B.top + B.height / 2) - (A.top + A.height / 2);
    const fromBg = getComputedStyle(nav).backgroundColor, fromR = getComputedStyle(nav).borderRadius;
    morphAnim = [
      nav.animate([{ width: A.width + 'px', height: A.height + 'px', transform: 'translateX(-50%)', borderRadius: fromR, backgroundColor: fromBg }, { width: B.width + 'px', height: B.height + 'px', transform: `translateX(-50%) translateY(${dy}px)`, borderRadius: cs.borderRadius, backgroundColor: cs.backgroundColor }], { duration: D, easing: ease, fill: 'forwards' }),
      ...kids.map((k) => k.animate([{ opacity: 1 }, { opacity: 0 }], { duration: D * .4, easing: 'ease-out', fill: 'forwards' })),
    ];
    await morphAnim[0].finished.catch(() => {}); if (tok !== morphTok) return;
    document.body.classList.add('fl-pinned'); hd.classList.add('mnav-off');
    morphAnim.forEach((a) => a.cancel()); morphAnim = [];
  } else {
    const A = dk.getBoundingClientRect();
    document.body.classList.remove('fl-pinned'); hd.classList.remove('mnav-off');
    const B = nav.getBoundingClientRect(), dy = (A.top + A.height / 2) - (B.top + B.height / 2);
    morphAnim = [
      nav.animate([{ width: A.width + 'px', height: A.height + 'px', transform: `translateX(-50%) translateY(${dy}px)`, borderRadius: cs.borderRadius, backgroundColor: cs.backgroundColor }, { width: B.width + 'px', height: B.height + 'px', transform: 'translateX(-50%)', borderRadius: getComputedStyle(nav).borderRadius, backgroundColor: getComputedStyle(nav).backgroundColor }], { duration: D, easing: ease }),
      ...kids.map((k) => k.animate([{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1 }], { duration: D, easing: 'ease-in' })),
    ];
    await morphAnim[0].finished.catch(() => {}); morphAnim = [];
  }
}
const dock = () => { const hd = document.querySelector('.site-header'); if (!hd) return; hd.classList.toggle('is-docked', scrollY > 70);
  const dark = [...document.querySelectorAll('.kn__stage, .hm__stage.is-dark')].some(e => { const r = e.getBoundingClientRect(); return r.top < 36 && r.bottom > 36; }); hd.classList.toggle('over-dark', dark);
  { const c = document.querySelector('.cx') || document.getElementById('contact'); const r = c && c.getBoundingClientRect(); /* #contact ist nur die schmale Kapitel-Marke – gemessen wird der ganze Kontakt-Abschnitt */ const was = hd.classList.contains('at-contact'); hd.classList.toggle('at-contact', !!r && r.bottom > innerHeight * .25 && r.top < innerHeight * (was ? .62 : .55)); } // Kontakt: der ganze Header (Logo, DE/EN, Menü) verschwindet – mit etwas Spielraum, damit er nicht kurz aufflackert
  const on = flPinned(); if (on !== flOn) { flOn = on; morph(on); } else if (on && !morphAnim.length) { hd.classList.add('mnav-off'); document.body.classList.add('fl-pinned'); } };
addEventListener('tn-dark', () => dock());
let spyQ = false;
let spyT = 0;
addEventListener('scroll', () => { if (spyQ) return; spyQ = true; requestAnimationFrame((now) => { spyQ = false; if (now - spyT < 90) { setTimeout(() => { if (!spyQ) { spyQ = true; requestAnimationFrame(() => { spyQ = false; spyT = performance.now(); spy(); dock(); }); } }, 90); return; } spyT = now; spy(); dock(); }); }, { passive: true });

function markActiveLinks() {
  spy(); dock();
  const here = loc().pathname + loc().hash;
  state.els.menu.querySelectorAll('.menu__link').forEach((a) => {
    const u = new URL(a.getAttribute('href'), location.href);
    a.classList.toggle('is-active', u.pathname + u.hash === here || false);
  });
}

/* ---------- Seiten ---------- */
// Große Bildschirme (z. B. 5K): Inhalte wachsen ab 1600 px Fensterbreite mit (bis 1,6-fach), statt mit viel Rand links/rechts klein in der Mitte zu stehen
{ const wk = () => document.documentElement.style.setProperty('--wk', Math.min(1.6, Math.max(1, innerWidth / 1600)).toFixed(4)); wk(); addEventListener('resize', wk, { passive: true }); }
const routeSlug = () => decodeURIComponent(loc().pathname.slice(BASE.length)).replace(/^\/+|\/+$/g, '');

async function loadPage(slug) {
  for (const dir of ['pages', 'projects']) {
    try { return await getJSON(`content/${dir}/${slug}.json`); } catch (e) { if (e.status !== 404) throw e; }
  }
  return null;
}

// ---------- SEO: Titel, Beschreibung, Vorschaubild, Canonical je Seite ----------
const SEO = {
  de: { home: 'tomnuesser – Videograf & digitaler Künstler in Flensburg', desc: 'Tom Nüßer – Videograf & digitaler Künstler aus Flensburg. Eventvideos, Aftermovies, Social-Media-Reels, Live-Sessions, Design und Websites für Unternehmen, Vereine und Künstler in Flensburg und Schleswig-Holstein.', suffix: 'Videograf Flensburg' },
  en: { home: 'tomnuesser – videographer & digital artist in Flensburg, Germany', desc: 'Tom Nüßer – videographer & digital artist based in Flensburg, Germany. Event films, aftermovies, social media reels, live sessions, design and websites.', suffix: 'videographer Flensburg' },
};
const SITE_URL = 'https://tomnuesser.com/';
const metaTag = (attr, key, val) => { let m = document.head.querySelector(`meta[${attr}="${key}"]`); if (!m) { m = document.createElement('meta'); m.setAttribute(attr, key); document.head.append(m); } m.setAttribute('content', val); };
const linkTag = (rel, href) => { let l = document.head.querySelector(`link[rel="${rel}"]`); if (!l) { l = document.createElement('link'); l.rel = rel; document.head.append(l); } l.href = href; };
// erster längerer Text der Seite als Beschreibung (für Google & Link-Vorschau)
function pageDesc(page) {
  let found = ''; const walk = (o, re) => { if (found || !o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (found) return; if (typeof v === 'string' && re.test(k) && v.trim().length > 60) found = v; else if (typeof v === 'object') walk(v, re); } };
  if (getLang() === 'de') walk(page && page.blocks, /^(text|sideText|description|summary)_de$/); walk(page && page.blocks, /^(text|sideText|description|summary)$/); found = found.replace(/\s+/g, ' ').trim(); return found.length > 158 ? found.slice(0, 155).replace(/\s+\S*$/, '') + ' …' : found;
}
function setMeta(title, page, slug) {
  const L = SEO[getLang()] || SEO.de, home = !slug || slug === 'home';
  document.title = home || !title || title === state.site.title ? L.home : `${title} – tomnuesser, ${L.suffix}`;
  const pr = slug && state.index && state.index.projects && state.index.projects[slug];
  const desc = (!home && ((pr && pr.summary && pr.summary.length > 40 && pr.summary) || pageDesc(page))) || L.desc;
  const url = SITE_URL + (home ? '' : slug), img = pr && pr.image ? SITE_URL + pr.image : SITE_URL + 'assets/icons/icon-512.png';
  metaTag('name', 'description', desc); metaTag('property', 'og:title', document.title); metaTag('property', 'og:description', desc); metaTag('property', 'og:url', url);
  metaTag('property', 'og:image', img); metaTag('name', 'twitter:card', 'summary_large_image'); metaTag('property', 'og:locale', getLang() === 'de' ? 'de_DE' : 'en_US'); linkTag('canonical', url);
}
// Alt-Texte für Bilder ohne Beschreibung (Google-Bildersuche & Barrierefreiheit): Projekt-/Bildtitel, sonst Seitentitel + Ort
function fillAlts(root) {
  const L = SEO[getLang()] || SEO.de, base = (document.title.split(' – ')[0] || 'tomnuesser');
  root.querySelectorAll('img').forEach((im) => {
    if (im.hasAttribute('alt') && im.getAttribute('alt').trim()) return;
    const tile = im.closest('.cc__tile'); if (tile && tile.previousElementSibling) { im.setAttribute('alt', ''); return; }   // Karussell: nur der erste Streifen je Karte beschreibt das Bild
    let lab = im.closest('[aria-label]')?.getAttribute('aria-label') || im.closest('figure')?.querySelector('figcaption')?.textContent || ''; if (/^\s*(bild|image|foto)?\s*\d+\s*$/i.test(lab) || lab.trim().length < 3) lab = '';   // „1“, „Bild 2“ … sind keine Beschreibung
    im.setAttribute('alt', `${(lab || base).trim()} – tomnuesser, ${L.suffix}`);
  });
}
{ let altQ = 0; new MutationObserver(() => { clearTimeout(altQ); altQ = setTimeout(() => { const m = document.querySelector('main'); if (m) fillAlts(m); }, 400); }).observe(document.documentElement, { childList: true, subtree: true }); }

function renderIntro() {
  document.body.classList.add('is-intro');
  const { site, els } = state;
  els.main.replaceChildren();
  const btn = h('a', { class: 'intro__enter', href: 'home', 'data-link': 'intro', 'data-magnetic': '1' }, site.intro?.button || 'enter');
  const intro = h('section', { class: 'intro' },
    h('div', { class: 'intro__center' }, h('h1', { class: 'intro__name', 'data-scramble': 'load' }, site.title),
      site.tagline ? h('p', { class: 'intro__tag', 'data-scramble': 'load' }, site.tagline) : null, btn),
    h('p', { class: 'intro__copy' }, site.footer || ''), langSwitch('lang--intro'));
  els.main.append(intro);
  setMeta(site.title);
  pageReady(els.main);
}

async function render() {
  const { els, site } = state;
  let slug = routeSlug();
  // Alte Projekt-Adressen (z. B. /123) leiten auf die neuen (/norder147) weiter
  { const rd = state.index && state.index.redirects && state.index.redirects[slug]; if (rd) { slug = rd; try { history.replaceState(history.state, '', BASE + rd + location.search + location.hash); } catch {} } }
  document.body.classList.remove('is-intro');

  const target = slug === '' ? 'home' : slug;
  let page = null;
  try { page = await loadPage(target); } catch (e) { console.error(e); }
  if (!page) {
    page = { title: ui('notFound'), blocks: [
      { type: 'spacer', props: { size: 60 } },
      { type: 'heading', props: { text: '404', level: 1, align: 'center', bold: true } },
      { type: 'text', props: { text: ui('notFoundText'), align: 'center' } },
    ] };
  }
  // Projektseite: Hat das Projekt einen Video-Link (Vimeo/YouTube) auf der Karte, aber das erste Bild/Video-Element hat keinen eigenen, wird der Karten-Link dort abgespielt
  { const pv = state.index && state.index.projects && state.index.projects[target] && state.index.projects[target].vimeo;
    const m1 = pv && (page.blocks || []).find(b => b.type === 'media');
    if (m1 && m1.props && !m1.props.vimeo) page = { ...page, blocks: page.blocks.map(b => b === m1 ? { ...b, props: { ...b.props, vimeo: pv } } : b) }; }
  document.body.classList.toggle('is-sub', target !== 'home'); document.documentElement.classList.toggle('snap-home', target === 'home'); document.documentElement.classList.remove('is-fill'); document.querySelector('.mnav')?.classList.remove('is-open');
  if (target === 'home' && !state.entered) { state.entered = true; window.tnEnterP = entry(site); } else if (!window.tnEnterP) window.tnEnterP = Promise.resolve();
  const ctx = { site, content: { index: state.index }, route: target };
  const frag = h('div', { class: 'page', 'data-page': target });
  frag.append(renderBlocks(page.blocks, ctx), h('div', { class: 'b-spacer', style: { '--h': '40px' } }));
  // Endet die Seite mit einem Video/Bild, darf man so weit scrollen, dass es frei unter dem Menü steht (mittig im Bild statt unter dem Menü)
  { const endSp = frag.lastElementChild; const fitEnd = () => { if (!endSp.isConnected) { removeEventListener('resize', fitEnd); return; } const last = endSp.previousElementSibling;
      if (!last || !last.matches('.b-stack-wrap, .mt')) return; const hd = 96, vh = innerHeight, bh = last.offsetHeight; endSp.style.setProperty('--h', Math.max(40, Math.round((vh - hd - bh) / 2)) + 'px'); };
    requestAnimationFrame(fitEnd); setTimeout(fitEnd, 800); addEventListener('resize', fitEnd); }
  els.main.replaceChildren(frag);
  // Seite endet mit dem NOTUA-Board (großer Button am Ende): dahinter gibt es nichts mehr zum Weiterscrollen
  { const nbs = frag.querySelectorAll(':scope > .nb:not(.nb--static)'), lastNb = nbs[nbs.length - 1];
    const end = !!(lastNb && lastNb.querySelector('.nb__go'));
    if (end) { while (lastNb.nextSibling) lastNb.nextSibling.remove(); }
    document.body.classList.toggle('is-nbend', end); }
  // Projektseiten: Impressum & Copyright unten standardmäßig aus (im Admin pro Projekt einschaltbar)
  { const isProj = !!(page.card || (state.index && state.index.projects && state.index.projects[target]));
    document.body.classList.toggle('no-foot', isProj ? page.showFooter !== true : !!page.hideFooter); }
  setMeta((getLang() === 'de' && page.title_de) || page.title, page, target);
  window.scrollTo(0, 0);
  state.els.header.classList.remove('is-hidden', 'over-fl-dark', 'over-dark');
  markActiveLinks();
  pageReady(els.main);
  if (loc().hash) requestAnimationFrame(() => scrollToHash(loc().hash, false));
}

function scrollToHash(hash, smooth = true) {
  const el = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
  if (!el) return;
  // Der NOTUA-Flug klebt am Bildschirm: Menüsprung landet genau auf seinem Start (Logo), nicht davor
  let y = el.getBoundingClientRect().top + scrollY - (el.querySelector('.fl__track, .nt__track') || el.matches?.('.nt, .fl') ? -2 : 70);
  // Kreatives (Kinetic-Abschnitt): direkt dorthin springen, wo der Button „meine aktuellen Design-Arbeiten“ schon voll zu sehen ist
  const kt = el.querySelector('.kn__track') || (el.classList.contains('kn__track') ? el : null);
  if (kt) y = kt.getBoundingClientRect().top + scrollY + .17 * Math.max(0, kt.offsetHeight - innerHeight);
  // Videografie (Short-/Long-Form): Abschnitt füllt genau den Bildschirm (Handy: klebt kurz fest) – exakt auf den Anfang springen, ohne Rand davor oder danach
  if (el.classList.contains('dd') || el.querySelector('.dd')) y = (el.classList.contains('dd') ? el : el.querySelector('.dd')).getBoundingClientRect().top + scrollY + 1;
  // #top (Menü „videography“) = das Karussell ganz oben: immer exakt an den Seitenanfang (auf dem Handy klebt es am Bildschirm, seine Position wäre sonst 0)
  if (hash === '#top') y = 0;
  window.scrollTo({ top: y, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
}

/* ---------- Navigation ---------- */
let navigating = false;
// Links robust machen: Projektname/Slug (egal ob groß/klein, mit „/“, „.html“ oder als volle Adresse der eigenen Seite) wird immer relativ zur Seitenwurzel aufgelöst – nie relativ zur aktuellen Seite (das gab 404).
function fixHref(href) {
  href = String(href || '').trim();
  if (!href || href[0] === '#') return href;
  if (/^(https?:)?\/\//i.test(href) || /^(mailto|tel):/i.test(href)) { try { const u = new URL(href, location.href); if (u.origin !== location.origin) return u.href; href = u.pathname.slice(BASE.length) + u.hash; } catch (e) { return href; } }
  let [path, hash = ''] = href.split('#'); path = decodeURIComponent(path).replace(/^\.?\/+/, '').replace(/\/+$/, '').replace(/\.html?$/i, '');
  const idx = state.index || {}, slugs = idx.order || [], low = path.toLowerCase();
  const hit = slugs.find(sl => sl.toLowerCase() === low) || slugs.find(sl => String(idx.projects?.[sl]?.title || '').replace(/\n/g, ' ').trim().toLowerCase() === low);
  if (hit) path = hit;
  return BASE + (path || 'home') + (hash ? '#' + hash : '');
}
async function navigate(href, { intro = false, label = '' } = {}) {
  const u = new URL(fixHref(href), location.href);
  if (u.origin !== location.origin) { location.href = u.href; return; }
  if (navigating) return;
  state.setMenu(false);
  if (u.pathname === loc().pathname && !intro) {
    if (u.hash) { push(u); await sectionJump(u.hash, label); markActiveLinks(); }
    else window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  navigating = true;
  try {
    if (intro) await introTransition(u);
    else {
      await beforeNavigate();
      push(u);
      await render();
      await afterNavigate();
    }
  } finally { navigating = false; }
}

// Nach dem Sprung ein paar Sekunden lang nachjustieren (Bilder/Videos laden, Leisten blenden ein/aus und verschieben das Layout) – solange der Besucher nicht selbst scrollt
function settle(hash, ms = 2600) {
  let touched = false; const mark = () => { touched = true; };
  const evs = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  evs.forEach(ev => addEventListener(ev, mark, { once: true, passive: true }));
  const t0 = performance.now();
  const tick = () => { if (touched || performance.now() - t0 > ms) { evs.forEach(ev => removeEventListener(ev, mark)); return; } scrollToHash(hash, false); setTimeout(tick, 140); };
  setTimeout(tick, 140);
}
// Menü-Klick: dunkler Vorhang fährt hoch, zeigt kurz den Namen des Ziels, springt dahinter zum Abschnitt und fährt wieder weg.
async function sectionJump(hash, label) {
  const target = document.getElementById(decodeURIComponent(hash.slice(1)));
  if (!target) return;
  if (prefersReducedMotion() || !document.body.animate || navigating) { scrollToHash(hash); return; }
  // Menü (videography / notua / contact) auf der Startseite: derselbe Kreis-Übergang wie beim Seitenwechsel –
  // der Kreis schließt sich um den Klickpunkt, darunter springt die Seite zum Abschnitt, dann öffnet er sich wieder.
  if (document.querySelector('.iris')) {
    navigating = true;
    try {
      await beforeNavigate();
      scrollToHash(hash, false);
      await new Promise(r => setTimeout(r, 140));
      scrollToHash(hash, false);
      settle(hash);
      await afterNavigate();
    } finally { navigating = false; }
    return;
  }
  navigating = true;
  const word = h('span', { class: 'jump__w' }, label || '');
  const veil = h('div', { class: 'jump' }, h('span', { class: 'jump__n' }, '→'), word);
  document.body.append(veil);
  const ease = 'cubic-bezier(.76,0,.24,1)';
  try {
    await veil.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 520, easing: ease, fill: 'forwards' }).finished;
    word.animate([{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' });
    scrollToHash(hash, false);
    await new Promise(r => setTimeout(r, 520));
    scrollToHash(hash, false);
    settle(hash);
    await veil.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 620, easing: ease, fill: 'forwards' }).finished;
  } finally { veil.remove(); navigating = false; }
}

async function introTransition(u) {
  const btn = document.querySelector('.intro__enter');
  if (prefersReducedMotion() || !btn || !document.body.animate) { push(u); await render(); return; }
  const r = btn.getBoundingClientRect();
  const veil = h('div', { class: 'intro__veil' });
  document.body.append(veil);
  const at = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
  await veil.animate([{ clipPath: `circle(0px at ${at})` }, { clipPath: `circle(150vmax at ${at})` }], { duration: 900, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' }).finished;
  push(u);
  await render();
  await veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease', fill: 'forwards' }).finished;
  veil.remove();
}


/* Sanft (mit Scroll-Animation) zu einem Abschnitt fahren – der Flug läuft dabei durch, statt zu springen */
let glideRaf = 0;
function glideTo(target) {
  const dest = () => target.getBoundingClientRect().top + scrollY, y0 = scrollY;
  if (prefersReducedMotion()) { window.scrollTo(0, dest()); return; }
  cancelAnimationFrame(glideRaf);
  const dur = Math.min(4800, Math.max(1100, Math.abs(dest() - y0) / innerHeight * 420)), t0 = performance.now();
  const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const stop = () => { cancelAnimationFrame(glideRaf); glideRaf = 0; removeEventListener('wheel', stop); removeEventListener('touchstart', stop); removeEventListener('keydown', stop); removeEventListener('pointerdown', stop); };
  addEventListener('wheel', stop, { passive: true }); addEventListener('touchstart', stop, { passive: true }); addEventListener('keydown', stop); addEventListener('pointerdown', stop);
  const step = (now) => { const t = Math.min(1, (now - t0) / dur); window.scrollTo(0, y0 + (dest() - y0) * ease(t)); if (t < 1) glideRaf = requestAnimationFrame(step); else stop(); };
  glideRaf = requestAnimationFrame(step);
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[data-link]');
  if (!a) return;
  e.preventDefault();
  // „#next“ = direkt (ohne Animation) zum nächsten Abschnitt derselben Seite springen, z. B. vom NOTUA-Flug zum Board darunter
  if (/^#(next|b\d+)$/.test(a.getAttribute('href') || '') || (a.matches('.fl__cta2, .nt__b--2') && !a.getAttribute('href').includes('#') && new URL(fixHref(a.getAttribute('href')), location.href).pathname === loc().pathname)) {
    const mb = /^#b(\d+)$/.exec(a.getAttribute('href') || ''), nx = mb ? document.querySelector(`.page > [data-bi="${+mb[1] - 1}"]`) : a.closest('[data-bi]')?.nextElementSibling;
    if (nx) glideTo(nx);
    return;
  }
  navigate(a.getAttribute('href'), { intro: a.dataset.link === 'intro', label: (a.querySelector('.mnav__l') || a).textContent.trim() });
});
addEventListener('popstate', () => { render(); });
addEventListener('app:navigate', (e) => navigate(e.detail.href));

/* ---------- Start ---------- */
async function boot() {
  try {
    const [site, index] = await Promise.all([getJSON('content/site.json'), getJSON('content/index.json')]);
    state.raw = { site, index }; applyLang();
  } catch (e) {
    document.getElementById('app').textContent = ui('loadFail');
    console.error(e); return;
  }
  const t = state.site.theme || {};
  for (const [k, v] of Object.entries(t)) document.documentElement.style.setProperty(`--${k}`, v);
  buildShell();
  startEffects(state.site.effects, state.fx);
  console.log('%c tom nuesser %c videographer · designer · developer ', 'background:#000;color:#fff;padding:4px 6px;border-radius:4px 0 0 4px', 'background:#f33;color:#fff;padding:4px 6px;border-radius:0 4px 4px 0');
  console.log('psst: ⌘K / ctrl+K opens the command palette.');
  await render();
}
boot();

// Handy, Unterseiten: Menü ist eine feste dunkle Pille mit Icons. Tippen fährt sie nach links und rechts aus (mit Text), der nächste Tipp auf einen Punkt geht dorthin und fährt sie wieder ein.
{
  const mn = () => document.querySelector('.mnav');
  const sub = () => document.body.classList.contains('is-sub') && matchMedia('(max-width: 899px)').matches;
  document.addEventListener('click', (e) => {
    const nav = mn(); if (!nav || !sub()) return;
    if (nav.contains(e.target)) {
      if (!nav.classList.contains('is-open')) { e.preventDefault(); e.stopPropagation(); nav.classList.add('is-open'); }
      else nav.classList.remove('is-open');
    } else nav.classList.remove('is-open');
  }, true);
  addEventListener('scroll', () => { const n = mn(); if (n && n.classList.contains('is-open')) n.classList.remove('is-open'); }, { passive: true });
}

// ---------- Einstieg: kein „enter“-Bildschirm mehr, sondern eine Eröffnungs-Animation ----------
// Weißer Vorhang mit dem Namen (Buchstaben steigen auf, Ladebalken) → Vorhang fährt hoch → Karussell fliegt herein, Titel erscheint Buchstabe für Buchstabe, Menü blendet ein.
function entry(site) {
  const body = document.body;
  if (prefersReducedMotion() || !document.body.animate) { body.classList.add('is-entered'); return Promise.resolve(); }
  body.classList.add('is-entering'); document.documentElement.style.overflow = 'hidden';
  const name = String((site.entry && site.entry.title) || site.title || 'tomnuesser'), tag = site.entry && site.entry.tagline !== undefined ? site.entry.tagline : site.tagline;
  const letters = [...name].map((c, i) => h('i', { class: 'entry__c', style: { '--d': (i * 28) + 'ms' } }, c === ' ' ? '\u00a0' : c));
  const bar = h('i', { class: 'entry__bar' });
  const veil = h('div', { class: 'entry' }, h('div', { class: 'entry__in' }, h('h1', { class: 'entry__name' }, letters), tag ? h('p', { class: 'entry__tag' }, tag) : null, h('div', { class: 'entry__line' }, bar)));
  document.body.append(veil);
  // Erste Projektbilder vorladen, damit das Karussell nicht leer hereinfliegt (höchstens 2,6 s warten)
  const idx = state.index || {}, imgs = (idx.order || []).map(sl => idx.projects[sl]).filter(x => x && x.image && !x.hidden).slice(0, 6).map(x => new Promise((res) => { const im = new Image(); im.onload = im.onerror = () => res(); im.src = imgFor(x); if (im.decode) im.decode().then(res, res); }));
  const minShow = new Promise(r => setTimeout(r, 950));
  bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 950, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
  return new Promise((resolve) => {
    Promise.all([minShow, Promise.race([Promise.all(imgs), new Promise(r => setTimeout(r, 2600))])]).then(() => {
      const lift = veil.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 800, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
      veil.firstChild.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-14vh)', opacity: 0 }], { duration: 450, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
      setTimeout(() => { body.classList.remove('is-entering'); body.classList.add('is-entered'); document.documentElement.style.overflow = ''; resolve(); }, 230);
      veil.style.pointerEvents = 'none'; setTimeout(() => veil.remove(), 1400);
      lift.finished.then(() => veil.remove()).catch(() => veil.remove());
    });
  });
}

// Mess-Modus für echte Geräte (nur mit ?perf in der Adresse)
if (/[?&]perf\b/.test(location.search)) import('./core/perfhud.js').catch(() => {});
