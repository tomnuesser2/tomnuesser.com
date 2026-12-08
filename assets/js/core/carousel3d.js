// 3D-Karussell: Karten auf einem Zylinder, leicht gebogen, überlappend, ziehbar, mit Drift und Einrasten.
// Vanilla-Port der "CircularCarousel"-Idee (nur Preset "cylinder").
// carousel3d(root, items, opts) -> { focus(i), pause(on), destroy() }
//   items: [{ src, href?, title? }]
//   opts.size(rect) -> { w, aspect }   Kartenbreite und Seitenverhältnis (Breite/Höhe) abhängig von der Fläche
//   opts.onChange(index), opts.onFront(item, index) wird beim Tippen auf die vordere Karte gerufen (sonst: Navigation per Link)
import { h } from './dom.js';
import { Q as QUAL, onQuality } from './quality.js';

const TILES_MAX = 8, OVERLAP = 2.5, DRAG = 5, SPRING = 118, SETTLE = 16, RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const easeOut = (t) => 1 - Math.pow(1 - t, 4);
const easeQuint = (t) => 1 - Math.pow(1 - t, 5);
const inOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rotX = (p, d) => { const r = d * RAD, c = Math.cos(r), s = Math.sin(r); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
const rotY = (p, d) => { const r = d * RAD, c = Math.cos(r), s = Math.sin(r); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };

export function carousel3d(root, items, o = {}) {
  const O = { gap: 36, tilt: 3, curve: .46, perspective: 1040, speed: 14, momentum: .6, parallax: .3, stretch: .5, depthFade: .55, innerShade: .6, radius: 12, intro: true, reduced: false, ...o };
  const count = items.length, step = 360 / count;
  let TILES = O.light ? 5 : TILES_MAX;
  root.classList.add('cc');
  root.style.setProperty('--cc-radius', O.radius + 'px');
  root.style.setProperty('--cc-inner', (1 - clamp(O.innerShade, 0, 1)).toFixed(3));
  const stage = h('div', { class: 'cc__stage' }), camera = h('div', { class: 'cc__camera' }), ring = h('div', { class: 'cc__ring' });
  camera.append(ring); stage.append(camera); root.append(stage);

  const S = { angle: 0, vel: 0, target: null, dir: -1, press: null, drag: false, hover: false, pointer: { in: false, x: 0, y: 0 }, yaw: 0, pitch: 0,
    intro: null, introDone: false, hold: 0, suppress: false, wheelT: 0, fit: 1, shift: 0, drop: 0, last: 0, paused: false, glide: null, sv: 0 };
  let cardW = 0, cardH = 0, radius = 0, tiles = [], cards = [], active = 0, raf = 0, visible = true, dead = false;

  const build = () => {
    const rect = root.getBoundingClientRect(); if (!rect.width || !rect.height) return false;
    const sz = (O.size ? O.size(rect) : { w: 260, aspect: .5625 });
    const w = Math.round(sz.w), hh = Math.round(sz.w / clamp(sz.aspect, .2, 5));
    if (w === cardW && hh === cardH && cards.length) return true;
    cardW = w; cardH = hh;
    const gap = O.gap + ((Number(O.spread) || 1) - 1) * cardW * .55, n = Math.max(count, 3), pitch = cardW + Math.max(-cardW * .5, gap), chord = pitch / (2 * Math.sin(Math.PI / n)), arc = (n * pitch) / (2 * Math.PI);
    radius = Math.max(chord + (arc - chord) * O.curve, cardW * .6);
    const bend = radius / O.curve;
    tiles = Array.from({ length: TILES }, (_, i) => {
      const len = cardW / TILES, start = i * len - (i > 0 ? OVERLAP / 2 : 0), end = (i + 1) * len + (i < TILES - 1 ? OVERLAP / 2 : 0);
      const c = (start + end) / 2 - cardW / 2, al = c / bend;
      return { i, start, end, size: end - start, move: `translate3d(${bend * Math.sin(al)}px, 0px, ${-bend * (1 - Math.cos(al))}px) rotateY(${al * 180 / Math.PI}deg)` };
    });
    ring.textContent = ''; cards = [];
    items.forEach((it, idx) => {
      const el = h('a', { class: 'cc__card', href: it.href || '#', 'data-cc': idx, draggable: 'false', 'aria-label': it.title || '' });
      if (it.href) el.setAttribute('data-link', '');
      for (const back of (O.light ? [false] : [false, true])) for (const t of tiles) {
        const strip = back ? TILES - 1 - t.i : t.i, first = strip === 0, last = strip === TILES - 1, r = 'var(--cc-radius)';
        const off = back ? cardW - t.end : t.start;
        const tile = h('div', { class: 'cc__tile', style: { left: -t.size / 2 + 'px', top: -cardH / 2 + 'px', width: t.size + 'px', height: cardH + 'px', transform: t.move + (back ? ' rotateY(180deg)' : '') } },
          h('div', { class: 'cc__frame', style: { height: cardH + 'px', borderRadius: `${first ? r : 0} ${last ? r : 0} ${last ? r : 0} ${first ? r : 0}` } },
            h('img', { class: 'cc__photo', src: it.src, alt: '', draggable: 'false', decoding: 'async', style: { left: -off + 'px', width: cardW + 'px', height: cardH + 'px' } }),
            back ? h('div', { class: 'cc__inner' }) : null, h('div', { class: 'cc__shade' })));
        el.append(tile);
      }
      ring.append(el); cards.push(el);
    });
    return true;
  };

  const measure = () => {
    const rect = root.getBoundingClientRect(); if (!rect.width || !rect.height) return;
    const width = rect.width * .94, height = rect.height * .92, P = O.perspective, PR = Math.max(P, cardW * 2.8);   // Größe wird mit der Standard-Perspektive berechnet, GEZEICHNET mit flacherer (wächst mit der Kartenbreite): große Karten werden beim Drehen nicht zum verzerrten Trapez
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const corners = [[-cardW / 2, -cardH / 2], [cardW / 2, -cardH / 2], [-cardW / 2, cardH / 2], [cardW / 2, cardH / 2]];
    for (let a = -(O.fitAngle || 180); a <= (O.fitAngle || 180); a += 7.5) for (const [cx, cy] of corners) {
      let p = rotX(rotY([cx, cy, radius], a), O.tilt); p = [p[0], p[1], p[2] - radius];
      if (p[2] >= P * .95) continue;
      const k = P / (P - p[2]); minX = Math.min(minX, p[0] * k); maxX = Math.max(maxX, p[0] * k); minY = Math.min(minY, p[1] * k); maxY = Math.max(maxY, p[1] * k);
    }
    let fit = Math.min(1, O.fitAngle ? 9e9 : width / Math.max(maxX - minX, 1), height / Math.max(maxY - minY, 1));
    fit = fit * (Number(O.zoom) || 1);
    if (O.contain) fit = Math.min(fit, (rect.height * .98) / Math.max(maxY - minY, 1));   // darf nie größer werden als die ihm zugewiesene Fläche → überlappt nichts
    S.fit = fit; S.shift = -((minY + maxY) / 2) * fit; S.drop = (rect.height / fit) * .32 + cardH * .55;
    stage.style.perspective = PR + 'px'; stage.style.transform = `translate3d(0, ${S.shift}px, 0) scale(${fit})`;
  };

  const nearest = (a) => Math.round(a / step) * step;
  // Auslaufen auf eine Karte – IMMER in Bewegungsrichtung, nie gegen den Schwung.
  // v = aktuelle Geschwindigkeit (°/s), hint = Richtung, falls v = 0 (z. B. Finger vor dem Loslassen angehalten).
  // Kubische Hermite-Kurve mit Startgeschwindigkeit v und T ∈ [1.5·D/v, 3·D/v] → Tempo fällt von Anfang an
  // gleichmäßig ab (kein Nachbeschleunigen, kein Zurückfedern, kein Sprung im Tempo).
  const settle = (v, hint, now) => {
    S.target = null;
    const a = S.angle, dir = Math.abs(v) > 1 ? Math.sign(v) : Math.sign(hint || 0);
    let a1, v0 = v;
    if (!dir) { a1 = nearest(a); v0 = 0; }
    else if (Math.abs(v) <= 1) {
      // Aus dem Stand: zur Karte in Zugrichtung, außer man ist praktisch noch auf der vorigen (< 4 %)
      a1 = dir > 0 ? Math.ceil((a - step * .04) / step) * step : Math.floor((a + step * .04) / step) * step; v0 = 0;
    } else {
      const proj = a + v * (.26 + O.momentum * .34);
      a1 = dir > 0 ? Math.ceil((proj - step * .15) / step) * step : Math.floor((proj + step * .15) / step) * step;
      while (dir * (a1 - a) < 0) a1 += dir * step;                                         // niemals hinter die aktuelle Position
      for (let k = 0; k < 4 && 3 * Math.abs(a1 - a) / Math.abs(v) < .42; k++) a1 += dir * step; // zu nah für das Tempo → eine Karte weiter
    }
    const D = a1 - a; let T;
    if (Math.abs(D) < .02 && !v0) { S.angle = a1; S.vel = 0; S.glide = null; return 0; }
    if (!v0) T = clamp(.42 + Math.abs(D) / step * .5, .42, .9);
    else { const sp = Math.abs(v0), d = Math.abs(D); T = Math.max(1.5 * d / sp, Math.min(3 * d / sp, 1.8)); T = clamp(T, .3, 4); if (d < .02) T = .3; }
    S.glide = { a0: a, a1, v0: v0 / 1000, T: T * 1000, t0: now };
    return T;
  };
  const introMod = (el, base) => {
    if (!S.intro) return 0;
    const reach = Math.abs(wrap(base + S.angle)), p = easeQuint(clamp((el - (reach / 180) * 480) / 900, 0, 1));
    return (1 - p) * S.drop;
  };
  const advance = (dt, now) => {
    if (!S.introDone) { if (!S.intro) { if (!O.intro || O.reduced) S.introDone = true; else S.intro = { start: now }; } if (S.intro && now - S.intro.start >= 1400) { S.intro = null; S.introDone = true; } }
    const paused = S.paused || S.hover || S.drag || !!S.press || S.wheeling || now < S.hold;
    const cruise = !O.reduced && !paused && !S.intro ? O.speed * S.dir : 0;
    let busy = !!S.intro || S.drag || S.wheeling;
    S.sv += (Math.abs(S.vel) - S.sv) * (1 - Math.exp(-dt / .2)); if (S.sv > .5) busy = true;
    if (S.drag || S.wheeling || S.intro) S.vel = S.intro ? 0 : S.vel;
    if (S.intro && O.swerve) { const k = clamp((now - S.intro.start) / 1250, 0, 1); S.angle = O.swerve * 330 * Math.pow(1 - k, 3); } // Einflug: dreht aus einer Richtung herein und bremst sanft ab
    else if (S.drag || S.wheeling) { /* Position kommt allein vom Finger/Trackpad */ }
    else if (S.glide) {
      // Loslassen → EINE weiche Bewegung, die mit genau der Wischgeschwindigkeit startet und exakt auf der Karte endet
      // (kubische Hermite-Kurve: Startgeschwindigkeit = Wischtempo, Endgeschwindigkeit = 0, kein Zurückspringen)
      const G = S.glide, u = Math.min(1, (now - G.t0) / G.T), u2 = u * u, u3 = u2 * u;
      const a = (2 * u3 - 3 * u2 + 1) * G.a0 + (u3 - 2 * u2 + u) * G.T * G.v0 + (-2 * u3 + 3 * u2) * G.a1;
      S.vel = dt > 0 ? (a - S.angle) / dt : 0; S.angle = a;
      if (u >= 1) { S.angle = G.a1; S.vel = 0; S.glide = null; }
      busy = true;
    }
    else if (S.target !== null) {
      let rem = dt; const damp = 2 * Math.sqrt(SPRING);
      while (rem > 0) { const k = Math.min(rem, 1 / 240); S.vel += (SPRING * (S.target - S.angle) - damp * S.vel) * k; S.angle += S.vel * k; rem -= k; }
      if (Math.abs(S.target - S.angle) < .004 && Math.abs(S.vel) < .03) { S.angle = S.target; S.vel = 0; S.target = null; }
      busy = true;
    } else {
      const tau = .22 + O.momentum * 1.9;
      S.vel += (cruise - S.vel) * (1 - Math.exp(-dt / tau)); S.angle += S.vel * dt;
      if (cruise === 0 && Math.abs(S.vel) < SETTLE && !S.press) settle(S.vel, S.dir, now);
      busy = busy || cruise !== 0 || Math.abs(S.vel) > .01 || S.target !== null || !!S.glide;
    }
    if (now < S.hold) busy = true;
    const e = 1 - Math.exp(-dt / .35), ay = S.pointer.in ? S.pointer.x * O.parallax * 9 : 0, ap = S.pointer.in ? -S.pointer.y * O.parallax * 6 : 0;
    S.yaw += (ay - S.yaw) * e; S.pitch += (ap - S.pitch) * e;
    if (Math.abs(ay - S.yaw) > .01 || Math.abs(ap - S.pitch) > .01) busy = true;
    return busy;
  };
  const render = (now) => {
    const el = S.intro ? now - S.intro.start : 0, swell = 1 + O.stretch * .12 * Math.min(1, S.sv / 420), R = radius * swell;
    camera.style.transform = `translate3d(0, 0, ${-R}px) rotateX(${O.tilt + S.pitch}deg) rotateY(${S.yaw}deg)`;
    ring.style.transform = `rotateY(${S.angle}deg)`;
    cards.forEach((c, i) => {
      const base = i * step, lift = introMod(el, base);
      const tf = `rotateY(${base}deg) translateZ(${R}px)` + (lift ? ` translateY(${-lift}px)` : ''); if (tf !== c.__tf) { c.__tf = tf; c.style.transform = tf; }
      const facing = Math.cos(wrap(base + S.angle) * RAD);
      const dp = (O.depthFade * Math.pow((1 - facing) / 2, 1.25)).toFixed(2); if (dp !== c.__dp) { c.__dp = dp; c.style.setProperty('--cc-depth', dp); }
    });
    const idx = ((Math.round(-S.angle / step) % count) + count) % count || 0;
    if (idx !== active) { active = idx; O.onChange && O.onChange(idx); }
  };
  const frame = (now) => {
    raf = 0; if (dead) return;
    const dt = S.last ? Math.min((now - S.last) / 1000, .05) : 1 / 60; S.last = now;
    const busy = S.scrub ? false : advance(dt, now); render(now);
    if (busy && visible && !document.hidden) raf = requestAnimationFrame(frame); else S.last = 0;
  };
  const wake = () => { if (!raf && visible && !document.hidden && !dead) raf = requestAnimationFrame(frame); };

  const offQ = onQuality(() => { if (QUAL.lite && !O.light) { O.light = true; TILES = 5; cardW = -1; if (build()) { measure(); render(performance.now()); } wake(); } });
  const ro = new ResizeObserver(() => { if (build()) { measure(); render(performance.now()); } wake(); });
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); else { cancelAnimationFrame(raf); raf = 0; S.last = 0; } });
  const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; S.last = 0; } else wake(); };

  // ---- Bedienung: Ziehen, Tippen, Trackpad seitwärts, Tastatur ----
  const perPx = () => (root.clientWidth > 700 ? 2.3 : 1.6) * 180 / (Math.PI * radius * S.fit);
  const down = (e) => { S.suppress = false; if (e.button !== 0) return; S.glide = null; S.target = null; S.vel = 0; S.press = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: S.angle, moved: false, origin: 0, samples: [{ t: performance.now(), a: S.angle }] }; };
  const move = (e) => {
    if (e.pointerType === 'mouse') { S.pointer.in = true; const r = root.getBoundingClientRect(); S.pointer.x = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); S.pointer.y = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1); }
    const p = S.press; if (!p || p.id !== e.pointerId) { wake(); return; }
    const d = e.clientX - p.x, cross = e.clientY - p.y;
    // Maus/Stift: überwiegend senkrechtes Ziehen scrollt die SEITE (auf Touch macht das der Browser selbst) – gedrückt halten blockiert das Scrollen nie
    if (!p.moved && e.pointerType !== 'touch' && (p.vs || (Math.abs(cross) > DRAG * 2 && Math.abs(cross) > Math.abs(d) * 1.2))) { window.scrollBy(0, (p.ly ?? p.y) - e.clientY); p.ly = e.clientY; p.vs = true; S.suppress = true; return; }
    if (!p.moved) {
      if (Math.abs(d) < DRAG || S.intro) return;
      if (Math.abs(cross) > Math.abs(d) * 1.2 && e.pointerType !== 'mouse') { S.press = null; return; }
      p.moved = true; p.origin = d; p.angle = S.angle; p.samples = [{ t: performance.now(), a: S.angle }]; S.drag = true; S.glide = null; S.target = null; S.vel = 0; root.classList.add('is-dragging');
      try { root.setPointerCapture(e.pointerId); } catch { /* egal */ }
    }
    S.angle = p.angle + (d - p.origin) * perPx();
    const now = performance.now(); p.samples.push({ t: now, a: S.angle }); while (p.samples.length > 2 && now - p.samples[0].t > 110) p.samples.shift();
    { const f0 = p.samples[0], sp = (now - f0.t) / 1000; S.vel = sp > .008 ? (S.angle - f0.a) / sp : S.vel; }
    wake();
  };
  const up = (e) => {
    const p = S.press; if (!p || p.id !== e.pointerId) return; S.press = null; if (!p.moved) { wake(); return; }
    S.drag = false; root.classList.remove('is-dragging'); S.suppress = true;
    const now = performance.now();
    // Tempo nur aus den letzten ~80 ms – und wer vor dem Loslassen angehalten hat, bekommt exakt 0 (bleibt da stehen, wo er hält)
    const rec = p.samples.filter(q => now - q.t <= 80), l = p.samples[p.samples.length - 1];
    let v = 0;
    if (now - l.t < 60 && rec.length >= 2) { const f = rec[0], r = rec[rec.length - 1], span = (r.t - f.t) / 1000; v = span > .008 ? clamp((r.a - f.a) / span, -2600, 2600) : 0; }
    if (Math.abs(v) < 20) v = 0;
    if (Math.abs(v) > 60) S.dir = Math.sign(v);
    const T = settle(v, S.angle - p.angle, now);
    S.hold = now + T * 1000 + 3200; wake();
  };
  const focus = (i) => { S.glide = null; let t = -i * step; t += 360 * Math.round((S.angle - t) / 360); S.target = t; S.hold = performance.now() + 2800; wake(); };
  const click = (e) => {
    const c = e.target.closest && e.target.closest('[data-cc]'); if (S.suppress) { S.suppress = false; e.preventDefault(); e.stopPropagation(); return; }
    if (!c) return; const i = Number(c.getAttribute('data-cc'));
    if (i !== active) { e.preventDefault(); focus(i); return; }
    if (O.onFront) { e.preventDefault(); O.onFront(items[i], i); }
  };
  const wheel = (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0; if (!d) return; e.preventDefault();
    const now = performance.now();
    if (!S.wheeling) { S.wheeling = true; S.ws = []; S.target = null; S.glide = null; S.vel = 0; }
    S.angle -= d * perPx(); S.ws.push({ t: now, a: S.angle }); while (S.ws.length > 2 && now - S.ws[0].t > 100) S.ws.shift();
    { const f = S.ws[0], sp = (now - f.t) / 1000; S.vel = sp > .02 ? (S.angle - f.a) / sp : S.vel; }
    S.hold = now + 1600;
    clearTimeout(S.wheelT); S.wheelT = setTimeout(() => {
      S.wheeling = false; const t = performance.now(), last = S.ws[S.ws.length - 1];
      // Trackpad läuft selbst aus (Momentum-Events) → beim Verstummen nur noch sanft auf die Karte in Richtung der letzten Bewegung
      const v = t - last.t < 160 ? clamp(S.vel * .5, -600, 600) : 0;
      const T = settle(v, S.vel, t); S.hold = t + T * 1000 + 2400; wake();
    }, 120); wake();
  };
  const enter = (e) => { if (e.pointerType === 'mouse') { S.hover = true; wake(); } };
  const leave = (e) => { if (e.pointerType === 'mouse') { S.hover = false; S.pointer.in = false; } wake(); };
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('pointerenter', enter); root.addEventListener('pointerleave', leave); root.addEventListener('click', click, true); root.addEventListener('wheel', wheel, { passive: false });
  document.addEventListener('visibilitychange', onVis);

  // Schon unter dem Eröffnungs-Vorhang aufbauen und in der Start-Pose halten: Der Browser zeichnet alle Karten vorab (sonst ruckelt der erste Frame des Einflugs)
  if (O.wait && O.intro !== false && !O.reduced) { S.intro = { start: performance.now() + 1e9 }; Promise.resolve(O.wait).then(() => { if (dead) return; S.intro = { start: performance.now() }; S.last = 0; wake(); }); }
  build(); measure(); render(performance.now()); ro.observe(root); io.observe(root); root.setAttribute('data-ready', ''); wake();
  return {
    // Scroll-gesteuertes Drehen auf Karte 0: begin() merkt den Startwinkel, scrub(0..1) dreht, release() gibt wieder frei
    begin() { if (S.scrub) return; S.glide = null; S.a0 = S.angle; S.a1 = 360 * Math.round(S.angle / 360); S.scrub = true; S.target = null; S.vel = 0; S.press = null; S.drag = false; },
    scrub(t) { if (!S.scrub) this.begin(); const e = inOut(clamp(t, 0, 1)); S.angle = S.a0 + (S.a1 - S.a0) * e; S.vel = 0; S.target = null; render(performance.now()); wake(); },
    release() { if (!S.scrub) return; S.scrub = false; S.target = null; S.hold = 0; wake(); },
    focus: (i) => { S.paused = true; focus(i); },
    pause: (on) => { S.paused = !!on; if (!on) S.hold = 0; wake(); },
    get index() { return active; },
    destroy() { dead = true; offQ(); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis); root.removeEventListener('click', click, true); root.removeEventListener('wheel', wheel); },
  };
}
