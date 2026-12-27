// From a plan that was read (reader.js) to walls, openings and marks.
// The answer is taken as a sketch: lines are straightened, the outline is closed, loose ends are taken to the nearest wall. Anything odd in it is dropped.
const Scan = (() => {
  const F = typeof Floor === 'undefined' ? require('./floor.js') : Floor;
  const clamp = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v)), r2 = v => +v.toFixed(2);
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], less = (a, b) => [a[0] - b[0], a[1] - b[1]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const unit = (a, b) => { const l = far(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

  // ---- the answer, cleaned ----
  const val = v => typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? parseFloat(v) : NaN;
  const list = (v, n, max) => (Array.isArray(v) ? v : []).slice(0, max).filter(r => Array.isArray(r) && r.length >= n).map(r => r.map(val)).filter(r => r.slice(0, n).every(x => Math.abs(x) < 1e6));
  const size = P => { const x = P.map(p => p[0]), y = P.map(p => p[1]); return { x: Math.min(...x), y: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) }; };
  // nearly level and upright sides become exact, steps under 25 cm (12 where the drawing was measured) and needless corners go
  // on: positions known from the drawing, [across, down]. A corner that stands on one of them stays there
  function tidy(P, least = .25, on = [[], []]) {
    const n = P.length, id = [0, 1].map(() => P.map((_, i) => i)), root = (a, i) => { while (a[i] !== i) i = a[i]; return i; };
    P.forEach((p, i) => { const j = (i + 1) % n, q = P[j], d = [Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])], tiny = Math.hypot(...d) < least; for (const k of [0, 1]) if (tiny || d[k] <= .07 * d[1 - k]) id[k][root(id[k], i)] = root(id[k], j); });
    let Q = P.map((_, i) => [0, 1].map(k => { let s = 0, w = 0; P.forEach((p, j) => { if (root(id[k], j) !== root(id[k], i)) return; const q = P[(j + 1) % n], o = P[(j + n - 1) % n], l = 1e-6 + [q, o].reduce((l, z) => l + (Math.abs(z[k] - p[k]) <= .07 * Math.abs(z[1 - k] - p[1 - k]) ? far(z, p) ** 2 : 0), 0) * (on[k].some(v => Math.abs(v - p[k]) < .002) ? 1e4 : 1); s += p[k] * l; w += l; }); const v = s / w, m = on[k].reduce((b, q) => Math.abs(q - v) < Math.abs(b - v) ? q : b, 1e9); return Math.abs(m - v) < .012 ? m : r2(v); }));       // long sides stay where they are
    for (let go = true; go && Q.length > 2;) { go = false; for (let i = 0; i < Q.length; i++) { const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length]; if (far(a, b) < .011 || Math.abs(cross(less(b, a), less(c, b))) < .02 * far(a, c) + 1e-6) { Q.splice(i, 1); go = true; break; } } }
    if (Q.length < 3) return null; const area = Q.reduce((s, p, i) => s + cross(p, Q[(i + 1) % Q.length]), 0) / 2; if (Math.abs(area) < 1) return null; if (area < 0) Q.reverse();
    const side = (a, b, p) => Math.sign(cross(less(b, a), less(p, a)));
    for (let i = 0; i < Q.length; i++) for (let j = i + 2; j < Q.length; j++) { if (!i && j === Q.length - 1) continue; const [a, b, c, d] = [Q[i], Q[i + 1], Q[j], Q[(j + 1) % Q.length]]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return null; } return Q;
  }
  // only level and upright walls are supported: a side at an angle becomes two that meet at a right angle
  const square = P => { const sides = P.flatMap((p, i) => { const q = P[(i + 1) % P.length]; return Math.abs(p[0] - q[0]) < .002 || Math.abs(p[1] - q[1]) < .002 ? [p] : [p, [q[0], p[1]]]; }); return sides.length === P.length ? P : tidy(sides); };
  // where a line enters and leaves a wall
  function through(Q, S, u) { const t = []; Q.forEach((a, i) => { const v = less(Q[(i + 1) % 4], a), c = cross(u, v); if (Math.abs(c) < 1e-9) return; const k = cross(less(a, S), u) / c; if (k > -1e-6 && k < 1 + 1e-6) t.push(cross(less(a, S), v) / c); }); return t.length > 1 ? [Math.min(...t), Math.max(...t)] : null; }

  // What is written on a drawing is exact, the rest was measured in pixels and is off by a centimetre or two: walls of one kind come out 15.0 to 15.8 cm
  // thick, equal windows 1.94 and 1.96 m from their corners. Drawings are made in round numbers, so what was measured goes to the round number that fits.
  function neat(data) {
    const px = val(data.info?.blur), way = r => Math.abs(r[3] - r[1]) <= .09 * Math.abs(r[2] - r[0]) ? 0 : Math.abs(r[2] - r[0]) <= .09 * Math.abs(r[3] - r[1]) ? 1 : 2, far2 = r => Math.hypot(r[2] - r[0], r[3] - r[1]); if (!Array.isArray(data.sides) || !(px > 0) || data.dims !== 'written') return data;
    const tol = clamp(1.2 * px, .008, .025), to = (v, step) => +(Math.round(v / step) * step).toFixed(4), sides = list(data.sides, 5, 200).map(r => [...r]), walls = list(data.walls, 5, 150).map(r => [...r]), kinds = [], d = { ...data, sides, walls };
    // a written position stays where it is: the inner face of an outer wall keeps its wall as thick as it is, one face of an inner wall is kept while the wall gets thicker or thinner
    const sure = (k, v) => list(data.lines?.[k], 1, 400).some(r => r.length > 1 && r[1] < 900 && Math.abs(r[0] - v) < .003), edge = [0, 1].map(k => list(data.outline, 2, 80).map(p => p[k]));
    for (const r of sides) { const k = 1 - way(r), c = (r[k] + r[k + 2]) / 2; if (k >= 0) for (const v of [c - r[4] / 2, c + r[4] / 2]) if (!edge[k].some(e => Math.abs(e - v) < .012) && sure(k, v)) r[5] = 1; }
    for (const r of walls) { const k = 1 - way(r), c = (r[k] + r[k + 2]) / 2, s = k < 0 || r[5] || sure(k, c) ? 0 : sure(k, c - r[4] / 2) ? 1 : sure(k, c + r[4] / 2) ? -1 : 0; if (s) r.face = [k, c - s * r[4] / 2, s]; }
    for (const rows of [sides, walls]) { const all = rows.filter(r => r[4] >= .04).sort((a, b) => a[4] - b[4]); all.forEach((r, i) => { if (!i || r[4] - all[i - 1][4] > Math.max(.012, px) || r[4] - kinds.at(-1).of[0][4] > 2 * tol + .004) kinds.push({ of: [] }); kinds.at(-1).of.push(r); }); }
    for (const k of kinds) { const sure = k.of.filter(r => r[5]).map(r => r[4]).sort((a, b) => a - b), l = k.of.reduce((s, r) => s + far2(r), 0); k.free = k.of.filter(r => !r[5]); k.T = k.of.reduce((s, r) => s + r[4] * far2(r), 0) / l; k.set = v => k.free.forEach(r => { r[4] = v; if (r.face) { const [i, p, s] = r.face; r[i] = r[i + 2] = p + s * v / 2; } }); k.v = sure.length ? sure[sure.length >> 1] : data.info.feet ? +k.T.toFixed(3) : to(k.T, .01); if (sure.length || data.info.feet) k.done = 1; k.set(k.v); }
    // the areas written in the rooms tell the thickness: 10.64 m² is 2.8 by 3.8 m, and that leaves 15 cm for the outer wall and 10 for the inner one
    const said = list(data.facts, 6, 120).filter(f => f[2] > 0 && f[3] > 0).length, open = kinds.filter(k => !k.done && k.free.length).sort((a, b) => b.free.reduce((s, r) => s + far2(r), 0) - a.free.reduce((s, r) => s + far2(r), 0)).slice(0, 4);
    if (said > 1 && open.length) {
      const fake = thin => ({ r: {}, m: {}, T: thin ? .1 : .3, h: 2.7, inner: thin }), score = () => { const b = make({ ...d, windows: [], doors: [], gaps: [], rooms: [] }, fake), l = b ? b.marks.filter(m => m.v).map(m => Math.abs(m.g - m.v)) : []; return { v: l.reduce((s, e) => s + 1 / (1 + (e / .02) ** 2), 0), n: l.length, hit: l.filter(e => e < .016).length }; };
      const was = score(), step = walls.length > 30 ? .01 : .005, some = k => { const l = []; for (let t = to(k.T - .02, step); t <= k.T + .02; t = +(t + step).toFixed(3)) if (t >= .04) l.push(t); return l; }, worth = (k, t) => .05 * (Math.abs(t * 100 - Math.round(t * 100)) < 1e-6) - 8 * Math.abs(t - k.T); let now = was;
      // the two kinds there is most of go together: a wrong outer wall can be made up for by a wrong inner one
      const pick = ks => { let best = { v: -9 }; const go = (i, t) => { if (i < ks.length) { for (const x of some(ks[i])) { ks[i].set(x); go(i + 1, [...t, x]); } return; } const s = score(), v = s.v + ks.reduce((v, k, i) => v + worth(k, t[i]), 0); if (v > best.v) best = { v, t, s }; }; go(0, []); if (best.t) { ks.forEach((k, i) => k.set(best.t[i])); now = best.s; } };
      pick(open.slice(0, 2)); for (const k of open.slice(2)) pick([k]);
      if (!(now.v > was.v + .75 && now.hit >= Math.max(2, .4 * now.n))) for (const k of open) k.set(k.v);
    }
    // windows and doors: in steps of 5 cm from the corner of the house when nearly all of them stand like that, else to the centimetre. An edge that is written stays
    const rows = [...sides, ...walls].filter(r => way(r) < 2), five = v => Math.abs(v * 20 - Math.round(v * 20)) < 1e-6, items = [];
    // widths that are not written, o[5] is what was measured: openings that differ by less than can be seen on the picture are of one kind and get one width, a written one if it is among them
    const alike = os => { const all = os.filter(o => o[2] > 0).map(o => ({ o, w: o[5] || o[2] })).sort((a, b) => a.w - b.w), sets = all.map(q => [q]), most = clamp(4.5 * px, .02, .045); for (;;) { let at = -1, less = most; for (let i = 1; i < sets.length; i++) { const l = sets[i].at(-1).w - sets[i - 1][0].w; if (l <= less) { less = l; at = i; } } if (at < 0) break; sets[at - 1].push(...sets.splice(at, 1)[0]); }
      // the lines round an opening take a little from every width. When three kinds or more come out short of steps of 5 cm by the same bit, that bit is given back
      const mean = l => l.reduce((v, q) => v + q.w, 0) / l.length, kinds = data.info.feet ? [] : sets.filter(s => s.every(q => q.o[5])).map(mean); let more = 0; if (kinds.length > 2) { const off = v => Math.max(...kinds.map(m => Math.abs(to(m + v, .05) - m - v))); let low = off(0) - .004; for (let v = .002; v < .0275; v += .001) if (off(v) < Math.min(low, .0065)) { low = off(v); more = v; } }
      for (const s of sets) { const free = s.filter(q => q.o[5]); if (!free.length) continue; const set = s.filter(q => !q.o[5]).map(q => q.w), m = mean(free) + more, v = set.length ? set.reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a) : data.info.feet ? +m.toFixed(3) : Math.abs(to(m, .05) - m) <= clamp(1.6 * px + .008, .02, .025) ? to(m, .05) : to(m, .01); for (const q of free) q.o[2] = v; } return os; };
    for (const key of ['windows', 'doors', 'gaps']) d[key] = alike(list(data[key], 3, 150).map(r => { const o = [...r]; while (o.length < 6) o.push(0); return o; })).map(o => {
      const raw = o[5] || o[2]; let best = null, near = .3; for (const w of rows) { const k = way(w), c = (w[1 - k] + w[3 - k]) / 2, a = Math.min(w[k], w[2 + k]), b = Math.max(w[k], w[2 + k]), m = Math.hypot(o[1 - k] - c, Math.max(a - o[k], o[k] - b, 0)); if (m < near) { near = m; best = k; } } if (best === null) return o;
      const l = o[best] - raw / 2, r = o[best] + raw / 2, A = sure(best, l), B = sure(best, r), a = o[best] - o[2] / 2; if (A || B) { if (A && B) o[2] = +raw.toFixed(3); else o[best] = A ? l + o[2] / 2 : r - o[2] / 2; return o; }
      items.push({ o, k: best, a, at: to(a, .05), ok: five(o[2]) && Math.abs(to(a, .05) - a) <= tol }); return o;
    });
    const grid = !data.info.feet && items.length > 2 && items.filter(q => q.ok).length >= .8 * items.length; for (const { o, k, a, at, ok } of items) { o[k] = +((grid && ok ? at : to(a, .01)) + o[2] / 2).toFixed(4); o[6] = 1; }
    return d;
  }
  // wall(thin) gives what every wall of that kind has: r, m, T, h, inner. Returns null when there is no plan in the answer
  const build = (data, wall, given) => make(data && typeof data === 'object' && !given ? neat(data) : data, wall, given);
  function make(data, wall, given) {
    if (!data || typeof data !== 'object' || data.plan === false) return null;
    let raw = list(data.outline, 2, 80).map(p => p.slice(0, 2)); if (raw.length < 3) return null;
    const b0 = size(raw), mm = Math.max(b0.w, b0.h) > 400 ? .001 : 1; if (!(b0.w * mm >= 1.5 && b0.h * mm >= 1.5)) return null;       // millimetres in spite of the request
    const kx = given?.w ? given.w / b0.w : given?.d ? given.d / b0.h : mm, ky = given?.d ? given.d / b0.h : kx, X = v => (v - b0.x) * kx, Y = v => (v - b0.y) * ky, K = Math.sqrt(kx * ky);
    const known = [X, Y].map((f, k) => given ? [] : list(data.lines?.[k], 1, 400).map(r => ({ v: f(r[0]), at: r.length > 1 && r[1] < 900 ? (k ? X : Y)(r[1]) : null }))), on = known.map(l => l.filter(q => q.at !== null).map(q => q.v)), fine = known.some(l => l.length) ? v => Math.abs(v - r2(v)) < .0016 ? r2(v) : +v.toFixed(3) : r2, sits = (k, v) => known[k].some(q => Math.abs(q.v - v) < .003);
    const exact = Array.isArray(data.sides), thick = v => v * K >= .04 && v * K <= 1.5 ? fine(v * K) : 0; let P = tidy(raw.map(p => [X(p[0]), Y(p[1])]), exact ? .12 : .25, on); P = P && square(P); if (!P) return null;
    { const b = size(P), w = given?.w || fine(b.w), d = given?.d || fine(b.h); P = P.map(p => [fine((p[0] - b.x) * w / b.w), fine((p[1] - b.y) * d / b.h)]); }

    const hs = [], stand = (h, A, B) => { const u = unit(A, B), o = h.inner ? 0 : h.T / 2; F.aim(h, add(A, [-u[1], u[0]], o), add(B, [-u[1], u[0]], o)); return h; }, up = thin => { const h = { ...wall(thin), key: 'new' + hs.length + '/0', n: 0, no: hs.length + 1, x: 0, y: 0, a: 0, l: 1 }; hs.push(h); return h; };
    // how thick the drawing has the outer wall between two corners
    const faces = list(data.sides, 5, 200).map(r => ({ A: [X(r[0]), Y(r[1])], B: [X(r[2]), Y(r[3])], T: thick(r[4]) })).filter(f => f.T), usual = faces.length ? thick(data.info?.thick) || faces[0].T : 0;
    const drawn = (p, q) => { const u = unit(p, q), n = [-u[1], u[0]], l = far(p, q), by = new Map(); for (const f of faces) { if (Math.abs(cross(u, unit(f.A, f.B))) > .08) continue; const v = Math.abs(dot(less(f.A, p), n)), [a, b] = [f.A, f.B].map(e => dot(less(e, p), u)).sort((a, b) => a - b), on = Math.min(b, l) - Math.max(a, 0); if (v < f.T / 2 + .15 && on > 0) by.set(f.T, (by.get(f.T) || 0) + on); } const best = [...by].sort((a, b) => b[1] - a[1])[0]; return best && best[1] > .3 * l ? best[0] : usual; }, as = (h, T) => { if (T) h.T = h.r.d = T; return h; };
    P.forEach((p, i) => {                                               // at an inward corner one wall runs on to close it
      let q = P[(i + 1) % P.length]; const z = P[(i + 2) % P.length], u = unit(p, q), v = unit(q, z), h = as(up(false), drawn(p, q)); if (cross(u, v) < -.99 && (Math.abs(u[0]) < 1e-6 || Math.abs(u[1]) < 1e-6)) q = add(q, u, h.T); F.aim(h, q, p);
    });
    const outer = [...hs];

    // openings first: a gap in a wall may only be a door
    const holes = [['windows', false, false], ['doors', true, false], ['gaps', true, true]].flatMap(([k, door, gap]) => list(data[k], 3, 150).map(r => ({ c: [X(r[0]), Y(r[1])], w: r[2] * K, tall: r[3] * mm, door, gap, s: r[4], free: r[6] }))).filter(o => o.w >= .2 && o.w <= 12);

    let inner = list(data.walls, 4, 150).map(r => { const A = [X(r[0]), Y(r[1])], B = [X(r[2]), Y(r[3])], d = less(B, A), way = Math.abs(d[1]) <= .09 * Math.abs(d[0]) ? 0 : Math.abs(d[0]) <= .09 * Math.abs(d[1]) ? 1 : 2; return { A, B, way, l: far(A, B), thick: r[4] * K >= .22 && r[4] * K < 1.5, T: exact ? thick(r[4]) : 0 }; }).filter(w => w.l >= .3);
    // an outer wall listed again
    inner = inner.filter(w => { const u = unit(w.A, w.B), m = add(w.A, less(w.B, w.A), .5); return !outer.some(h => Math.abs(cross(F.axis(h).u, u)) < .12 && F.inside(h, m, .06)); });
    const straight = [];                                                // inner walls at an angle are left out
    for (const way of [0, 1]) {                                         // c: where the wall stands, a..b: from where to where
      const all = inner.filter(w => w.way === way).map(w => ({ way, thick: w.thick, T: w.T, l: w.l, c: (w.A[1 - way] + w.B[1 - way]) / 2, a: Math.min(w.A[way], w.B[way]), b: Math.max(w.A[way], w.B[way]) })).sort((p, q) => p.c - q.c);
      for (let i = 0, j; i < all.length; i = j) { for (j = i + 1; j < all.length && all[j].c - all[i].c < .09;) j++; const g = all.slice(i, j), set = g.filter(w => [0, w.T / 2, -w.T / 2].some(o => sits(1 - way, w.c + o))), of = set.length ? [set.reduce((a, b) => b.l > a.l ? b : a)] : g, c = (set.length ? fine : r2)(of.reduce((s, w) => s + w.c * w.l, 0) / of.reduce((s, w) => s + w.l, 0)); g.forEach(w => w.c = c); g.sort((p, q) => p.a - q.a);
        for (const w of g) { const p = straight.at(-1), hole = p && holes.some(o => Math.abs(o.c[1 - way] - c) < .35 && o.c[way] > p.b - .1 && o.c[way] < w.a + .1 && w.a - p.b < o.w + .5); if (p && p.way === way && p.c === c && p.thick === w.thick && (w.a - p.b < .15 || hole)) p.b = Math.max(p.b, w.b); else straight.push(w); } }
    }
    const lines = [...straight.map(w => { const at = v => w.way ? [w.c, v] : [v, w.c]; return { thick: w.thick, T: w.T, A: at(w.a), B: at(w.b) }; })].map(w => { const h = stand(as(up(!w.thick), w.T), w.A, w.B); return { ...w, h, u: unit(w.A, w.B), l: far(w.A, w.B) }; });
    // ends go to the near face of the wall they meet, or round the corner when both walls end there
    const ends = lines.map(w => [0, 1].map(e => {
      let to = e ? w.l : 0, best = .45; const from = to, s = e ? 1 : -1;
      for (const h of hs) {
        if (h === w.h || h.inner && !w.h.inner || Math.abs(cross(w.u, F.axis(h).u)) < .25) continue; const own = outer.includes(h), c = through(F.quad(h, own ? .1 : .3, own ? .1 : .3), w.A, w.u); if (!c) continue;
        const [near, back] = e ? c : [c[1], c[0]], short = (near - from) * s, past = (from - back) * s, d = short > 0 ? short : past > 0 ? past * 1.6 : 0; if (d >= best - 1e-6) continue;
        const t = F.along(h, add(w.A, w.u, (near + back) / 2)); best = d; to = !own && h.inner === w.h.inner && (t < .25 || t > h.l - .25) ? back : near;
      }
      return to;
    }));
    const lost = new Set(); lines.forEach((w, i) => { const [a, b] = ends[i], l = Math.ceil((b - a) * 100 - .01) / 100; if (l < .3) lost.add(w.h); else stand(w.h, add(w.A, w.u, a), add(w.A, w.u, a + l)); });
    const walls = hs.filter(h => !lost.has(h)); walls.forEach((h, i) => h.no = i + 1);

    const us = []; for (const o of holes) {
      let h = null, best = .6; for (const q of walls) { const A = F.axis(q), d = less(o.c, A.S), t = dot(d, A.u), v = dot(d, A.n), m = Math.hypot(Math.max(A.lo - v, v - A.hi, 0), Math.max(-t, t - q.l, 0)) + (q.inner && !o.door ? .2 : 0); if (m < best - 1e-9) { best = m; h = q; } } if (!h) continue;
      const w = fine(Math.min(o.w, h.l)), p = clamp((o.free ? r2 : fine)(F.along(h, o.c) - w / 2), 0, h.l - w), tall = r2(clamp(o.tall >= .3 && o.tall <= 6 ? o.tall : o.door ? 2.1 : 1.2, .3, h.h)); if (us.some(q => q.k === h.key && Math.min(q.p + q.w, p + w) - Math.max(q.p, p) > Math.min(q.w, w) / 2)) continue;
      us.push({ j: 0, u: 0, w, h: tall, door: o.door, gap: o.gap, t: h.r.t, m: h.m, k: h.key, p, free: o.free, ...(o.door && !o.gap && o.s ? { s: o.s } : {}), x: +F.from(h, p, w).toFixed(3), y: o.door ? 0 : r2(clamp(Math.max(2.1, tall) - tall, 0, h.h - tall)) });
    }
    // both halves of a wall alike but for the measuring: then they are alike
    for (const h of walls) { const l = us.filter(o => o.k === h.key).sort((a, b) => a.p - b.p), g = l.map((o, i) => o.p - (i ? l[i - 1].p + l[i - 1].w : 0)); if (!l.length || !l.every(o => o.free)) continue; g.push(h.l - l.at(-1).p - l.at(-1).w); if (!g.every((v, i) => Math.abs(v - g[g.length - 1 - i]) < .032) || !l.every((o, i) => Math.abs(o.w - l[l.length - 1 - i].w) < .001)) continue; let at = 0; l.forEach((o, i) => { at += (g[i] + g[g.length - 1 - i]) / 2; o.p = at; o.x = +F.from(h, o.p, o.w).toFixed(3); at += o.w; }); }
    for (const o of us) { delete o.p; delete o.free; }

    const { w: W, h: D } = size(P), box = (r, a, b) => { const w = r2(clamp(r[2] * kx, a, b)), h = r2(clamp(r[3] * ky, a, b)); return { x: r2(clamp(X(r[0]), 0, W - w)), y: r2(clamp(Y(r[1]), 0, D - h)), w, h }; }, marks = [];
    for (const r of list(data.stairs, 4, 6)) if (r[2] * kx > .4 && r[3] * ky > .4) { const b = box(r, .5, 12); marks.push({ k: 'stairs', a: b.w > b.h ? 1 : 0, s: '', ...b }); }
    for (const r of list(data.columns, 4, 40)) if (r[2] > 0 && r[3] > 0) marks.push({ k: 'col', a: 0, s: '', ...box(r, .1, 2) });
    const rs = F.rooms(walls), named = (Array.isArray(data.rooms) ? data.rooms : []).slice(0, 60).filter(r => Array.isArray(r) && Number.isFinite(val(r[1])) && Number.isFinite(val(r[2]))).map(r => ({ s: typeof r[0] === 'string' ? r[0].replace(/\s+/g, ' ').trim().slice(0, 24) : '', x: r2(X(val(r[1]))), y: r2(Y(val(r[2]))) })); let open = 0;
    for (const r of named) if (!rs.some(q => q.has(r.x + .0013, r.y + .0017))) open++; else if (r.s) marks.push({ k: 'text', a: 0, s: r.s, x: r.x, y: r.y, w: 0, h: 0 });
    // what the drawing says about a room: v m² with p decimals, z its two sides. g: the area it has here, as long as that holds nothing was moved
    const facts = list(data.facts, 6, 120).map(r => ({ x: fine(X(r[0])), y: fine(Y(r[1])), v: r[2], p: r[3], z: r.slice(4, 6) })); for (const q of rs) {
      const l = facts.filter(f => q.has(f.x + .0013, f.y + .0017)), A = l.filter(f => f.v > 0), Z = l.filter(f => f.z[0] > 0 && f.z[1] > 0), v = A.reduce((s, f) => s + f.v, 0), ok = v > 0 && Math.abs(q.area / v - 1) < (A.length > 1 ? .08 : .17), z = Z.length === 1 && Math.abs(Z[0].z[0] / q.w - 1) < .08 && Math.abs(Z[0].z[1] / q.h - 1) < .08 ? Z[0].z : null;
      if (ok || z) marks.push({ k: 'fact', a: 0, s: '', x: l[0].x, y: l[0].y, w: 0, h: 0, g: +q.area.toFixed(3), ...(ok ? { v: +v.toFixed(3), p: Math.max(...A.map(f => f.p)) } : {}), ...(z ? { z } : {}) }); }
    // the row of written sizes on each side of the house, where both ends are at a wall: the one that covers most, its gaps filled from the others
    if (!given) for (const up of [0, 1]) for (const e of [-1, 1]) {
      const f = up ? Y : X, g = up ? X : Y, L = up ? D : W, edge = e < 0 ? 0 : up ? W : D, at = F.stands(walls, up), rows = []; for (const [k, a, b, y, m] of list(data.spans, 5, 200)) { const y1 = g(y), A = f(a), B = f(b); if (k !== up || (e < 0 ? y1 > -.05 : y1 < edge + .05) || !(m > .3) || Math.abs(B - A - m) > .006 || ![A, B].every(v => at.some(q => Math.abs(q - v) < .006)) || m > L - .02) continue; let r = rows.find(r => Math.abs(r.y - y1) < .2); if (!r) rows.push(r = { y: y1, all: [] }); if (!r.all.some(q => Math.min(q.b, B) - Math.max(q.a, A) > .02)) r.all.push({ a: A, b: B, m }); }
      const best = rows.sort((p, q) => q.all.reduce((s, v) => s + v.m, 0) - p.all.reduce((s, v) => s + v.m, 0) || q.all.length - p.all.length)[0]?.all || []; for (const s of rows.slice(1).flatMap(r => r.all)) if (!best.some(q => Math.min(q.b, s.b) - Math.max(q.a, s.a) > .02)) best.push(s); const kind = v => at.findIndex(q => Math.abs(q - v) < .006) % 3;     // s: what each end is measured to, 0 the near face of a wall, 1 its middle, 2 its far face
      for (const s of best) marks.push({ k: 'span', a: up, e, s: `${kind(s.a)}${kind(s.b)}`, x: up ? edge : +s.a.toFixed(3), y: up ? +s.a.toFixed(3) : edge, w: s.m, h: 0 });
    }
    const q = list(data.corners, 2, 4).map(p => [clamp(p[0], 0, 100) / 100, clamp(p[1], 0, 100) / 100]);
    return { hs: walls, us, marks, w: r2(W), d: r2(D), corners: q.length === 4 ? q : null, found: { walls: walls.length, wins: us.filter(o => !o.door).length, doors: us.filter(o => o.door && !o.gap).length, thick: walls.length - outer.length - walls.filter(h => h.inner).length, open: rs.length ? open : Math.max(open, 1), guess: !given && data.dims !== 'written' } };
  }
  return { build, neat, tidy };
})();
if (typeof module !== 'undefined') module.exports = Scan;
