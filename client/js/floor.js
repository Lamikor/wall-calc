// The house from above. A wall is a rectangle on the plan: x, y its top left corner in metres, l length, T thickness,
// a the side that looks outwards: 0 down, 1 right, 2 up, 3 left. Openings keep their distance from the left end seen from outside.
const Floor = (() => {
  const clamp = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v)), r3 = v => +v.toFixed(3), step = v => r3(Math.round(v / .05) * .05);
  const flat = h => h.a % 2 === 0, bar = h => flat(h) ? { x: h.x, y: h.y, w: h.l, h: h.T } : { x: h.x, y: h.y, w: h.T, h: h.l };
  const off = h => h.inner ? h.T / 2 : h.a < 2 ? h.T : 0;                  // walls are remembered by their outer face, thin ones by the middle, so a thicker wall keeps the outline
  const from = (h, x, w) => h.a === 0 || h.a === 3 ? x : h.l - x - w;      // left end seen from outside <-> top or left end on the plan, works both ways

  const cross = (a, b) => a[0] * b[1] - a[1] * b[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], less = (a, b) => [a[0] - b[0], a[1] - b[1]], unit = P => { const d = less(P[1], P[0]), l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l]; };
  // S: plan start of the outer face (thin walls: of the middle line), u: along the wall, n: into the house, lo..hi: where the body lies along n
  function axis(h) {
    const o = off(h), i = h.a === 0 || h.a === 1 ? -1 : 1, half = h.T / 2;
    return { S: flat(h) ? [h.x, h.y + o] : [h.x + o, h.y], u: flat(h) ? [1, 0] : [0, 1], n: flat(h) ? [0, i] : [i, 0], lo: h.inner ? -half : 0, hi: h.inner ? half : h.T };
  }
  const tips = h => { const A = axis(h); return [A.S, add(A.S, A.u, h.l)]; }, along = (h, p) => { const A = axis(h); return dot(less(p, A.S), A.u); };
  const inside = (h, p, m = 0) => { const A = axis(h), d = less(p, A.S), t = dot(d, A.u), v = dot(d, A.n); return t > -m && t < h.l + m && v > A.lo - m && v < A.hi + m; };
  function quad(h, e0 = 0, e1 = 0) { const A = axis(h), at = (t, v) => add(add(A.S, A.u, t), A.n, v); return [at(-e0, A.lo), at(h.l + e1, A.lo), at(h.l + e1, A.hi), at(-e0, A.hi)]; }
  const around = P => { const x = Math.min(...P.map(p => p[0])), y = Math.min(...P.map(p => p[1])); return { x, y, w: Math.max(...P.map(p => p[0])) - x, h: Math.max(...P.map(p => p[1])) - y }; };
  const box = bar;
  // where walls stand, across the plan (up 0) or down it (1): both faces and the middle of every wall that runs the other way
  const stands = (hs, up) => hs.filter(h => flat(h) === !!up).flatMap(h => { const b = bar(h), [p, t] = up ? [b.y, b.h] : [b.x, b.w]; return [p, p + t / 2, p + t]; });
  // a door knows which way it opens when it was read from a drawing (s, 1 to 4), else it opens to the inside. far: the hinge is at the right or lower end, up: the leaf goes up or to the left
  const opens = (h, o) => ({ far: o.s > 0 && o.s % 2 === 0, up: o.s > 0 ? o.s > 2 : h.a < 2 });
  // lay a wall from its left to its right end, seen from outside. A wall is level or upright: the longer way decides
  function aim(h, L, R) {
    const [dx, dy] = less(R, L);
    if (Math.abs(dx) >= Math.abs(dy)) { h.l = r3(Math.abs(dx)); h.a = dx > 0 ? 0 : 2; h.x = r3(Math.min(L[0], R[0])); h.y = r3((L[1] + R[1]) / 2 - off(h)); }
    else { h.l = r3(Math.abs(dy)); h.a = dy < 0 ? 1 : 3; h.x = r3((L[0] + R[0]) / 2 - off(h)); h.y = r3(Math.min(L[1], R[1])); }
  }
  // ends e of walls q that meet a wall p: at its end k, or somewhere on its side (k = -1)
  function joints(hs) {
    const A = hs.map(axis), T = hs.map(tips), out = [];
    hs.forEach((q, i) => { for (const e of [0, 1]) hs.forEach((p, j) => {
      if (i === j) return; const E = T[i][e], k = q.inner === p.inner ? T[j].findIndex(t => Math.hypot(t[0] - E[0], t[1] - E[1]) < .06) : -1; if (k >= 0) return out.push({ q, e, p, k }); if (p.inner && !q.inner) return;                           // a thick wall never ends on a thin one
      const F = T[i][1 - e]; if (q.inner === p.inner && T[j].some(t => Math.hypot(t[0] - F[0], t[1] - F[1]) < .06)) return;             // a short piece lies within the thickness of its neighbour
      if (Math.abs(cross(A[i].u, A[j].u)) > .1 && [A[i].lo, (A[i].lo + A[i].hi) / 2, A[i].hi].some(v => inside(p, add(E, A[i].n, v), .06))) out.push({ q, e, p, k: -1 });
    }); });
    return out;
  }
  // The length of every layer. Walls share their corners, so a layer deeper in a wall is shorter or longer than its outer face, and a wall that ends
  // on the side of another one stops at that face. For every wall a and b: length c metres behind the outer face = l + a + b * c
  function trims(hs) {
    const J = joints(hs), A = hs.map(axis), T = hs.map(tips), nr = new Map(hs.map((h, i) => [h, i])), back = v => [-v[0], -v[1]], meet = (P, u, Q, v) => add(P, u, cross(less(Q, P), v) / cross(u, v)), 
      ends = (E, d, P, K, v) => { const s = [P.lo, P.hi].map(f => dot(less(meet(E, d, add(K, P.n, f), v), E), d)); return Math.min(...s) < .06 && Math.max(...s) > -.06; };      // the end E lies within the thickness of the wall P that ends at K
    const all = hs.map((q, i) => {
      const Q = A[i]; return [0, 1].map(e => {
        const E = T[i][e], d = e ? Q.u : back(Q.u), turns = []; let on = false;                    // d: out of the wall at this end. on: the wall simply goes on in the next one
        hs.forEach((p, j) => { if (j !== i && p.inner === q.inner) for (const k of [0, 1]) {
          const K = T[j][k], far = 3 * (q.T + p.T) + .2; if (Math.abs(K[0] - E[0]) > far || Math.abs(K[1] - E[1]) > far) continue;
          const P = A[j], v = k ? back(P.u) : P.u; if (Math.abs(cross(d, v)) < .1) { if (dot(d, v) > 0 && Math.hypot(...less(K, E)) < .06) on = true; continue; }
          // X: where the faces on the far side of the corner cross, M: the faces on the near side. Every layer turns on the line between them
          const out = dot(v, Q.n) > 0, [q0, q1] = out ? [Q.lo, Q.hi] : [Q.hi, Q.lo], [p0, p1] = dot(d, P.n) < 0 ? [P.lo, P.hi] : [P.hi, P.lo], X = meet(add(E, Q.n, q0), d, add(K, P.n, p0), v), D = less(meet(add(E, Q.n, q1), d, add(K, P.n, p1), v), X), w = dot(D, d), near = Math.hypot(...less(K, E));
          if (Math.hypot(...D) < 4 * Math.max(q.T, p.T) && ends(E, d, P, K, v) && ends(K, v, Q, E, d)) turns.push({ p, k, near, a: dot(less(X, E), d) + (out ? 0 : w), b: (out ? w : -w) / q.T });
        } });
        return { on, d, turns: turns.sort((x, y) => x.near - y.near) };
      });
    });
    return hs.map((q, i) => {
      let a = 0, b = 0; const Q = A[i];
      for (const e of [0, 1]) {
        const { on, d, turns } = all[i][e], E = T[i][e], c = turns[0], twin = c && all[nr.get(c.p)][c.k]; if (on) continue;
        if (twin && !twin.on && twin.turns[0]?.p === q && twin.turns[0].k === e) { a += c.a; b += c.b; continue; }                 // a corner belongs to two walls that are nearest to each other
        let best = null; for (const p of new Set([...turns.map(x => x.p), ...J.filter(j => j.q === q && j.e === e && j.k < 0).map(j => j.p)])) {
          const P = A[nr.get(p)], g = dot(d, P.n); if (Math.abs(g) < .1) continue; const side = dot(less(T[i][1 - e], P.S), P.n) > (P.lo + P.hi) / 2 ? P.hi : P.lo, stop = v => (side - dot(less(add(E, Q.n, v), P.S), P.n)) / g, s0 = stop(Q.lo), s1 = stop(Q.hi);
          if (s0 + s1 < Math.min(0, best ? best[0] + best[1] : 0)) best = [s0, s1];
        }
        if (best) { a += best[0]; b += (best[1] - best[0]) / q.T; }
      }
      return { a, b };
    });
  }
  // ---- arithmetic, checked in test.js ----
  // put the walls where they were left. A length typed in the list since then moves whatever stands beyond that end
  function recall(hs) {
    const pins = hs.filter(h => h.r.g?.[h.n]); for (const h of pins) { const g = h.r.g[h.n]; h.a = g.a; h.x = r3(flat(h) ? g.x : g.x - off(h)); h.y = r3(flat(h) ? g.y - off(h) : g.y); }
    const moves = [true, false].map(f => { const k = f ? 'x' : 'y', ends = []; for (const h of pins) if (flat(h) === f) { const l = h.r.g[h.n].l, d = h.l - l, e = h[k] + l; if (Math.abs(d) > .001 && !ends.some(q => Math.abs(q[0] - e) < .06)) ends.push([e, d]); } return pins.map(h => ends.reduce((s, [e, d]) => h[k] + (flat(h) === f ? 0 : h.T) > e - .06 ? s + d : s, 0)); });
    pins.forEach((h, i) => { h.x = r3(h.x + moves[0][i]); h.y = r3(h.y + moves[1][i]); }); return pins;
  }
  // walls back to rows. Walls of one row that are no longer alike get rows of their own, and come together again when they match
  function regroup(walls, hs, uid) {
    const rows = [], by = new Map(), keys = new Map(), used = new Set(), all = [...new Set([...walls, ...hs.map(h => h.r)])];
    for (const r of all) {
      const mine = hs.filter(h => h.r === r); if (!mine.length) { if (!(r.l > 0 && r.h > 0 && r.q > 0)) rows.push(r); continue; }
      for (const h of mine) {
        const o = r.o || r.id, id = [o, h.l, h.h, r.t, r.d].join('|'); let n = by.get(id);
        if (!n) { n = { id: used.has(r.id) ? uid() : r.id, l: h.l, h: h.h, q: 0, t: r.t, ...(r.d ? { d: r.d } : {}), o, g: [] }; used.add(n.id); by.set(id, n); rows.push(n); }
        keys.set(h.key, n.id + '/' + n.q); n.g.push({ x: r3(flat(h) ? h.x : h.x + off(h)), y: r3(flat(h) ? h.y + off(h) : h.y), a: h.a, l: h.l }); n.q++;
      }
    }
    return { rows, keys };
  }
  // walls the user has not placed: equal pairs of outer walls make a rectangle, thin walls divide it
  function place(hs) {
    const done = recall(hs), todo = hs.filter(h => !done.includes(h)), inner = todo.filter(h => h.inner), rects = []; let outer = todo.filter(h => !h.inner);
    let cx = done.length ? Math.max(...done.map(h => box(h).x + box(h).w)) + 1.5 : 0; const twin = (w, pool) => pool.find(q => q !== w && Math.abs(q.l - w.l) < .011), set = (h, x, y, a) => h && Object.assign(h, { x: r3(x), y: r3(y), a });
    while (outer.length) {
      const S = outer.find(w => twin(w, outer)) || outer[0], N = twin(S, outer), rest = outer.filter(w => w !== S && w !== N), E = rest.find(w => Math.abs(w.l - S.l) > .011 && twin(w, rest)) || rest.find(w => twin(w, rest)) || rest[0], W = E && (twin(E, rest) || rest.find(w => w !== E)), four = N ? [S, E, N, W] : [S, E, outer.find(w => w !== S && w !== E && w !== W), W];
      const w = Math.max(S.l, four[2]?.l || 0), h = Math.max(E?.l || 0, W?.l || 0) || (four[2] ? 3 : S.T);
      set(S, cx, h - S.T, 0); set(E, cx + w - (E?.T || 0), h - (E?.l || 0), 1); set(four[2], cx + w - (four[2]?.l || 0), 0, 2); set(W, cx, h - (W?.l || 0), 3);
      rects.push({ x: cx, w, h, t: S.T }); cx += w + 2.5; outer = outer.filter(q => !four.includes(q));
    }
    rects.forEach((b, k) => {
      const mine = inner.filter((_, i) => Math.floor(i * rects.length / inner.length) === k), iw = b.w - 2 * b.t, ih = b.h - 2 * b.t, up = mine.filter(h => Math.abs(h.l - ih) <= Math.abs(h.l - iw)), lie = mine.filter(h => !up.includes(h)), short = Math.max(0, ...up.map(h => h.l)), hall = lie.length === 1 && short && short < ih - .5, mid = (room, l) => Math.abs(room - l) < .5 ? (room - l) / 2 : 0;
      up.forEach((h, i) => set(h, b.x + b.t + iw * (i + 1) / (up.length + 1) - h.T / 2, b.t + mid(ih, h.l), 1)); lie.forEach((h, i) => set(h, b.x + b.t + mid(iw, h.l), hall ? b.t + short : b.t + ih * (i + 1) / (lie.length + 1) - h.T / 2, 0));
    });
    if (!rects.length) inner.forEach((h, i) => set(h, cx, i * 1.2, 0)); return hs;
  }
  // enclosed spaces. Wall edges cut the plan into cells, cells that cannot be reached from outside form rooms
  function rooms(hs) {
    const B = hs.map(box), E = hs.map((h, i) => {                              // ends that nearly meet another wall count as closed
      const b = B[i], f = flat(h), g = end => { const x = f && end ? b.x + b.w : b.x, y = !f && end ? b.y + b.h : b.y, e = 1e-6; return B.some((q, j) => j !== i && q.x <= (f ? x : b.x + b.w) + e && q.x + q.w >= x - e && q.y <= (f ? b.y + b.h : y) + e && q.y + q.h >= y - e) ? 0 : .12; }, p = g(0), s = p + g(1);
      return f ? { x: b.x - p, y: b.y, w: b.w + s, h: b.h } : { x: b.x, y: b.y - p, w: b.w, h: b.h + s };
    });
    const cuts = (k, s) => [...new Set([...B, ...E].flatMap(b => [r3(b[k]), r3(b[k] + b[s])]))].sort((a, b) => a - b), xs = cuts('x', 'w'), ys = cuts('y', 'h'), nx = xs.length - 1, ny = ys.length - 1; if (nx < 1 || ny < 1 || nx * ny > 2e5) return [];
    const X = new Map(xs.map((v, i) => [v, i])), Y = new Map(ys.map((v, i) => [v, i])), shut = new Uint8Array(nx * ny), out = [];
    for (const b of [...B, ...E]) for (let j = Y.get(r3(b.y)); j < Y.get(r3(b.y + b.h)); j++) for (let i = X.get(r3(b.x)); i < X.get(r3(b.x + b.w)); i++) shut[j * nx + i] = 1;
    for (let s = 0; s < shut.length; s++) if (!shut[s]) {
      const go = [s], cells = []; let open = false; shut[s] = 1;
      while (go.length) {
        const c = go.pop(), i = c % nx, j = c / nx | 0; cells.push([i, j]); if (!i || !j || i === nx - 1 || j === ny - 1) open = true;
        for (const [p, q] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) if (p >= 0 && q >= 0 && p < nx && q < ny && !shut[q * nx + p]) { shut[q * nx + p] = 1; go.push(q * nx + p); }
      }
      if (open) continue; const size = ([i, j]) => (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]), area = cells.reduce((a, c) => a + size(c), 0), x = Math.min(...cells.map(c => xs[c[0]])), y = Math.min(...cells.map(c => ys[c[1]])), w = Math.max(...cells.map(c => xs[c[0] + 1])) - x, h = Math.max(...cells.map(c => ys[c[1] + 1])) - y;
      if (area < .5) continue; const own = new Set(cells.map(([i, j]) => j * nx + i)), per = cells.reduce((s, [i, j]) => s + (own.has(j * nx + i - 1) ? 0 : ys[j + 1] - ys[j]) + (own.has(j * nx + i + 1) ? 0 : ys[j + 1] - ys[j]) + (own.has((j - 1) * nx + i) ? 0 : xs[i + 1] - xs[i]) + (own.has((j + 1) * nx + i) ? 0 : xs[i + 1] - xs[i]), 0); const whole = area > w * h * .97, big = cells.reduce((a, c) => size(c) > size(a) ? c : a); out.push({ area, per, x, y, w, h, whole, cells: cells.map(([i, j]) => ({ x: xs[i], y: ys[j], w: xs[i + 1] - xs[i], h: ys[j + 1] - ys[j] })), has: (px, py) => cells.some(([i, j]) => px > xs[i] && px < xs[i + 1] && py > ys[j] && py < ys[j + 1]), cx: whole ? x + w / 2 : (xs[big[0]] + xs[big[0] + 1]) / 2, cy: whole ? y + h / 2 : (ys[big[1]] + ys[big[1] + 1]) / 2 });
    }
    return out;
  }
  // new start and length for a wall. Its openings stay where they are on the plan
  function span(q, start, l, us) {
    const mine = us.filter(o => o.k === q.key), was = flat(q) ? q.x : q.y, at = mine.map(o => from(q, o.x, o.w) + was); if (flat(q)) q.x = r3(start); else q.y = r3(start); q.l = r3(l);
    mine.forEach((o, i) => o.x = r3(from(q, clamp(at[i] - start, 0, l - o.w), o.w)));
  }
  // walls across this one whose end 0 (top or left) or 1 rests on it
  function resting(h, hs) {
    const b = box(h), f = flat(h), e = .06, out = [];
    for (const q of hs) if (q !== h && flat(q) !== f) {
      const c = box(q), [s, l, across, thick, lo, hi, side, long] = f ? [c.y, c.h, c.x, c.w, b.y, b.y + b.h, b.x, b.w] : [c.x, c.w, c.y, c.h, b.x, b.x + b.w, b.y, b.h];
      if (across + thick < side - e || across > side + long + e) continue; if (s + l > lo - e && s + l < hi + e) out.push([q, 1]); else if (s > lo - e && s < hi + e) out.push([q, 0]);
    }
    return out;
  }
  // push a wall sideways: the walls resting on it get longer or shorter
  function pull(h, d, hs, us) {
    const at = resting(h, hs); for (const [q, end] of at) d = end ? Math.max(d, .3 - q.l) : Math.min(d, q.l - .3);
    for (const [q, end] of at) { const s = flat(q) ? q.x : q.y; if (end) span(q, s, q.l + d, us); else span(q, s + d, q.l - d, us); }
    if (flat(h)) h.y = r3(h.y + d); else h.x = r3(h.x + d);
  }
  // a new length for one wall: the wall at its end moves, and so does everything that rests on it
  function lengthen(h, l, hs, us) {
    const d = l - h.l, stop = end => hs.find(p => p !== h && flat(p) !== flat(h) && resting(p, hs).some(([q, e]) => q === h && e === end)), far = stop(1), near = stop(0);
    if (far) pull(far, d, hs, us); else if (near) pull(near, -d, hs, us); else span(h, flat(h) ? h.x : h.y, l, us);
  }
  // outer walls look away from the rooms. When one is turned round its windows stay put
  function face(hs, us) {
    const rs = rooms(hs), sees = (h, v) => { const A = axis(h); return [.1, .3, .5, .7, .9].filter(k => rs.some(r => r.has(...add(add(A.S, A.u, h.l * k), A.n, v)))).length; };
    for (const h of hs) if (!h.inner && sees(h, -.16) > sees(h, h.T + .16)) { h.a = (h.a + 2) % 4; for (const o of us) if (o.k === h.key) o.x = r3(h.l - o.x - o.w); }
  }
  const frame = hs => { const all = hs.map(box), x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y)); return { x, y, w: Math.max(...all.map(b => b.x + b.w)) - x, h: Math.max(...all.map(b => b.y + b.h)) - y }; };
  // the whole house to a new outline: outer walls keep their thickness, everything between them is scaled
  function resize(hs, us, w, d, marks = []) {
    const ties = hs.flatMap(h => resting(h, hs).map(([q, end]) => [h, q, end, (flat(q) ? q.x : q.y) + (end ? q.l : 0) - (flat(h) ? h.y : h.x)])), was = hs.map(h => h.l);      // which wall ends where on which other
    const b = frame(hs), t = Math.max(0, ...hs.filter(h => !h.inner).map(h => h.T)), map = (v, a, was, now) => { const e = was > 2.5 * t && now > 2.5 * t ? t : 0; return v <= a + e ? v : v >= a + was - e ? v + now - was : a + e + (v - a - e) * (now - 2 * e) / (was - 2 * e); };
    const X = v => map(v, b.x, b.w, w), Y = v => map(v, b.y, b.h, d);
    for (const h of hs) {
      const f = flat(h), [along, across] = f ? [X, Y] : [Y, X], s = f ? h.x : h.y, c = (f ? h.y : h.x) + off(h), s2 = along(s), l = r3(Math.max(.3, along(s + h.l) - s2)); h.l = l; if (f) { h.x = r3(s2); h.y = r3(across(c) - off(h)); } else { h.y = r3(s2); h.x = r3(across(c) - off(h)); }
    }
    for (const [h, q, end, o] of ties) { const f = flat(q), to = (flat(h) ? h.y : h.x) + o, s = f ? q.x : q.y; if (end) q.l = r3(Math.max(.3, to - s)); else { q.l = r3(Math.max(.3, s + q.l - to)); if (f) q.x = r3(to); else q.y = r3(to); } }
    for (const h of hs) h.l = r3(Math.round(h.l * 100) / 100);
    hs.forEach((h, i) => { const k = h.l / was[i]; for (const o of us) if (o.k === h.key) o.x = r3(clamp(o.x * k + o.w * (k - 1) / 2, 0, h.l - o.w)); });
    for (const m of marks) { m.x = r3(X(m.x + m.w / 2) - m.w / 2); m.y = r3(Y(m.y + m.h / 2) - m.h / 2); }
  }
  // a thin wall through a point, from the nearest wall on one side to the nearest on the other
  function cast(h, hs, x, y, up) {
    const p = up ? y : x, c = up ? x : y, near = hs.map(box).map(b => up ? [b.x, b.x + b.w, b.y, b.y + b.h] : [b.y, b.y + b.h, b.x, b.x + b.w]).filter(q => q[0] < c + h.T / 2 - .001 && q[1] > c - h.T / 2 + .001);
    const lo = Math.max(...near.filter(q => q[3] <= p + .001).map(q => q[3])), hi = Math.min(...near.filter(q => q[2] >= p - .001).map(q => q[2])); if (!Number.isFinite(hi - lo) || hi - lo < .3) return false;
    h.a = up ? 1 : 0; h.l = r3(Math.ceil((hi - lo) * 100 - .01) / 100); h.x = r3(up ? c - h.T / 2 : lo); h.y = r3(up ? lo : c - h.T / 2); return true;
  }
  const biggest = rs => rs.length ? rs.reduce((a, b) => b.area > a.area ? b : a) : null;
  // a new wall: a thin one divides the biggest room, a thick one is laid beside the house
  function fresh(h, hs) {
    const r = h.inner && biggest(rooms(hs));
    if (!r || !cast(h, hs, r.cx, r.cy, r.w >= r.h)) { const b = hs.length ? frame(hs) : { x: 0, y: 0, w: 0, h: 0 }; h.a = 0; h.x = r3(b.x); h.y = r3(b.y + b.h + 1); }
  }
  function turn(h) { const c = box(h), x = c.x + c.w / 2, y = c.y + c.h / 2; h.a = (h.a + 1) % 4; const b = box(h); h.x = step(x - b.w / 2); h.y = step(y - b.h / 2); }
  // ready layouts. o: outer corners clockwise from the top left as shares of width and depth, p: thin walls as [x, y, upright], e: where the entrance is
  const RECT = [[0, 0], [1, 0], [1, 1], [0, 1]], LAYOUTS = {
    open: { o: RECT, p: [], e: [.5, 1] },
    side: { o: RECT, p: [[.5, .74], [1 / 3, .3, 1], [2 / 3, .3, 1]], e: [.5, 1] },
    mid: { o: RECT, p: [[.5, .4], [.5, .6], [1 / 3, .2, 1], [2 / 3, .2, 1], [.5, .8, 1]], e: [0, .5] },
    corner: { o: [[0, 0], [1, 0], [1, .6], [.6, .6], [.6, 1], [0, 1]], p: [[.6, .2, 1], [.3, .36], [.3, .7, 1]], e: [.45, 1] },
    horse: { o: [[0, 0], [1, 0], [1, 1], [.66, 1], [.66, .5], [.34, .5], [.34, 1], [0, 1]], p: [[.34, .2, 1], [.66, .2, 1], [.17, .52], [.83, .52]], e: [.5, .5] },
    tee: { o: [[0, 0], [1, 0], [1, .5], [.7, .5], [.7, 1], [.3, 1], [.3, .5], [0, .5]], p: [[.3, .2, 1], [.7, .2, 1], [.5, .27]], e: [.5, 1] }
  };
  // stretches of a wall with the same room on either side
  function runs(hs, rs) {
    const at = (x, y) => rs.findIndex(r => r.has(x, y)), out = [], e = .0507, d = .1;
    for (const h of hs) { const b = box(h), f = flat(h); let run = null; for (let p = 0; p < h.l; p += d) { const q = p + .0537, A = f ? at(b.x + q, b.y - e) : at(b.x - e, b.y + q), B = f ? at(b.x + q, b.y + b.h + e) : at(b.x + b.w + e, b.y + q); if (run && run.A === A && run.B === B) run.to = Math.min(h.l, p + d); else out.push(run = { h, A, B, from: p, to: Math.min(h.l, p + d) }); } }
    return out;
  }
  // walls, windows and doors of a layout. No way in from outside upstairs. wall(thin) gives what every wall of that kind has: r, m, T, h, inner
  function layout(name, w, d, wall, upstairs = false) {
    const L = LAYOUTS[name], P = L.o.map(p => [p[0] * w, p[1] * d]), hs = [], us = [], wallUp = (thin, g) => { const h = { ...wall(thin), key: 'new' + hs.length + '/0', n: 0, no: hs.length + 1, ...g }; hs.push(h); return h; };
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], z = P[(i + 2) % P.length], dx = Math.sign(q[0] - p[0]), dy = Math.sign(q[1] - p[1]), T = wall(false).T, e = dx * (z[1] - q[1]) - dy * (z[0] - q[0]) < 0 ? T : 0;      // at an inward corner one wall runs on to close it
      const a = dx > 0 ? 2 : dy > 0 ? 1 : dx < 0 ? 0 : 3; wallUp(false, { a, l: r3(Math.abs(dx ? q[0] - p[0] : q[1] - p[1]) + e), x: r3(dx ? Math.min(p[0], q[0] + dx * e) : a === 1 ? p[0] - T : p[0]), y: r3(dy ? Math.min(p[1], q[1] + dy * e) : a ? p[1] : p[1] - T) });
    });
    for (const [x, y, up] of L.p) { const h = wallUp(true, { x: 0, y: 0, a: 0, l: 0 }); if (!cast(h, hs.slice(0, -1), x * w, y * d, !!up)) hs.pop(); }
    const rs = rooms(hs), all = runs(hs, rs), long = r => r.to - r.from, put = (r, door, w, at) => us.push({ j: 0, u: 0, w, h: door ? Math.min(2.1, r.h.h) : Math.min(1.2, r.h.h), door, gap: false, t: r.h.r.t, m: r.h.m, k: r.h.key, x: r3(from(r.h, Math.round((r.from + long(r) * at - w / 2) * 20) / 20, w)), y: door ? 0 : r3(clamp(2.1 - 1.2, 0, r.h.h - 1.2)) });
    const outer = all.filter(r => !r.h.inner && (r.A < 0) !== (r.B < 0)), far = r => { const b = box(r.h), m = (r.from + r.to) / 2, [x, y] = flat(r.h) ? [b.x + m, b.y + b.h / 2] : [b.x + b.w / 2, b.y + m]; return Math.hypot(x - L.e[0] * w, y - L.e[1] * d); };
    const way = outer.filter(r => long(r) >= 1.15).sort((p, q) => far(p) - far(q))[0]; if (way && !upstairs) put(way, true, 1, .5);
    for (const r of outer) { const l = long(r); if (r === way && !upstairs) { if (l >= 5) { put(r, false, 1.2, .2); put(r, false, 1.2, .8); } } else if (l >= 1.9) for (let i = 1, n = l >= 7 ? 2 : 1; i <= n; i++) put(r, false, 1.2, i / (n + 1)); }
    // doors: from the entrance room on, one into each room not reached yet
    const go = way ? [Math.max(way.A, way.B)] : rs.length ? [0] : [], seen = new Set(go);
    while (go.length) { const c = go.shift(); for (const r of all) if (r.h.inner && r.A >= 0 && r.B >= 0 && (r.A === c || r.B === c) && long(r) >= 1.1) { const to = r.A === c ? r.B : r.A; if (!seen.has(to)) { seen.add(to); go.push(to); put(r, true, .9, .5); } } }
    return { hs, us };
  }
  // how far to shift so that an edge lines up with a neighbour's edge
  function stick(b, others, tol, axes = 'xy') {
    const out = { x: 0, y: 0 }; for (const [k, s] of [['x', 'w'], ['y', 'h']]) { if (!axes.includes(k)) continue; let best = tol; for (const c of others) for (const m of [b[k], b[k] + b[s]]) for (const v of [c[k], c[k] + c[s]]) if (Math.abs(v - m) < Math.abs(best)) best = v - m; out[k] = best === tol ? 0 : best; }
    return out;
  }

  // ---- drawing ----
  // c: svg with groups under and over, t, fmt, hs(), us(), cur(), photo(), marks(), below() outlines of the walls one floor down, esc, lit(h), choose(o), save(o, field), note(field) after a stair, column or caption changed, drop(o), remove(h), rub(mark)
  function view(c) {
    const { svg, under, over, t, fmt, esc } = c; let pick = '', mk = '', V = null, busy = false, held = false; const wallAt = k => c.hs().find(h => h.key === k);
    const X = v => V.x + v * V.s, Y = v => V.y + v * V.s, small = () => V.s < 34 ? .8 : 1;       // on a small plan the words are smaller
    const path = Ps => Ps.map(P => 'M' + P.map(p => `${X(p[0]).toFixed(2)} ${Y(p[1]).toFixed(2)}`).join('L') + 'z').join('');
    const markAt = () => c.marks().find(m => m.id === mk);
    function bounds() { const all = [frame(c.hs()), ...(c.below().length ? [around(c.below().flat())] : []), ...c.marks(), ...(c.photo() ? [c.photo()] : [])], x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y)); return { x, y, w: Math.max(...all.map(b => b.x + b.w)) - x, h: Math.max(...all.map(b => b.y + b.h)) - y }; }
    function paint(wide) {
      const hs = c.hs(), us = c.us(), cur = c.cur(); if (pick && !wallAt(pick)) pick = ''; if (mk && !markAt()) mk = '';
      if (!busy || !V) { const b = bounds(), m = (wide < 480 ? 56 : 62) + (c.spans?.().length ? 18 : 0); const fit = (wide - 2 * m) / b.w, s = Math.min(Math.max(fit, c.photo() && fit < 38 ? 42 : 0), 520 / b.h, 90); wide = Math.max(wide, b.w * s + 2 * m);       // over a photo the plan may be wider than the screen and scrolls
        V = { s, x: (wide - b.w * s) / 2 - b.x * s, y: m - b.y * s, H: b.h * s + 2 * m, W: wide }; svg.setAttribute('width', wide); svg.setAttribute('height', V.H); }
      svg.style.setProperty('--k', small());
      const s = V.s, rs = rooms(hs), ph = c.photo(), rect = (b, more = '') => `<rect x="${X(b.x)}" y="${Y(b.y)}" width="${b.w * s}" height="${b.h * s}" ${more}/>`, name = h => `${t('wall')} ${h.no}: ${fmt(h.l, 2)} × ${fmt(h.h, 2)} ${t('m')}`;
      const k = small(), said = c.marks().map(m => m.k === 'text' ? { x: m.x - m.s.length * 4.4 * k / s, y: m.y - 11 * k / s, w: m.s.length * 8.8 * k / s, h: 22 * k / s } : m), solid = [...hs.map(box), ...said], block = [...solid, ...us.filter(o => o.k && o.door && !o.gap).map(o => { const h = wallAt(o.k), q = box(h), p = from(h, o.x, o.w); const { up } = opens(h, o); return flat(h) ? { x: q.x + p, y: up ? q.y - o.w : q.y + q.h, w: o.w, h: o.w } : { x: up ? q.x - o.w : q.x + q.w, y: q.y + p, w: o.w, h: o.w }; })];
      // the text of a room goes to the middle, or to the nearest free place when a wall or a door is there
      const spot = (b, w, h, block) => {
        const free = (x, y) => r3(x - w / 2) >= b.x && x + w / 2 <= b.x + b.w && y - h / 2 >= b.y && y + h / 2 <= b.y + b.h && b.has(x, y) && !block.some(q => q.x < x + w / 2 && q.x + q.w > x - w / 2 && q.y < y + h / 2 && q.y + q.h > y - h / 2); if (free(b.cx, b.cy)) return [b.cx, b.cy];
        let best = null, far = 1e9; for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const x = b.x + b.w * i / 16 + .003, y = b.y + b.h * j / 16 + .003, d = Math.hypot(x - b.cx, y - b.cy); if (d < far && free(x, y)) { best = [x, y]; far = d; } } return best;
      };
      const look = h => `class="w${h.inner ? ' in' : ''}${c.lit(h) ? ' on' : ''}${ph ? ' see' : ''}"`;
      // no place at all: right under the name of the room, so that both can be read
      const beside = b => { const m = c.marks().find(m => m.k === 'text' && b.has(m.x, m.y)); return m && [m.x, m.y + (m.y + 26 * k / s > b.y + b.h && m.y - 26 * k / s > b.y ? -17 : 17) * k / s]; };
      const roomy = b => { const lines = [], w = b.w * s, v = c.fact(b), size = `${fmt(v.w, 2)} × ${fmt(v.h, 2)} ${t('m')}`; if (v.whole && !v.rough && size.length * 7.2 < w - 8 && b.h * s > 46) lines.push(size); if (w > 48 && b.h * s > 24) lines.push(`${fmt(v.area, v.p ?? 1, v.p ?? 0)} ${t('m2')}`); if (!lines.length) return ''; const find = l => spot(b, Math.max(...lines.map(v => v.length)) * 7.6 * k / s, lines.length * 19 * k / s, l); let at = find(block); if (!at && lines.length > 1) { lines.shift(); at = find(block); } at ||= find(solid) || beside(b); const [lx, ly] = at || [b.cx, b.cy]; return lines.map((v, i) => `<text class="${i === lines.length - 1 ? 'ar' : 'rs'}" x="${X(lx)}" y="${Y(ly) + (5 + (i - (lines.length - 1) / 2) * 20) * k}">${v}</text>`).join(''); };
      under.innerHTML = `<rect class="grid" width="${V.W}" height="${V.H}"/>${ph ? `<image href="${ph.url}" x="${X(ph.x)}" y="${Y(ph.y)}" width="${ph.w * s}" height="${ph.h * s}" preserveAspectRatio="none"/>` : `<path class="room" shape-rendering="crispEdges" d="${rs.flatMap(b => b.whole ? [b] : b.cells).map(b => `M${X(b.x)} ${Y(b.y)}h${b.w * s}v${b.h * s}h${-b.w * s}z`).join('')}"/>`}` + (c.below().length ? `<path class="low" d="${path(c.below())}"/>` : '') + ([...hs].sort((a, b) => b.inner - a.inner).map(h => rect(box(h), look(h)))).join('')
        + hs.map(h => { const b = bar(h), pad = Math.max(0, (22 - h.T * s) / 2) / s; return `<g data-w="${h.key}" class="${h.key === pick ? 'me' : ''}" tabindex="0" role="button" aria-label="${name(h)}"><rect class="hit" x="${X(b.x - (flat(h) ? 0 : pad))}" y="${Y(b.y - (flat(h) ? pad : 0))}" width="${(b.w + (flat(h) ? 0 : 2 * pad)) * s}" height="${(b.h + (flat(h) ? 2 * pad : 0)) * s}"/></g>`; }).join('')
        + us.filter(o => o.k).map(o => gap(o, o === cur)).join('') + (ph ? '' : rs.map(roomy).join('')) + c.marks().map(mark).join('');
      const h = wallAt(pick), q = markAt();
      const notes = written().map(m => ({ ...m })); over.innerHTML = hs.filter(q => !q.inner || q === h || cur?.k === q.key).map(q => sizes(q, us.filter(o => o.k === q.key), notes)).join('') + notes.filter(m => !m.shown).map(m => { const p = m.a ? Y(m.y) : X(m.x); return `<g class="dm">${strip(!m.a, m.a ? X(m.x) : Y(m.y), m.e, 58, [[p, p + m.w * s, fmt(m.w, 2)]], 4)}</g>`; }).join('') + (h ? (() => { const b = bar(h), e = flat(h) ? [[b.x, b.y + b.h / 2], [b.x + b.w, b.y + b.h / 2]] : [[b.x + b.w / 2, b.y], [b.x + b.w / 2, b.y + b.h]]; return [rect(b, 'class="w on"'), e.map(([x, y], i) => `<g data-we="${i}" class="hd ${flat(h) ? 'ew' : 'ns'}"><circle class="hit" cx="${X(x)}" cy="${Y(y)}" r="17"/><circle cx="${X(x)}" cy="${Y(y)}" r="7"/></g>`).join('')].join(us.filter(o => o.k === h.key).map(o => gap(o, false)).join('')); })() : '') + (q && q.k !== 'text' ? `<g data-mr class="hd br"><circle class="hit" cx="${X(q.x + q.w)}" cy="${Y(q.y + q.h)}" r="17"/><circle cx="${X(q.x + q.w)}" cy="${Y(q.y + q.h)}" r="7"/></g>` : '');
      return rs;
    }
    // stairs, columns and captions. a: the way up the stairs, 0 up, 1 right, 2 down, 3 left
    function mark(m, i) {
      const s = V.s, w = m.w * s, h = m.h * s, x = X(m.x), y = Y(m.y), tall = m.a % 2 === 0, run = tall ? m.h : m.w, n = Math.max(2, Math.round(run / .28)); let pic, hit = [0, 0, w, h];
      if (m.k === 'text') { const tw = Math.max(30, m.s.length * 8.8 * small()); hit = [-tw / 2, -13, tw, 26]; pic = `<text y="${5 * small()}">${esc(m.s)}</text>`; }
      else if (m.k === 'col') { pic = `<rect class="cl" width="${w}" height="${h}"/>`; const p = Math.max(0, 13 - Math.min(w, h) / 2); hit = [-p, -p, w + 2 * p, h + 2 * p]; }
      else {
        const L = tall ? h : w, C = tall ? w : h, P = (u, v) => m.a === 0 ? `${v} ${L - u}` : m.a === 2 ? `${v} ${u}` : m.a === 1 ? `${u} ${v}` : `${L - u} ${v}`;
        pic = `<rect class="stp" width="${w}" height="${h}"/><path d="${Array.from({ length: n - 1 }, (_, k) => `M${P(L * (k + 1) / n, 0)}L${P(L * (k + 1) / n, C)}`).join('')}"/><path class="way" d="M${P(L / n / 2, C / 2)}L${P(L - 6, C / 2)}M${P(L - 13, C / 2 - 5)}L${P(L - 6, C / 2)}L${P(L - 13, C / 2 + 5)}"/>`;
      }
      return `<g class="mk ${m.k}${m.id === mk ? ' on' : ''}" data-mk="${i}" tabindex="0" role="button" aria-label="${m.k === 'text' ? esc(m.s) : `${t(m.k === 'col' ? 'column' : 'stairs')} ${fmt(m.w, 2)} × ${fmt(m.h, 2)}`}" transform="translate(${x} ${y})"><rect class="hit" x="${hit[0]}" y="${hit[1]}" width="${hit[2]}" height="${hit[3]}"/>${pic}</g>`;
    }
    // a window is a gap with glass, an open passage is just a gap, a door is a gap with a leaf and its swing to the inside
    function gap(o, on) {
      const h = wallAt(o.k), b = bar(h), s = V.s, f = flat(h), p = from(h, o.x, o.w), w = o.w * s, d = h.T * s, x = X(b.x + (f ? p : 0)), y = Y(b.y + (f ? 0 : p)), { far, up } = opens(h, o), at = up ? 0 : d, tip = `${far ? w : 0} ${at}v${up ? -w : w}`;
      // drawn lying flat, then turned
      const pic = o.gap ? `<path class="sw" d="M0 0H${w}M0 ${d}H${w}"/>` : o.door ? `<path class="sw" d="M${tip}A${w} ${w} 0 0 ${up !== far ? 1 : 0} ${far ? 0 : w} ${at}"/><path class="leaf" d="M${tip}"/>` : `<path d="M0 ${d / 2}H${w}M0 0H${w}M0 ${d}H${w}"/>`, pad = Math.max(0, (24 - d) / 2);
      return `<g class="fo${on ? ' on' : ''}${o.bad ? ' bad' : ''}" data-fo="${c.us().indexOf(o)}" tabindex="0" role="button" aria-label="${t(o.gap ? 'passage' : o.door ? 'door' : 'window')} ${fmt(o.w, 2)} × ${fmt(o.h, 2)}" transform="${f ? `translate(${x} ${y})` : `matrix(0 1 1 0 ${x} ${y})`}"><rect class="hit" y="${-pad}" width="${w}" height="${d + 2 * pad}"/><rect class="gp" y="-1" width="${w}" height="${d + 2}"/>${pic}<path d="M0 0V${d}M${w} 0V${d}"/></g>`;
    }
    // sizes written on the drawing, while both their ends are still at a wall
    function written() { const hs = c.hs(), f = frame(hs), at = [stands(hs, 0), stands(hs, 1)]; return (c.spans?.() || []).filter(m => { const [p, v, edge] = m.a ? [m.y, m.x, m.e < 0 ? f.x : f.x + f.w] : [m.x, m.y, m.e < 0 ? f.y : f.y + f.h]; return Math.abs(v - edge) < .006 && [p, p + m.w].every((z, i) => at[m.a].some((q, j) => Math.abs(q - z) < .006 && (!m.s || +m.s[i] === j % 3))); }); }
    // one dimension line. f: it runs across, face: where the wall ends, side: 1 below or on the right, at: from where to where, in pixels, with what is written there. A second row starts its short lines behind the first one, so that they do not cross its numbers
    function strip(f, face, side, off, at, low = off > 20 ? off - (side < 0 ? 5 : 14) : 4) {
      const v = face + side * off, P = (p, q) => f ? `${p} ${q}` : `${q} ${p}`; let d = '', tx = ''; const [A, B] = [at[0][0], ...at.flat().filter(Number.isFinite)].reduce(([p, q], u) => [Math.min(p, u), Math.max(q, u)], [1e9, -1e9]), tick = u => `M${P(u - 4, v + 4)}L${P(u + 4, v - 4)}M${P(u, face + side * (u > A + 1 && u < B - 1 ? low : 4))}L${P(u, v + side * 4)}`;
      for (const [a, b, txt] of at) { d += `M${P(a, v)}L${P(b, v)}` + tick(a) + tick(b); if (txt.length * 7 > b - a - 3) continue; const m = (a + b) / 2; tx += f ? `<text x="${m}" y="${v - 4}">${txt}</text>` : `<text transform="translate(${v - 4} ${m}) rotate(-90)">${txt}</text>`; }
      return `<path d="${d}"/>${tx}`;
    }
    // dimension lines on the outer side: each piece, then what the drawing says about the walls behind it, then the whole wall
    function sizes(h, ops, spans = []) {
      const b = bar(h), s = V.s, f = flat(h), side = h.a === 0 || h.a === 1 ? 1 : -1, face = f ? Y(b.y + (side > 0 ? b.h : 0)) : X(b.x + (side > 0 ? b.w : 0)), start = f ? X(b.x) : Y(b.y);
      // at an inward corner the next wall stands on the outer side: measure from its face, and leave out the second line for want of room
      let lo = 0, hi = h.l, notch = false; const a0 = f ? b.x : b.y, out = f ? side > 0 ? b.y + b.h : b.y : side > 0 ? b.x + b.w : b.x;
      for (const q of c.hs()) if (!h.inner && !q.inner && flat(q) !== f) { const r = box(q), [n0, n1, m0, m1] = f ? [r.x - a0, r.x + r.w - a0, r.y, r.y + r.h] : [r.y - a0, r.y + r.h - a0, r.x, r.x + r.w]; if (n1 < -.05 || n0 > h.l + .05 || (side > 0 ? m1 < out + .3 || m0 > out + .3 : m0 > out - .3 || m1 < out - .3)) continue; notch = true; if (n0 + n1 < h.l) lo = Math.max(lo, n1); else hi = Math.min(hi, n0); }
      const cuts = [...new Set([r3(lo), r3(hi), ...ops.flatMap(o => { const p = from(h, o.x, o.w); return [r3(p), r3(p + o.w)]; }).filter(p => p > lo && p < hi)])].sort((p, q) => p - q), line = (at, off) => strip(f, face, side, off, at.slice(1).map((p, i) => [start + at[i] * s, start + p * s, fmt(p - at[i], 2)]));
      const mine = h.inner ? [] : spans.filter(m => m.a === (f ? 0 : 1) && m.e === side && Math.abs((f ? m.y : m.x) - out) < .006 && (f ? m.x : m.y) > a0 - .01 && (f ? m.x : m.y) + m.w < a0 + h.l + .01); mine.forEach(m => m.shown = 1);
      if (mine.length) { const row = strip(f, face, side, cuts.length > 2 ? 38 : 18, mine.map(m => { const p = f ? X(m.x) : Y(m.y); return [p, p + m.w * s, fmt(m.w, 2)]; })); return `<g class="dm">${cuts.length > 2 ? line(cuts, 18) : ''}${row}${notch ? '' : line([0, h.l], cuts.length > 2 ? 58 : 38)}</g>`; }
      return `<g class="dm">${cuts.length > 2 ? line(cuts, 18) + (notch ? '' : line([0, h.l], 38)) : line(cuts, 20)}</g>`;
    }

    // ---- moving ----
    const pt = e => { const b = svg.getBoundingClientRect(); return [(e.clientX - b.left - V.x) / V.s, (e.clientY - b.top - V.y) / V.s]; };
    const fine = v => c.photo() ? r3(Math.round(v * 100) / 100) : step(v);         // 5 cm steps, or 1 cm over a photo
    function drop(o, h, at, us) { const m = h.m, free = clamp(fine(at), 0, h.l - o.w); if (o.m !== m) { o.t = h.t; o.m = m; } o.k = h.key; o.x = r3(from(h, free, o.w)); o.y = Math.min(o.y, Math.max(0, h.h - o.h)); }
    svg.addEventListener('pointerdown', e => {
      held = false; if (e.button) return; const M = e.target.closest('[data-mk]')?.dataset.mk; if (M != null || e.target.closest('[data-mr]')) return e.pointerType === 'touch' && !mine(e.target) ? undefined : carry(e, M == null ? markAt() : c.marks()[+M], M == null);
      const E = e.target.closest('[data-we]')?.dataset.we, O = e.target.closest('[data-fo]')?.dataset.fo, W = e.target.closest('[data-w]')?.dataset.w; if (E == null && O == null && !W) return;
      if (e.pointerType === 'touch' && !mine(e.target)) return;         // a finger first chooses with a tap, so that scrolling the page moves nothing
      e.preventDefault(); held = true; const hs = c.hs(), us = c.us(), o = O != null ? us[+O] : null, h = o ? wallAt(o.k) : wallAt(E != null ? pick : W); pick = o ? '' : h.key; mk = ''; c.choose(o);
      const p0 = pt(e), was = hs.map(q => [q.x, q.y, q.l, q.a]), wo = us.map(q => [q.k, q.x, q.y, q.t, q.m]), back = () => { hs.forEach((q, i) => [q.x, q.y, q.l, q.a] = was[i]); us.forEach((q, i) => [q.k, q.x, q.y, q.t, q.m] = wo[i]); }, tied = !o && E == null && resting(h, hs).length > 0, tol = Math.max(.08, 9 / V.s), f = flat(h), grab = o ? along(h, p0) - from(h, o.x, o.w) : 0; let moved = false; svg.setPointerCapture(e.pointerId);
      const mv = ev => {
        const p = pt(ev), dx = p[0] - p0[0], dy = p[1] - p0[1]; if (!moved && Math.hypot(dx, dy) * V.s < 4) return; moved = busy = true; back(); const rest = hs.filter(q => q !== h).map(box);
        if (o) { const near = 14 / V.s, to = [h, ...hs].find(q => q.l >= o.w && inside(q, p, near) && (q === h || o.h <= q.h)) || h; drop(o, to, along(to, p) - grab, us); }
        else if (E != null) {
          const d = f ? dx : dy, s0 = f ? h.x : h.y, e0 = s0 + h.l, raw = (E === '1' ? e0 : s0) + d, k = f ? 'x' : 'y', st = stick({ x: raw, y: raw, w: 0, h: 0 }, rest, tol, k)[k], v = st ? raw + st : E === '1' ? s0 + fine(raw - s0) : e0 - fine(e0 - raw);
          if (E === '1') span(h, s0, Math.max(.3, v - s0), us); else { const a = Math.min(v, e0 - .3); span(h, a, e0 - a, us); }
        } else if (tied) { const k = f ? 'y' : 'x', d = fine(f ? dy : dx), b = box(h), touching = new Set(resting(h, hs).map(q => q[0])), st = stick({ ...b, [k]: b[k] + d }, hs.filter(q => q !== h && !touching.has(q) && flat(q) === f).map(box), tol / 2, k)[k]; pull(h, d + st, hs, us); }
        else { const b = box(h), n = { ...b, x: b.x + fine(dx), y: b.y + fine(dy) }, st = stick(n, rest, tol); h.x = r3(n.x + st.x); h.y = r3(n.y + st.y); }
        paint(V.W);
      };
      const up = ev => { svg.removeEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) svg.removeEventListener(n, up); busy = false; if (moved && ev.type === 'pointerup') c.save(o); else { back(); paint(V.W); } focus(); };
      svg.addEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) svg.addEventListener(n, up);
    });
    // a stair, column or caption by hand. size: its corner is pulled
    function carry(e, m, size) {
      e.preventDefault(); held = true; pick = ''; mk = m.id; c.choose(null); const p0 = pt(e), was = { ...m }, near = c.hs().map(box), tol = Math.max(.08, 9 / V.s); let moved = false; svg.setPointerCapture(e.pointerId);
      const mv = ev => {
        const p = pt(ev), dx = p[0] - p0[0], dy = p[1] - p0[1]; if (!moved && Math.hypot(dx, dy) * V.s < 4) return; moved = busy = true;
        if (size) { const n = { x: was.x + was.w + fine(dx), y: was.y + was.h + fine(dy), w: 0, h: 0 }, st = stick(n, near, tol); const cm = v => r3(Math.max(.1, Math.round(v * 100) / 100)); m.w = cm(n.x + st.x - was.x); m.h = cm(n.y + st.y - was.y); }
        else { const n = { ...was, x: was.x + fine(dx), y: was.y + fine(dy) }, st = m.k === 'text' ? { x: 0, y: 0 } : stick(n, near, tol); m.x = r3(n.x + st.x); m.y = r3(n.y + st.y); }
        paint(V.W);
      };
      const up = ev => { svg.removeEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) svg.removeEventListener(n, up); busy = false; if (moved && ev.type === 'pointerup') c.note(); else { Object.assign(m, was); paint(V.W); } focus(); };
      svg.addEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) svg.addEventListener(n, up);
    }
    const mine = el => !!el.closest('[data-we],[data-mr],.mk.on') || !!pick && el.closest('[data-w]')?.dataset.w === pick || !!c.cur() && c.us()[+el.closest('[data-fo]')?.dataset.fo] === c.cur();
    svg.addEventListener('touchstart', e => { if (mine(e.target)) e.preventDefault(); }, { passive: false });
    svg.addEventListener('click', e => { if (held) { held = false; return; } const O = e.target.closest('[data-fo]')?.dataset.fo, W = e.target.closest('[data-w]')?.dataset.w; if (e.target.closest('[data-we],[data-mr]')) return; const M = e.target.closest('[data-mk]')?.dataset.mk; if (M != null) { pick = ''; mk = c.marks()[+M].id; return c.choose(null); } mk = ''; pick = O == null && W || ''; c.choose(O != null ? c.us()[+O] : null); });
    const focus = () => svg.querySelector(mk ? '.mk.on' : pick ? `[data-w="${pick}"]` : '.fo.on')?.focus({ preventScroll: true });
    svg.addEventListener('keydown', e => {
      const W = e.target.closest('[data-w]')?.dataset.w, O = e.target.closest('[data-fo]')?.dataset.fo, d = { ArrowLeft: [-.05, 0], ArrowRight: [.05, 0], ArrowUp: [0, -.05], ArrowDown: [0, .05] }[e.key], del = e.key === 'Delete' || e.key === 'Backspace', enter = e.key === 'Enter' || e.key === ' ';
      const M = e.target.closest('[data-mk]')?.dataset.mk;
      if (M != null && (d || del || enter)) { e.preventDefault(); const m = c.marks()[+M]; if (del) return c.rub(m); mk = m.id; pick = ''; if (enter) c.choose(null); else { m.x = r3(m.x + d[0]); m.y = r3(m.y + d[1]); c.choose(null); c.note('key'); } return focus(); }
      if (!W && O == null || !d && !del && !enter) return; e.preventDefault(); mk = ''; const hs = c.hs(), us = c.us(), o = O != null ? us[+O] : null, h = wallAt(o ? o.k : W);
      if (enter) { pick = o ? '' : h.key; c.choose(o); return focus(); } if (del) return o ? c.drop(o) : c.remove(h);
      if (o) { const m = flat(h) ? d[0] : d[1]; o.x = r3(from(h, clamp(from(h, o.x, o.w) + m, 0, h.l - o.w), o.w)); pick = ''; c.save(o, 'key'); }
      else { pick = h.key; if (resting(h, hs).length) pull(h, flat(h) ? d[1] : d[0], hs, us); else { h.x = r3(h.x + d[0]); h.y = r3(h.y + d[1]); } c.save(null, 'key'); } focus();
    });
    return { paint, bounds, get pick() { return pick; }, set pick(k) { pick = k; if (k) mk = ''; }, get mark() { return markAt(); }, set mark(id) { mk = id; if (id) pick = ''; }, wall: () => wallAt(pick) };
  }
  return { axis, stands, opens, tips, quad, along, inside, aim, joints, trims, view, place, layout, LAYOUTS, cast, biggest, regroup, frame, resize, fresh, turn, face, rooms, resting, pull, lengthen, span, stick, box, from, flat };
})();
if (typeof module !== 'undefined') module.exports = Floor;
