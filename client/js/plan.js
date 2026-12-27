// The house from above (floor.js) and front views of the walls with their windows and doors, to scale. Openings can be dragged, resized and traced over a photo.
// Tracing a photo is plain geometry and the picture stays in the browser. Reading a plan (reader.js) happens there too, nothing is sent anywhere.
const HERE = typeof document === 'undefined' ? '' : document.currentScript?.src || document.baseURI;       // where the other scripts are
const Plan = (() => {
  const LIMIT = 300, clamp = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v)), snap = (v, g = .05) => +(Math.round(v / g) * g).toFixed(3);

  // ---- arithmetic, checked in test.js ----
  // every wall as many times as its quantity says. kind(t) tells which make-up a row uses
  function houses(walls, kind) {
    const out = [];
    walls.forEach((r, i) => { if (r.l > 0 && r.h > 0) for (let n = 0; n < r.q && out.length <= LIMIT; n++) out.push({ key: r.id + '/' + n, r, i, n, no: out.length + 1, l: r.l, h: r.h, m: kind(r.t) }); });
    return out;
  }
  // their thickness, and whether they are light inner ones. deep(kind) in metres. A wall read from a drawing (r.d) is as thick on the plan as it is drawn there,
  // whatever it is made of here: otherwise every room would come out larger or smaller than on the drawing
  function deepen(hs, deep) { for (const h of hs) { const T = deep(h.m) || .2; h.inner = h.m.id === 'partition' || T < .13; h.T = h.r?.d || T; } return hs; }
  // the size and the area of a room as the drawing has them, while its walls stand where they were read. Otherwise as they are here
  const noted = m => m.k === 'fact' || m.k === 'span';                   // what is written on the drawing: about a room, along a side of the house
  function said(b, facts) {
    const f = facts.find(f => b.has(f.x + .0013, f.y + .0017) && Math.abs(f.g - b.area) < .02), z = f?.z, plain = b.whole || !!z;
    return { w: z ? z[0] : b.w, h: z ? z[1] : b.h, whole: plain, area: f?.v || (z && b.whole ? z[0] * z[1] : b.area), p: f?.v ? f.p : null, rough: !!f?.v && Math.abs(b.area / f.v - 1) > .045 };      // rough: the drawing is not to scale here
  }
  // the walls of a floor for the calculation: length, height, and how the corners change every layer. Too many walls to place: every outer one is taken to have two corners
  function measured(walls, kind, deep) {
    const hs = deepen(houses(walls, kind), deep); if (hs.length > LIMIT) return walls.map(r => ({ r, l: r.l, h: r.h, q: r.q, a: 0, b: deepen([{ r, m: kind(r.t) }], deep)[0].inner ? 0 : -2 }));
    const cut = Floor.trims(Floor.place(hs)); const out = [], same = (x, y) => Math.abs(x - y) < 1e-6;
    hs.forEach((h, i) => { const c = cut[i], p = out.at(-1); if (p && p.r === h.r && same(p.a, c.a) && same(p.b, c.b)) p.q++; else out.push({ r: h.r, l: h.l, h: h.h, q: 1, ...c }); }); return out;
  }
  // the rooms of a floor for finishing: floor, length around, height of the walls, and the windows and doorways that open into each. facts: what is written on the drawing
  function indoors(walls, opens, marks, kind, deep) {
    const hs = deepen(houses(walls, kind), deep); if (!hs.length || hs.length > LIMIT) return []; const all = marks || [], us = pieces(opens, hs, kind); Floor.place(hs); const h = hs.reduce((a, b) => b.l > a.l ? b : a).h;
    const rs = Floor.rooms(hs).map(b => ({ b, name: all.filter(m => m.k === 'text' && b.has(m.x, m.y)).map(m => m.s).join(', '), area: said(b, all.filter(m => m.k === 'fact')).area, per: b.per, h, holes: 0, gaps: 0 }));
    for (const o of us) if (o.k && !o.bad) {
      const q = hs.find(q => q.key === o.k), A = Floor.axis(q), t = Floor.from(q, o.x, o.w) + o.w / 2, at = v => [0, 1].map(i => A.S[i] + A.u[i] * t + A.n[i] * v);
      for (const p of [at(A.lo - .06), at(A.hi + .06)]) for (const r of rs) if (r.b.has(...p)) { r.holes += o.w * o.h; if (o.door) r.gaps += o.w; }
    }
    return rs.map(({ b, ...r }) => r).sort((a, b) => b.area - a.area);
  }
  // the middle of the widest free stretch of a wall
  function room(house, there, w) {
    let at = 0, best = [0, 0]; for (const o of [...there].sort((a, b) => a.x - b.x)) { if (o.x - at > best[1] - best[0]) best = [at, o.x]; at = Math.max(at, o.x + o.w); }
    if (house.l - at > best[1] - best[0]) best = [at, house.l];
    return clamp(snap(best[0] + (best[1] - best[0] - w) / 2, .01), 0, house.l - w);
  }
  // every opening as its own piece with a place: the one the user gave it, or spread evenly over the walls of its kind
  function pieces(opens, hs, kind) {
    const out = [], used = new Map(hs.map(h => [h.key, 0]));
    opens.forEach((r, j) => {
      if (r.w > 0 && r.h > 0) for (let u = 0; u < r.q && out.length <= LIMIT; u++) {
        const p = r.p?.[u], m = kind(r.t), h = p && hs.find(q => q.key === p.k && q.m === m), o = { j, u, w: r.w, h: r.h, door: !!r.door, gap: !!r.gap, t: r.t, m, k: null, x: 0, y: 0, set: !!h, ...(p?.s ? { s: p.s } : {}) };
        if (h) { o.k = h.key; o.x = clamp(p.x, 0, h.l - r.w); o.y = clamp(p.y, 0, h.h - r.h); used.set(h.key, used.get(h.key) + r.w); } out.push(o);
      }
    });
    for (const o of out.filter(o => !o.set).sort((a, b) => b.door - a.door)) {
      const c = hs.filter(h => h.m === o.m); if (!c.length) continue;
      const full = h => (used.get(h.key) + o.w) / h.l, best = c.reduce((a, b) => full(b) < full(a) - 1e-9 ? b : a); o.k = best.key; used.set(best.key, used.get(best.key) + o.w);
    }
    for (const h of hs) {
      const all = out.filter(o => o.k === h.key), auto = all.filter(o => !o.set), fixed = all.filter(o => o.set);
      for (const o of auto) o.y = o.door ? 0 : snap(clamp(Math.min(2.1, h.h - .15) - o.h, 0, h.h - o.h), .01);
      if (fixed.length) for (const o of auto) { o.x = room(h, fixed, o.w); fixed.push(o); }
      else {
        const d = auto.filter(o => o.door), w = auto.filter(o => !o.door), half = Math.ceil(w.length / 2), row = [...w.slice(0, half), ...d, ...w.slice(half)], gap = Math.max(0, (h.l - row.reduce((s, o) => s + o.w, 0)) / (row.length + 1)); let x = gap;
        for (const o of row) { o.x = snap(clamp(x, 0, h.l - o.w), .01); x += o.w + gap; }
      }
      for (const o of all) o.bad = o.w > h.l + .001 || o.h > h.h + .001 || all.some(q => q !== o && q.x < o.x + o.w - .011 && o.x < q.x + q.w - .011 && q.y < o.y + o.h - .011 && o.y < q.y + q.h - .011);
    }
    for (const o of out) if (!o.k) o.bad = true;
    return out;
  }
  // pieces back to rows: equal openings share one row and a quantity
  function group(opens, list) {
    const rows = opens.filter(r => !(r.q > 0 && r.w > 0 && r.h > 0)), by = new Map();
    for (const o of list) {
      const id = [o.w, o.h, o.door, !!o.gap, o.t].join('|'); let r = by.get(id);
      if (!r) { r = { w: o.w, h: o.h, q: 0, door: o.door, t: o.t, p: [] }; if (o.gap) r.gap = true; by.set(id, r); rows.push(r); }
      r.q++; r.p.push(o.k ? { k: o.k, x: o.x, y: o.y, ...(o.s ? { s: o.s } : {}) } : null); o.r = r; o.u = r.q - 1;
    }
    for (const o of list) o.j = rows.indexOf(o.r); return rows;
  }
  // walls side by side at one scale (px per metre), wrapped to the width
  function flow(hs, W, high, most) {
    const pad = 16, foot = 42, top = 18, lay = s => {
      const at = new Map(), lines = []; let x = pad, y = top, row = [];
      const end = () => { if (!row.length) return; const b = y + Math.max(...row.map(h => h.h)) * s; row.forEach(h => at.get(h.key).base = b); lines.push(b); y = b + foot + top; row = []; x = pad; };
      for (const h of hs) { const w = Math.max(h.l * s, 96); if (row.length && x + w > W - pad + .5) end(); at.set(h.key, { x, w }); row.push(h); x += w + 24; }
      end(); return { s, at, lines, foot, H: y - top };
    };
    let s = Math.min((W - 2 * pad) / Math.max(...hs.map(h => h.l)), most); const least = Math.min(s, 24); let f = lay(s);
    while (f.H > high && s > least) f = lay(s = Math.max(least, s * .94));
    return f;
  }
  // where a point of the unit square falls in a photo whose wall corners are q: top left, top right, bottom right, bottom left
  function square(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, a = x1 - x2, b = x3 - x2, c = y1 - y2, d = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, D = a * d - b * c, g = (sx * d - b * sy) / D, h = (a * sy - sx * c) / D;
    return (u, v) => { const w = g * u + h * v + 1; return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w]; };
  }
  const proper = q => q.every((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) > 200; });
  // the wall straightened out of the photo
  // m: how much around the four points to keep as well, as a share of the size
  function straighten(cv, q, w, h, m = 0) {
    const sw = cv.width, sh = cv.height, src = cv.getContext('2d').getImageData(0, 0, sw, sh).data, out = document.createElement('canvas'); out.width = w; out.height = h;
    const c = out.getContext('2d'), im = c.createImageData(w, h), d = im.data, f = square(q);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const p = f((x + .5) / w * (1 + 2 * m) - m, (y + .5) / h * (1 + 2 * m) - m), px = clamp(p[0], 0, sw - 1.001), py = clamp(p[1], 0, sh - 1.001), ix = px | 0, iy = py | 0, u = px - ix, v = py - iy, a = (iy * sw + ix) * 4, b = a + sw * 4;
      for (let k = 0; k < 3; k++) d[i + k] = (src[a + k] * (1 - u) + src[a + 4 + k] * u) * (1 - v) + (src[b + k] * (1 - u) + src[b + 4 + k] * u) * v; d[i + 3] = 255;
    }
    c.putImageData(im, 0, 0); return out;
  }

  // ---- the drawing on the page ----
  // api: S() state, t, fmt, esc, num, uid, kind, deep(kind) thickness in metres, remember(field), changed(), undo() button
  function mount(el, api) {
    const { t, fmt, esc, num } = api, photos = new Map();
    el.innerHTML = '<svg class="defs" aria-hidden="true" width="0" height="0"><defs></defs></svg><h3></h3><div class="floors"><div class="row tabs"></div><div class="row same"></div></div><div class="seg"><button data-v="top"></button><button data-v="front"></button></div><p class="dim"></p><div class="yard fp"><svg><g></g><g></g></svg></div><div class="yard"><svg><g></g><g></g></svg></div><div class="shot" hidden></div><p class="err" role="status"></p><div class="bar"></div>';
    const [defs, title, storeys, seg, tip, plot, yard, shot, err, bar] = [el.querySelector('defs'), ...[...el.children].slice(1)], svg = yard.firstChild, [under, over] = svg.children;
    let hs = [], us = [], cur = null, sel = null, zoom = '', F = null, mark = null, looks = '', fresh = null, pins = null, wide = 0, above = true, marks = [], facts = [], lays = null, sheet = null, below = [], onFloor = '', busy = null, report = null;       // sheet: the photo of a paper plan and the rectangle it covers, in metres. busy: a reading under way, report: what it found
    const sheets = new Map();                                          // every floor has a paper plan of its own
    const houseOf = k => hs.find(h => h.key === k), size = (w, h) => `${fmt(w, 2)} × ${fmt(h, 2)}`, named = h => `${t('wall')} ${h.no}`, called = h => `${named(h)}: ${size(h.l, h.h)} ${t('m')}`, traced = o => photos.has(o.k), kindOf = o => o.gap ? 'passage' : o.door ? 'door' : 'window';
    const floor = Floor.view({ svg: plot.firstChild, under: plot.firstChild.children[0], over: plot.firstChild.children[1], t, fmt, esc, marks: () => marks, fact: b => said(b, facts), spans: () => facts.filter(m => m.k === 'span'), note, rub: m => { marks.splice(marks.indexOf(m), 1); note(); }, hs: () => hs, us: () => us, cur: () => cur, photo: () => sheet, below: () => below, lit: h => mark?.k === 'walls' && mark.i === h.i,
      choose: o => { cur = o; sel = o ? { j: o.j, u: o.u } : null; floor.paint(plot.clientWidth); controls(); }, save: keep, drop: o => { us.splice(us.indexOf(o), 1); keep(null); }, remove: h => { hs = hs.filter(q => q !== h); us = us.filter(o => o.k !== h.key); floor.pick = ''; keep(null); } });

    // the rooms between the walls, with the captions written in them
    let seen = null;
    function rooms() {
      const S = api.S(); if (!hs.length || hs.length > LIMIT) return []; let rs = above && !pins && seen;
      if (!rs) { const all = deepen(houses(S.walls, api.kind), api.deep); Floor.place(all); rs = Floor.rooms(all); }
      return rs.map(b => ({ ...said(b, (S.marks || []).filter(m => m.k === 'fact')), name: (S.marks || []).filter(m => m.k === 'text' && b.has(m.x, m.y)).map(m => m.s).join(', ') })).sort((a, b) => b.area - a.area);
    }
    function draw() {
      seen = null; const S = api.S(), id = S.floors[S.floor].id; if (id !== onFloor) { if (onFloor) sheets.set(onFloor, sheet); halt(); report = null; onFloor = id; sheet = sheets.get(id) || null; sel = pins = lays = null; zoom = made = ''; floor.pick = floor.mark = ''; }
      api.floors(storeys); hs = houses(S.walls, api.kind); us = pieces(S.opens, hs, api.kind); marks = (S.marks || []).filter(m => !noted(m)).map(m => ({ ...m })); facts = (S.marks || []).filter(noted); above = S.view !== 'front';
      S.walls.forEach((r, i) => { const mine = hs.filter(h => h.i === i), no = document.getElementById('no-' + i); if (no) no.textContent = mine.length ? `${t('wall')} ${mine[0].no}${mine.length > 1 ? '–' + mine.at(-1).no : ''}` : ''; });
      const many = hs.length > LIMIT || us.length > LIMIT; el.hidden = !hs.length; seg.classList.toggle('b', !above); [...seg.children].forEach((b, i) => { b.textContent = t(i ? 'fromFront' : 'fromTop'); b.setAttribute('aria-pressed', above === !i); });
      title.textContent = t(above ? 'planTop' : 'plan');
      if (above) { zoom = ''; deepen(hs, api.deep); if (!many) Floor.place(hs); const u = S.floors[S.floor - 1], low = u ? deepen(houses(u.walls, api.kind), api.deep) : []; if (low.length <= LIMIT) Floor.place(low); below = low.length > LIMIT ? [] : low.filter(h => !h.inner).map(h => Floor.quad(h)); }
      if (zoom && !houseOf(zoom)) zoom = ''; if (pins && !pins.plan && !houseOf(pins.key)) pins.key = hs[0]?.key; if (!hs.length) pins = null;
      cur = sel && us.find(o => o.j === sel.j && o.u === sel.u && o.k && (!zoom || o.k === zoom)) || null; if (!cur) sel = null;
      yard.hidden = many || !!pins || above; plot.hidden = many || !!pins || !above; shot.hidden = !pins; bar.hidden = many || !hs.length;
      tip.textContent = many ? t('planMany') : pins ? busy ? '' : t(pins.plan ? 'rdTip' : 'corners') : above ? sheet && !report ? t('sheetMark') : shifted() ? t('below') : '' : photos.has(zoom) ? t('photoMark') : ''; tip.hidden = !tip.textContent;
      if (many || !hs.length) { err.textContent = ''; return; }
      if (pins) outline(); else if (above) { wide = plot.clientWidth; if (wide) seen = floor.paint(wide); warn(); } else paint(); controls();
    }
    const shifted = () => { const now = new Set(hs.map(h => JSON.stringify(Floor.quad(h)))); return below.some(q => !now.has(JSON.stringify(q))); };
    // brick, block or plaster pictures for the walls, and straightened photos
    function skins(show) {
      const S = F.s / 1000 * Math.min(devicePixelRatio || 1, 2), parts = new Map();
      for (const h of show) { const l = h.m.layers.find(l => l.type !== 'gap'); h.fill = photos.has(h.key) ? 'ph' + h.no : l ? 'sk' + h.m.id : ''; if (h.fill && !parts.has(h.fill)) parts.set(h.fill, photos.has(h.key) ? { url: photos.get(h.key).url } : Wall3D.skin(l, S)); }
      const html = [...parts].map(([id, p]) => p.w ? `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${p.w * F.s / 1000}" height="${p.h * F.s / 1000}"><image href="${p.url}" width="${p.w * F.s / 1000}" height="${p.h * F.s / 1000}" preserveAspectRatio="none"/></pattern>` : `<pattern id="${id}" width="1" height="1" patternContentUnits="objectBoundingBox"><image href="${p.url}" width="1" height="1" preserveAspectRatio="none"/></pattern>`).join('');
      if (html !== looks) defs.innerHTML = looks = html;
    }
    function hole(o, live) {
      const s = F.s, w = o.w * s, h = o.h * s, x = o.x * s, y = -(o.y + o.h) * s, b = Math.min(4, w / 6, h / 6), at = F.at.get(o.k), on = mark?.k === 'opens' && mark.i === o.j;
      return `<g class="op${o.gap ? ' void' : o.door ? ' door' : ''}${o.bad ? ' bad' : ''}${live || on ? ' on' : ''}${traced(o) ? ' trace' : ''}${o === fresh ? ' pop' : ''}" data-un="${us.indexOf(o)}" tabindex="0" role="button" aria-label="${t(kindOf(o))} ${size(o.w, o.h)}" transform="translate(${at.x + x} ${at.base + y})"><rect class="fr" width="${w}" height="${h}"/>${o.gap ? '' : o.door
        ? `<rect class="lf" x="${b}" y="${b}" width="${w - 2 * b}" height="${h - b}"/><circle cx="${w - b * 2.6}" cy="${h * .54}" r="${Math.min(3, w / 14)}"/>`
        : `<rect class="gl" x="${b}" y="${b}" width="${w - 2 * b}" height="${h - 2 * b}"/>${w > h * .75 ? `<path d="M${w / 2} ${b}V${h - b}"/>` : ''}`}${w >= 78 && h >= 34 && !live ? `<text x="${w / 2}" y="${h / 2 + 5}">${size(o.w, o.h)}</text>` : ''}</g>`;
    }
    function paint() {
      wide = yard.clientWidth; if (!wide) return;
      const show = zoom ? hs.filter(h => h.key === zoom) : hs, W = photos.has(zoom) ? Math.max(wide, show[0].l * 64 + 32) : wide,       // a photo on a phone is wider than the screen and scrolls
        s = (F = flow(show, W, zoom ? 470 : 430, zoom ? 150 : 60)).s; skins(show);
      svg.setAttribute('width', W); svg.setAttribute('height', F.H);
      under.innerHTML = F.lines.map(b => `<rect class="ground" y="${b - 1}" width="${W}" height="${F.foot + 1}"/>`).join('') + show.map(h => {
        const a = F.at.get(h.key), full = called(h), text = full.length * 7.2 <= a.w ? full : named(h);
        const L = h.l * s, T = -h.h * s, look = `class="face${mark?.k === 'walls' && mark.i === h.i ? ' on' : ''}" data-house="${h.key}"`, fill = h.fill ? `fill="url(#${h.fill})"` : '', ph = photos.has(h.key);
        return `<g transform="translate(${a.x} ${a.base})"><rect ${look} y="${T}" width="${L}" height="${-T}" ${fill}/>
<g class="lb" ${zoom ? '' : `data-zoom="${h.key}" tabindex="0" role="button" aria-label="${full}"`}><rect width="${a.w}" height="${F.foot}"/><text y="26">${text}</text></g></g>`;
      }).join('') + us.filter(o => o.k && o !== cur && F.at.has(o.k)).map(o => hole(o)).join('');
      top(); warn(); fresh = null;
    }
    function warn() { err.textContent = us.some(o => o.bad && (!zoom || o.k === zoom)) ? t('clash') : ''; }
    // the chosen opening with its handles and distances. Only this part is redrawn while it is dragged
    function top() {
      if (!cur || !F.at.has(cur.k)) { over.innerHTML = ''; return; }
      const o = cur, s = F.s, a = F.at.get(o.k), H = houseOf(o.k), x = a.x + o.x * s, y = a.base - (o.y + o.h) * s, w = o.w * s, h = o.h * s, mid = y + h / 2;
      const beside = us.filter(q => q !== o && q.k === o.k && q.y < o.y + o.h && o.y < q.y + q.h), l = Math.max(0, ...beside.map(q => q.x + q.w).filter(v => v <= o.x + .001)), r = Math.min(H.l, ...beside.map(q => q.x).filter(v => v >= o.x + o.w - .001));
      const chip = (cx, cy, v) => { const tx = fmt(v, 2), cw = tx.length * 7.4 + 10; return `<rect class="chip" x="${cx - cw / 2}" y="${cy - 10}" width="${cw}" height="20" rx="6"/><text class="ct" x="${cx}" y="${cy + 4.5}">${tx}</text>`; };
      const across = (p, q, v) => q - p < 3 ? '' : `<path class="ds" d="M${p} ${mid}H${q}"/>${q - p > 34 ? chip((p + q) / 2, mid, v) : ''}`, sill = o.y * s, far = Math.min(w, h) < 56 ? 9 : 0;                // handles of a small window stand clear of it
      over.innerHTML = across(a.x + l * s, x, o.x - l) + across(x + w, a.x + r * s, r - o.x - o.w) + (sill > 3 ? `<path class="ds" d="M${x + w / 2} ${y + h}V${a.base}"/>${sill > 24 ? chip(x + w / 2, a.base - sill / 2, o.y) : ''}` : '') + hole(o, true)
        + (zoom || w >= 40 && h >= 40 ? [['tl', x - far, y - far], ['tr', x + w + far, y - far], ['bl', x - far, y + h + far], ['br', x + w + far, y + h + far]].map(([n, p, q]) => `<g data-hd="${n}" class="hd ${n}"><circle class="hit" cx="${p}" cy="${q}" r="17"/><circle cx="${p}" cy="${q}" r="6.5"/></g>`).join('') : '');
    }

    // ---- buttons and fields under the drawing ----
    const but = (a, label, cls = '') => `<button data-g="${a}" ${cls}>${label}</button>`, field = (id, label, attr) => num(id, '', label, attr);
    const CAMERA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg>';
    const file = (label, cls = '') => `<label class="btn${cls}"><input type="file" accept="image/*" data-file>${label}</label>`;
    const ADDS = { walls: [['thick', 'wall'], ['thin', 'partition']], openings: [['win', 'window'], ['door', 'door'], ['hole', 'passage']], others: [['stairs', 'stairs'], ['col', 'column'], ['text', 'caption']] };
    let made = '', adds = '';                                            // adds: the group of buttons that is unfolded
    function controls() {
      const z = houseOf(zoom), ph = photos.has(zoom), rows = [], w = above && !pins ? floor.wall() : null, open = () => `<div class="fl"><b>${t(kindOf(cur))}</b>${field('pl-w', t('width'), 'data-pl="w"')}${field('pl-h', t('height'), 'data-pl="h"')}${field('pl-x', t(above && !Floor.flat(houseOf(cur.k)) ? 'fromUp' : 'fromLeft'), 'data-pl="x"')}${field('pl-y', t('fromFloor'), 'data-pl="y"')}</div>`;
      if (busy) rows.push(`<div class="wait"><p role="status">${t('rdWait')}</p><i></i></div><div class="row">${but('halt', t('cancel'))}</div>`);
      else if (pins?.plan) {
        rows.push(`<div class="row">${but('scan', t('rdDo'), 'class="main"')}${but('unpin', t('photoOff'))}</div>`);
        rows.push(`<div class="fl">${field('ps-w', t('houseW'), 'data-ps="w"')}${field('ps-d', t('houseD'), 'data-ps="d"')}${but('pinned', t('byHand'))}</div>`);
      }
      else if (above) {
        const f = report && api.S().walls.some(r => r.o === report.o) ? report : null, say = (k, ...v) => v.reduce((s, x) => s.replace('#', x), t(k));       // gone once the walls it speaks of are gone
        rows.push(sheet ? `<div class="row">${file(t('photoOther'))}${hs.some(h => h.inner) || us.length ? but('bare', t('bare')) : ''}${but('corners', t('sheetEdit'))}${but('nophoto', t('photoOff'))}</div>`
          : `<div class="scan">${file(CAMERA + t('aiPhoto'), ' main')}${but('example', t('example'))}</div>`);
        if (f) rows.push(`<div class="hint"><p>${say('aiFound', f.walls, f.wins, f.doors)} ${f.guess ? t('aiGuess') : f.open ? t('aiOpen') : f.thick ? say('aiThick', f.thick) : f.depth ? say('rdThick', ...f.depth.map(v => fmt(v))) : ''}</p>${f.all && sheet ? `<p>${say('rdMany', f.all.length)}</p><div class="row tabs">${f.all.map((_, i) => but('which', i + 1, `data-v="${i}" aria-pressed="${i === f.at}"`)).join('')}</div>` : ''}</div>`);
        if (w) rows.push(`<div class="fl"><b>${named(w)}</b>${field('fl-l', t('length'), 'data-fl="l"')}${field('fl-h', t('height'), 'data-fl="h"')}<span class="deep">${t('ft')}<output>${fmt(w.T * 1000, 1)}</output></span></div><div class="row">${but('turn', t('turn'))}${but('drop', t('remove'))}</div>`);
        if (cur) rows.push(open() + `<div class="row">${but('more', t('oneMore'))}${but('less', t('remove'))}</div>`);
        const m = floor.mark;
        if (m) rows.push(m.k === 'text' ? `<div class="fl"><label class="wide">${t('caption')}<input type="text" id="mk-s" maxlength="24" autocomplete="off" data-mark="s"></label>${but('rub', t('remove'))}</div>`
          : `<div class="fl"><b>${t(m.k === 'col' ? 'column' : 'stairs')}</b>${field('mk-w', t('across'), 'data-mark="w"')}${field('mk-h', t('along'), 'data-mark="h"')}</div><div class="row">${m.k === 'col' ? '' : but('spin', t('turn'))}${but('rub', t('remove'))}</div><p class="dim">${t('markNote')}</p>`);
        rows.push(`<div class="adds"><p class="dim">${t('addTo')}</p><div class="row">${Object.keys(ADDS).map(k => but('adds', t(k), `data-v="${k}" aria-expanded="${adds === k}"`)).join('')}</div>${adds ? `<div class="row">${ADDS[adds].map(([a, k]) => but(a, '+ ' + t(k))).join('')}</div>` : ''}</div>`);
        rows.push(`<div class="row">${but('lays', t('layouts'), `aria-expanded="${!!lays}"`)}${api.undo()}</div>`);
        if (lays) rows.push(`<div class="hint"><p>${t('layTip')}</p><div class="fl">${field('ls-w', t('houseW'), 'data-lay="w"')}${field('ls-d', t('houseD'), 'data-lay="d"')}</div><div class="lays">${Object.keys(Floor.LAYOUTS).map(k => `<button data-g="layout" data-v="${k}">${mini(k)}<span>${t('lay.' + k)}</span></button>`).join('')}</div></div>`);
      } else if (pins) rows.push(`<div class="row"><label>${t('wall')}<select id="pin-wall">${hs.map(h => `<option value="${h.key}">${called(h)}</option>`).join('')}</select></label>${but('pinned', t('done'), 'class="main"')}${but('unpin', t('photoOff'))}</div>`);
      else {
        const side = p => ph ? `data-side="${p}"` : `data-k="walls" data-i="${z.i}" data-p="${p}"`;       // over a photo the frames keep to the picture
        if (z) rows.push(`<div class="fl">${but('all', '← ' + t('allWalls'))}${field('pz-l', t('length'), side('l'))}${field('pz-h', t('height'), side('h'))}</div>`);
        if (cur) rows.push(open());
        rows.push(`<div class="row">${cur ? but('more', t('oneMore')) + but('less', t('remove')) : ''}${but('win', '+ ' + t('window'))}${but('door', '+ ' + t('door'))}${but('hole', '+ ' + t('passage'))}${file(t(ph ? 'photoOther' : 'photo'))}${ph ? but('corners', t('cornersEdit')) + but('nophoto', t('photoOff')) : ''}${api.undo()}</div>`);
        if (ph) rows.push(`<div class="hint"><p>${t('fit')}</p>${cur ? `<div class="fl">${field('fit-w', t('realW'), 'data-fit')}${field('fit-h', t('realH'), 'data-fit')}${but('fit', t('fitDo'))}</div>` : ''}</div>`);
      }
      const html = rows.join(''); if (html !== made) { bar.innerHTML = made = html; }
      const val = (id, v) => { const i = document.getElementById(id); if (i && i !== document.activeElement) i.value = v; };
      if (z) { val('pz-l', z.l); val('pz-h', z.h); } if (cur) for (const k of ['w', 'h', 'x', 'y']) val('pl-' + k, +(k === 'x' ? along(cur, cur.x) : cur[k]).toFixed(3)); if (pins) { val('pin-wall', pins.key); val('ps-w', pins.w); val('ps-d', pins.d); } if (w) { val('fl-l', w.l); val('fl-h', w.h); } if (lays) { val('ls-w', lays.w); val('ls-d', lays.d); } const m = above && !pins && floor.mark; if (m) for (const k of ['s', 'w', 'h']) val('mk-' + k, m[k]);
    }
    const along = (o, x) => above ? Floor.from(houseOf(o.k), x, o.w) : x;       // on the plan distances run from its left or top edge
    function commit(o, name = '') { api.remember(name); api.S().opens = group(api.S().opens, us); sel = o ? { j: o.j, u: o.u } : null; api.changed(); }
    // after a change on the plan from above: every wall keeps its place from now on
    function keep(o, name = '') {
      api.remember(name); const S = api.S(); Floor.face(hs, us); const { rows, keys } = Floor.regroup(S.walls, hs, api.uid), to = k => keys.get(k) || '';
      for (const o of us) if (o.k) o.k = to(o.k) || null; floor.pick = to(floor.pick); const ph = [...photos]; photos.clear(); for (const [k, p] of ph) if (to(k)) photos.set(to(k), p); else if (!S.walls.some(r => k.startsWith(r.id + '/'))) photos.set(k, p);       // photos of other floors stay
      S.walls = rows; S.opens = group(S.opens, us); S.marks = [...marks, ...facts].map(m => ({ ...m })); sel = o ? { j: o.j, u: o.u } : null; api.changed();
    }
    function note(name = '') { api.remember(typeof name === 'string' ? name : ''); api.S().marks = [...marks, ...facts].map(m => ({ ...m })); api.changed(); }
    // stairs start in a corner of the biggest room, a column in its middle, a caption in the biggest room without one
    function place(k) {
      const rs = Floor.rooms(hs), r = Floor.biggest(k === 'text' ? rs.filter(r => !marks.some(m => m.k === 'text' && r.has(m.x, m.y))) : rs) || Floor.biggest(rs) || (b => ({ ...b, cx: b.x + b.w / 2, cy: b.y + b.h / 2 }))(Floor.frame(hs)), at = (x, y, w, h) => ({ x: +x.toFixed(3), y: +y.toFixed(3), w, h });
      const m = { id: api.uid(), k, a: 0, s: k === 'text' ? t('room') : '', ...(k === 'text' ? at(r.cx, r.cy + (marks.some(m => m.k !== 'text' && Math.abs(m.x + m.w / 2 - r.cx) < m.w / 2 + .5 && Math.abs(m.y + m.h / 2 - r.cy) < m.h / 2 + .3) ? .8 : 0), 0, 0) : k === 'col' ? at(r.cx - .2, r.cy - .2, .4, .4) : r.whole ? at(r.x, r.y, Math.min(1, r.w), Math.min(3, r.h)) : at(r.cx - .5, r.cy - 1.5, 1, 3)) };
      marks.push(m); cur = sel = null; floor.mark = m.id; note(); if (k === 'text') { const i = document.getElementById('mk-s'); i.focus({ preventScroll: true }); i.select(); }
    }
    // what every wall of a new layout has: the make-up in use, the partition for thin ones
    function stock(o) { const like = hs.find(h => !h.inner), h = (like || hs[0]).h, made = {}; return thin => { const t = thin ? 'partition' : like?.r.t || '', m = made[thin] ||= api.kind(t); return { r: { id: api.uid(), l: 1, h, q: 1, t, o: o + (thin ? 'p' : 'w') }, m, T: api.deep(m) || .2, h, inner: thin }; }; }
    const minis = {};
    function mini(k) { return minis[k] ||= (() => { const { hs } = Floor.layout(k, 10, 8, thin => ({ r: { t: '' }, m: null, T: thin ? .18 : .42, h: 3, inner: thin })); return `<svg viewBox="-.3 -.3 10.6 8.6" aria-hidden="true">${hs.map(h => { const b = Floor.box(h); return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`; }).join('')}</svg>`; })(); }
    function build(thin) {
      const like = hs.find(h => h.inner === thin), S = api.S(), r = { id: api.uid(), l: thin ? 3 : 4, h: like?.h || hs[0].h, q: 1, t: thin ? 'partition' : like?.r.t || '', ...(like?.r.d ? { d: like.r.d } : {}) }, m = api.kind(r.t), h = { key: r.id + '/0', r, n: 0, l: r.l, h: r.h, m, T: r.d || api.deep(m) || .2, inner: thin, x: 0, y: 0, a: 0 };
      Floor.fresh(h, hs); hs.push(h); cur = null; floor.pick = h.key; keep(null);
    }
    function add(door, h, x, y, gap = false) {
      const like = cur && cur.door === door && cur.gap === gap ? cur : api.S().opens.find(r => !!r.door === door && !!r.gap === gap && r.w > 0 && r.h > 0) || (door ? { w: .9, h: 2.1 } : { w: 1.2, h: 1.2 });
      h ||= houseOf(zoom) || (above && floor.wall()) || houseOf(cur?.k) || gap && hs.find(h => h.inner) || hs[0]; floor.pick = floor.mark = ''; const w = Math.min(like.w, h.l), hh = Math.min(like.h, h.h), there = us.filter(o => o.k === h.key);
      const o = { w, h: hh, door, gap, t: h.r.t, m: h.m, k: h.key, x: x == null ? room(h, there, w) : clamp(snap(x - w / 2), 0, h.l - w), y: door ? 0 : y == null ? clamp(cur && cur.k === h.key ? cur.y : Math.min(2.1, h.h - .15) - hh, 0, h.h - hh) : snap(y - hh / 2) }; o.y = clamp(o.y, 0, top1(h, o));
      level(o, h); us.push(o); commit(o); fresh = cur; if (!above) paint();
    }
    const top1 = (h, o) => h.h - o.h;                // the highest place for an opening, also inside a gable
    // line up with the sill or head of a neighbour, or with the floor
    function level(o, h) { for (const y of [0, ...us.filter(q => q !== o && q.k === o.k).flatMap(q => [q.y, q.y + q.h - o.h])]) if (y >= 0 && y <= top1(h, o) + .001 && Math.abs(y - o.y) < .09) { o.y = +y.toFixed(3); return; } }
    const GO = {
      bare: () => { hs = hs.filter(h => !h.inner); us = []; cur = null; floor.pick = ''; keep(null); }, thick: () => build(false), thin: () => build(true), turn: () => { Floor.turn(floor.wall()); keep(null); }, drop: () => { const h = floor.wall(); hs = hs.filter(q => q !== h); us = us.filter(o => o.k !== h.key); keep(null); },
      adds: k => { adds = adds === k ? '' : k; controls(); },
      all: () => { zoom = ''; sel = null; draw(); }, win: () => add(false), door: () => add(true), hole: () => add(true, null, null, null, true),
      stairs: () => place('stairs'), col: () => place('col'), text: () => place('text'), rub: () => { marks.splice(marks.indexOf(floor.mark), 1); note(); }, spin: () => { const m = floor.mark; m.a = (m.a + 1) % 4; m.x = +(m.x + (m.w - m.h) / 2).toFixed(3); m.y = +(m.y + (m.h - m.w) / 2).toFixed(3); [m.w, m.h] = [m.h, m.w]; note(); },
      lays: () => { const b = Floor.frame(hs); lays = lays ? null : { w: +b.w.toFixed(2), d: +b.h.toFixed(2) }; controls(); },
      layout: k => { const { w, d } = lays; if (!(w >= 5 && w <= 80 && d >= 5 && d <= 80)) return document.getElementById(w >= 5 && w <= 80 ? 'ls-d' : 'ls-w').focus(); const b = Floor.frame(hs); ({ hs, us } = Floor.layout(k, w, d, stock(api.uid()), api.S().floor > 0)); for (const h of hs) { h.x = +(h.x + b.x).toFixed(3); h.y = +(h.y + b.y).toFixed(3); } marks = []; cur = null; lays = null; floor.pick = floor.mark = ''; keep(null); el.scrollIntoView({ block: 'start', behavior: 'smooth' }); },
      more: () => add(cur.door, null, null, null, cur.gap), less: () => { us.splice(us.indexOf(cur), 1); commit(null); },
      corners: () => { if (above) { const b = Floor.frame(hs); pins = { cv: sheet.cv, f: sheet.f, q: sheet.q.map(a => [...a]), plan: true, moved: true, typed: { ...sheet.typed }, w: +b.w.toFixed(2), d: +b.h.toFixed(2) }; stand(); return draw(); } const p = photos.get(zoom); pins = { cv: p.cv, q: p.q.map(a => [...a]), key: zoom }; stand(); draw(); },
      nophoto: () => { if (above) sheet = report = null; else photos.delete(zoom); draw(); }, example: () => { example(); }, unpin: () => { pins = null; made = ''; draw(); },
      pinned: () => {
        if (!proper(pins.q)) { err.textContent = t('cornersBad'); return; }
        if (pins.plan) {
          const { w, d } = pins, b = Floor.frame(hs); if (!(w >= 1 && d >= 1)) { document.getElementById(w >= 1 ? 'ps-d' : 'ps-w').focus(); return; }
          sheet = spread({ ...pins, moved: true, typed: { w: true, d: true } }, b); if (report) report = { ...report, guess: false };
          pins = null; sel = null; err.textContent = ''; if (Math.abs(w - b.w) > .011 || Math.abs(d - b.h) > .011) { Floor.resize(hs, us, w, d, marks); keep(null); } else draw(); return;
        }
        const h = houseOf(pins.key), w = Math.round(Math.min(1400, 900 * h.l / h.h)); photos.set(h.key, { cv: pins.cv, q: pins.q, url: straighten(pins.cv, pins.q, w, Math.max(40, Math.round(w * h.h / h.l))).toDataURL('image/jpeg', .85) });
        zoom = h.key; pins = null; sel = null; err.textContent = ''; draw();
      },
      scan: () => scan(), which: k => { if (sheet && !busy && +k !== report.at) lay(sheet, report.all[k], null, Floor.frame(hs), report.all, +k); }, halt: () => { halt(); draw(); },
      // one opening of known size sets the scale of the whole photographed wall
      fit: () => {
        const v = id => parseFloat(document.getElementById(id).value) || 0; stretch(v('fit-w') > 0 ? v('fit-w') / cur.w : 1, v('fit-h') > 0 ? v('fit-h') / cur.h : 1);
      }
    };
    function stretch(kx, ky) {
      if (kx === 1 && ky === 1) return; const h = houseOf(zoom), o = cur; api.remember(); h.r.l = snap(h.l * kx, .01); h.r.h = snap(h.h * ky, .01);
      for (const q of us) if (q.k === zoom) { q.x = snap(q.x * kx, .01); q.w = snap(q.w * kx, .01); q.y = snap(q.y * ky, .01); q.h = snap(q.h * ky, .01); }
      api.S().opens = group(api.S().opens, us); sel = o ? { j: o.j, u: o.u } : null; made = ''; api.changed();
    }
    bar.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { const id = b.dataset.g; GO[id](b.dataset.v); if (!bar.contains(document.activeElement)) bar.querySelector(`[data-g=${id}]${b.dataset.v ? `[data-v="${b.dataset.v}"]` : ''}`)?.focus({ preventScroll: true }); } });
    seg.addEventListener('click', e => { const v = e.target.closest('[data-v]')?.dataset.v; if (!v) return; api.S().view = v; halt(); pins = null; lays = null; sel = null; zoom = ''; made = ''; floor.pick = floor.mark = ''; draw(); api.store(); });
    bar.addEventListener('input', e => {
      const d = e.target.dataset; if (d.k) return; e.stopPropagation(); if (d.ps) { pins[d.ps] = parseFloat(e.target.value) || 0; (pins.typed ||= {})[d.ps] = true; return; } if (d.lay) { lays[d.lay] = parseFloat(e.target.value) || 0; return; }
      if (d.mark) { const m = floor.mark, s = e.target.value.trim(), v = parseFloat(s); if (d.mark === 's' ? !s : !(v >= .1 && v <= 50)) return; m[d.mark] = d.mark === 's' ? s : v; return note(e.target.id); } if (!d.pl || !cur) return;
      const v = parseFloat(e.target.value), h = houseOf(cur.k); if (!(v >= 0) || 'wh'.includes(d.pl) && !v) return;
      cur[d.pl] = d.pl === 'x' ? along(cur, clamp(v, 0, h.l - cur.w)) : d.pl === 'y' ? clamp(v, 0, top1(h, cur)) : Math.min(v, 100); commit(cur, e.target.id);
    });
    bar.addEventListener('change', e => { const { side, fl } = e.target.dataset, z = houseOf(zoom), v = parseFloat(e.target.value);
      if (fl) { e.stopPropagation(); const h = floor.wall(); if (!(v >= .3 && v <= 1000)) e.target.value = h[fl]; else if (v !== h[fl]) { if (fl === 'l') Floor.lengthen(h, v, hs, us); else h.h = v; const short = Math.abs(h[fl] - v) > .011; keep(null); if (short) err.textContent = t('noRoom'); } }
      else if (side) { e.stopPropagation(); if (v > 0) stretch(side === 'l' ? v / z.l : 1, side === 'h' ? v / z.h : 1); else e.target.value = z[side]; }
      else if (e.target.id === 'pin-wall') { pins.key = e.target.value; e.stopPropagation(); } else if ('file' in e.target.dataset) { e.stopPropagation(); open(e.target.files[0]); e.target.value = ''; } });

    // ---- moving things by hand ----
    const at = e => { const b = svg.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const hold = e => { if (e.target.closest('[data-un],[data-hd],.pin')) e.preventDefault(); };          // a finger on a window moves it, elsewhere it scrolls the page
    svg.addEventListener('touchstart', hold, { passive: false }); shot.addEventListener('touchstart', hold, { passive: false });
    const focus = () => over.querySelector('[data-un]')?.focus({ preventScroll: true });
    let held = false;                                                 // the click that ends a drag is not a tap on the wall
    svg.addEventListener('pointerdown', e => {
      held = false;
      const hd = e.target.closest('[data-hd]')?.dataset.hd, g = e.target.closest('[data-un]'); if (!hd && !g || e.button) return;
      e.preventDefault(); held = true; const o = hd ? cur : us[+g.dataset.un]; if (o !== cur) { cur = o; sel = { j: o.j, u: o.u }; paint(); controls(); }
      const s = F.s, a0 = F.at.get(o.k), p0 = at(e), was = { ...o }, gx = p0[0] - a0.x - o.x * s, gy = a0.base - o.y * s - p0[1]; let moved = false; svg.setPointerCapture(e.pointerId);
      const g0 = traced(o) ? .01 : .05;                                // 5 cm steps, or 1 cm over a photo
      const mv = ev => {
        const p = at(ev), dx = (p[0] - p0[0]) / s, dy = (p[1] - p0[1]) / s; if (!moved && Math.hypot(p[0] - p0[0], p[1] - p0[1]) < 4) return; moved = true; let h = houseOf(o.k);
        if (hd) {
          let l = was.x, r = was.x + was.w, b = was.y, u = was.y + was.h;
          if (hd[1] === 'l') l = clamp(snap(l + dx, g0), 0, r - .2); else r = clamp(snap(r + dx, g0), l + .2, h.l); if (hd[0] === 'b') b = clamp(snap(b - dy, g0), 0, u - .2); else u = clamp(snap(u - dy, g0), b + .2, h.h);
          Object.assign(o, { x: +l.toFixed(3), y: +b.toFixed(3), w: +(r - l).toFixed(3), h: +(u - b).toFixed(3) });
        } else {
          const to = hs.find(q => { const a = F.at.get(q.key); return a && p[0] > a.x - 8 && p[0] < a.x + q.l * s + 8 && p[1] > a.base - q.h * s - 20 && p[1] < a.base + 12 && o.w <= q.l + .001 && o.h <= q.h + .001; });
          if (to) { h = to; o.k = h.key; o.t = h.m === was.m ? was.t : h.r.t; o.m = h.m; }
          const a = F.at.get(o.k); o.x = clamp(snap((p[0] - gx - a.x) / s, g0), 0, h.l - o.w); o.y = clamp(snap((a.base - p[1] - gy) / s, g0), 0, top1(h, o)); level(o, h);
        }
        top();
      };
      const up = ev => { svg.removeEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) svg.removeEventListener(n, up); if (moved && ev.type === 'pointerup') commit(o); else { Object.assign(o, was); top(); } focus(); };
      svg.addEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) svg.addEventListener(n, up);
    });
    svg.addEventListener('click', e => {
      if (held) { held = false; return; }
      const f = e.target.closest('[data-house]'), z = e.target.closest('[data-zoom]'); if (z) { zoom = z.dataset.zoom; sel = null; return draw(); }
      if (f) { const h = houseOf(f.dataset.house), a = F.at.get(h.key), p = at(e); return add(false, h, (p[0] - a.x) / F.s, (a.base - p[1]) / F.s); }
      if (e.target === svg || e.target.closest('.ground')) { if (cur) { sel = null; draw(); } }
    });
    svg.addEventListener('keydown', e => {
      const z = e.target.closest('[data-zoom]'), g = e.target.closest('[data-un]'), enter = e.key === 'Enter' || e.key === ' ';
      if (z && enter) { e.preventDefault(); zoom = z.dataset.zoom; sel = null; draw(); bar.querySelector('[data-g=all]')?.focus({ preventScroll: true }); }
      const d = { ArrowLeft: [-.05, 0], ArrowRight: [.05, 0], ArrowUp: [0, .05], ArrowDown: [0, -.05] }[e.key], del = e.key === 'Delete' || e.key === 'Backspace'; if (!g || !d && !del && !enter) return;
      e.preventDefault(); const o = us[+g.dataset.un], h = houseOf(o.k); if (del) { us.splice(us.indexOf(o), 1); return commit(null); }
      if (d) { o.x = clamp(snap(o.x + d[0], .01), 0, h.l - o.w); o.y = clamp(snap(o.y + d[1], .01), 0, top1(h, o)); commit(o, 'key'); } else { sel = { j: o.j, u: o.u }; draw(); } focus();
    });

    // ---- photo ----
    async function load(f) { const url = URL.createObjectURL(f), im = new Image(); im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); } return im; }
    // the photo under the plan. m: how much around the house is kept, as a share of its size
    function spread({ cv, f, q, w, d, moved, typed }, b) { const m = .07, px = Math.round(Math.min(1500, 1100 * w / d)); return { cv, f, q, moved, typed, x: b.x - w * m, y: b.y - d * m, w: w * (1 + 2 * m), h: d * (1 + 2 * m), url: straighten(cv, q, px, Math.max(40, Math.round(px * d / w)), m).toDataURL('image/jpeg', .85) }; }

    // ---- reading a plan ----
    function halt() { busy?.abort(); busy = null; }
    // the size of the house, where somebody has typed it
    const typed = from => { const b = Floor.frame(hs), now = pins?.plan ? pins : { w: +b.w.toFixed(2), d: +b.h.toFixed(2) }, g = {}; for (const k of ['w', 'd']) if (from.typed?.[k] && now[k] >= 1 && now[k] <= 200) g[k] = now[k]; return g.w || g.d ? g : null; };
    // reading it here, without anybody's help: reader.js on a thread of its own, or on the page where that is not allowed
    const script = f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(f, HERE); s.onload = ok; s.onerror = no; document.head.append(s); }); let readers = null;
    async function reader(args, signal) {
      try { return await new Promise((ok, no) => { const w = new Worker(new URL('reader.js', HERE)), end = f => v => { w.terminate(); f(v); }; w.onmessage = e => end(ok)(e.data); w.onerror = end(no); signal.addEventListener('abort', end(no)); w.postMessage(args); }); }
      catch (e) { if (signal.aborted) throw e; await (readers ||= Promise.all(['reader.js', 'glyphs.js'].map(script))); if (!Reader.ready) Reader.learn(GLYPHS); await new Promise(r => setTimeout(r, 60)); return Reader.read(...args); }
    }
    async function scan() {
      const from = pins?.plan ? pins : sheet; if (!from || busy) return; const b = Floor.frame(hs), size = typed(from), mine = busy = new AbortController(); err.textContent = ''; draw();
      try {
        const im = await load(from.f), k = Math.min(1, 2300 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas'), c = cv.getContext('2d'), w = cv.width = Math.round(im.naturalWidth * k), h = cv.height = Math.round(im.naturalHeight * k); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.drawImage(im, 0, 0, w, h);
        const [data] = await Promise.all([reader([{ width: w, height: h, data: c.getImageData(0, 0, w, h).data }, { given: size, quad: from.moved ? from.q.map(p => [p[0] * w / from.cv.width, p[1] * h / from.cv.height]) : null }], mine.signal), typeof Scan === 'undefined' ? script('scan.js') : 0]); if (busy !== mine) return;
        if (data && lay(from, data, size, b, data.plans, data.at)) return;
      } catch { if (busy !== mine) return; }
      busy = null; draw(); err.textContent = t('rdNone');
    }
    // one plan of the sheet onto this floor. A sheet may show several, one for every floor
    function lay(from, data, size, b, all, at) {
      const o = api.uid(), got = Scan.build(data, stock(o), size); if (!got) return false;
      const i = data.info, T = Math.round(i.thick * 1000), now = Math.round((api.deep(got.hs.find(h => !h.inner)?.m) || 0) * 1000), same = i.rooms.filter(r => r.written && Math.abs(r.area / r.written - 1) < .05).length; got.found = { ...got.found, own: true, guess: !size && i.how === 'guess', size: /^(dims|sizes|areas)$/.test(i.how) ? [got.w, got.d] : null, all, at, same, depth: i.how !== 'guess' && now && Math.abs(T / now - 1) > .25 ? [T, now] : null };
      busy = null; fill({ ...from, moved: false }, got, o, b); return true;
    }
    // what was read takes the place of the walls on this floor, at the same corner. "Undo" brings them back
    function fill(from, got, o, b) {
      const q = from.moved ? from.q : got.corners?.map(p => [p[0] * from.cv.width, p[1] * from.cv.height]), to = (m, k) => +(m + b[k]).toFixed(3);
      ({ hs, us } = got); for (const h of hs) { h.x = to(h.x, 'x'); h.y = to(h.y, 'y'); } const all = got.marks.map(m => ({ id: api.uid(), ...m, x: to(m.x, 'x'), y: to(m.y, 'y') })); marks = all.filter(m => !noted(m)); facts = all.filter(noted);
      sheet = q && proper(q) ? spread({ ...from, q, w: got.w, d: got.d }, b) : null; report = { ...got.found, o: o + 'w' }; pins = lays = cur = null; floor.pick = floor.mark = ''; keep(null); el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    // a drawn plan that comes with the program, to try the reading without a photo of one's own
    async function example() {
      const im = new Image(); im.src = 'img/plan.png'; try { await im.decode(); } catch { err.textContent = t('photoBad'); return; }
      const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext('2d').drawImage(im, 0, 0); open(await new Promise(ok => cv.toBlob(ok)));
    }
    async function open(f) {
      if (!f) return; let im; halt(); report = null;
      try { im = await load(f); } catch { err.textContent = t('photoBad'); return; }
      const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k); const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(im, 0, 0, cv.width, cv.height);
      const w = cv.width, h = cv.height, b = above && Floor.frame(hs); pins = { cv, f, plan: above, w: +b.w?.toFixed(2), d: +b.h?.toFixed(2), q: [[.15, .2], [.85, .2], [.85, .8], [.15, .8]].map(p => [p[0] * w, p[1] * h]), key: zoom || cur?.k || hs[0].key }; err.textContent = ''; stand(); draw();
      el.scrollIntoView({ block: 'start', behavior: 'smooth' }); if (above) scan();
    }
    function stand() {
      shot.innerHTML = `<svg viewBox="0 0 ${pins.cv.width} ${pins.cv.height}" preserveAspectRatio="none" aria-hidden="true"><path/></svg>${pins.q.map((_, i) => `<button class="pin" data-pin="${i}" aria-label="${t('corner')} ${i + 1}"></button>`).join('')}<canvas class="lens" width="132" height="132" hidden></canvas>`; shot.prepend(pins.cv);
    }
    function outline() {
      const { q, cv } = pins; shot.querySelector('path').setAttribute('d', 'M' + q.map(p => p.join(' ')).join('L') + 'Z');
      shot.querySelectorAll('.pin').forEach((b, i) => { b.style.left = q[i][0] / cv.width * 100 + '%'; b.style.top = q[i][1] / cv.height * 100 + '%'; });
    }
    const put = (i, x, y) => { pins.moved = true; pins.q[i] = [clamp(x, 0, pins.cv.width), clamp(y, 0, pins.cv.height)]; err.textContent = ''; outline(); };
    shot.addEventListener('pointerdown', e => {
      const b = e.target.closest('.pin'); if (!b || e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); b.setPointerCapture(e.pointerId);
      const i = +b.dataset.pin, box = pins.cv.getBoundingClientRect(), k = pins.cv.width / box.width, [x0, y0] = pins.q[i], lens = shot.querySelector('.lens'), c = lens.getContext('2d');
      // a magnified view of the spot, because the finger covers it
      const look = () => { const [x, y] = pins.q[i], r = 33 * k; c.fillStyle = '#15212c'; c.fillRect(0, 0, 132, 132); c.drawImage(pins.cv, x - r, y - r, 2 * r, 2 * r, 0, 0, 132, 132); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(66, 50); c.lineTo(66, 82); c.moveTo(50, 66); c.lineTo(82, 66); c.stroke(); c.strokeStyle = '#c23c1c'; c.lineWidth = 1.4; c.stroke(); lens.className = 'lens' + (x < pins.cv.width / 2 ? ' far' : ''); };
      lens.hidden = false; look(); const mv = ev => { put(i, x0 + (ev.clientX - e.clientX) * k, y0 + (ev.clientY - e.clientY) * k); look(); };
      const up = () => { b.removeEventListener('pointermove', mv); lens.hidden = true; }; b.addEventListener('pointermove', mv); b.addEventListener('pointerup', up, { once: true }); b.addEventListener('pointercancel', up, { once: true });
    });
    shot.addEventListener('keydown', e => { const b = e.target.closest('.pin'), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!b || !d) return; e.preventDefault(); const i = +b.dataset.pin, k = pins.cv.width / 400; put(i, pins.q[i][0] + d[0] * k, pins.q[i][1] + d[1] * k); });

    const ro = new ResizeObserver(() => { const y = above ? plot : yard; if (!y.hidden && y.clientWidth !== wide) draw(); }); ro.observe(el);
    return { draw, rooms, clear() { sel = null; made = ''; if (floor.pick && !hs.some(h => h.key === floor.pick)) floor.pick = ''; }, mark(m) { if (mark?.k === m?.k && mark?.i === m?.i) return; mark = m; if (!yard.hidden) paint(); else if (!plot.hidden) floor.paint(wide); } };
  }
  return { mount, said, houses, measured, indoors, pieces, group, flow, square, proper, room };
})();
if (typeof module !== 'undefined') module.exports = Plan;
