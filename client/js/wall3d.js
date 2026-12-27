// Draws a wall cut away layer by layer, in 3D, on a plain 2D canvas. No libraries.
// World units are millimetres: x along the wall, y up, z from the outside face inwards.
const Wall3D = (() => {
  const N = 256, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = s => () => (s = s * 16807 % 2147483647) / 2147483647;
  const hash = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };

  // ---- materials: seamless textures made in code ----
  function noise(cx, cy, seed) {                                        // tileable smooth noise, 0..1
    const r = rnd(seed), g = Array.from({ length: cx * cy }, r), out = new Float32Array(N * N), sm = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) {
      const fy = y * cy / N, j = fy | 0, v = sm(fy - j), a = j * cx, b = (j + 1) % cy * cx;
      for (let x = 0; x < N; x++) {
        const fx = x * cx / N, i = fx | 0, u = sm(fx - i), k = (i + 1) % cx;
        out[y * N + x] = (g[a + i] * (1 - u) + g[a + k] * u) * (1 - v) + (g[b + i] * (1 - u) + g[b + k] * u) * v;
      }
    }
    return out;
  }
  const scatter = (n, seed, f) => c => { const r = rnd(seed); for (let i = 0; i < n; i++) { const x = r() * N, y = r() * N, q = [r(), r(), r(), r()]; for (const dx of [0, -N, N]) for (const dy of [0, -N, N]) if (x + dx > -60 && x + dx < N + 60 && y + dy > -60 && y + dy < N + 60) f(c, x + dx, y + dy, q); } };
  const dots = (n, seed, col, r0, r1) => scatter(n, seed, (c, x, y, q) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r0 + q[0] * r1, (r0 + q[0] * r1) * (.6 + q[1] * .4), q[2] * 3, 0, 7); c.fill(); });
  const straw = scatter(70, 5, (c, x, y, q) => { c.strokeStyle = q[0] > .5 ? '#e3c98f' : '#8f6f42'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (q[1] - .5) * 34, y + (q[2] - .5) * 20); c.stroke(); });
  const both = (...f) => c => f.forEach(g => g(c));
  // c colour, mm size of one tile, n noise [cellsX, cellsY, strength], g grain, e relief, tones unit-to-unit variation
  const M = {
    facing: { c: [186, 78, 52], mm: 380, n: [[5, 4, 26], [36, 30, 18]], g: 16, e: 30, tones: [0, '#5a1c1838', '#f3a06a2e', '#3c1a2a2a', '#ffcf9f1c'], x: both(dots(60, 3, '#6d2a1c88', .8, 2), dots(30, 8, '#f0b48a77', .6, 1.6)) },
    brick: { c: [172, 74, 54], mm: 420, n: [[4, 4, 22], [30, 30, 20]], g: 18, e: 30, tones: [0, '#4a1a1430', '#ffb07a22', '#5b2a2030'], x: dots(80, 4, '#59211899', .8, 2.2) },
    aac: { c: [222, 222, 214], mm: 420, n: [[5, 5, 8], [50, 50, 10]], g: 10, e: 14, tones: [0, '#8a8a7a14', '#ffffff30'], x: dots(420, 6, '#a3a39a88', .5, 1.3) },
    cblock: { c: [156, 158, 156], mm: 420, n: [[6, 6, 14], [60, 60, 34]], g: 30, e: 44, tones: [0, '#3b3f4420', '#ffffff20'], x: dots(130, 7, '#5f625f88', .8, 1.8) },
    ceramic: { c: [214, 118, 68], mm: 300, n: [[4, 4, 14], [40, 8, 10]], g: 8, e: 10, tones: [0, '#7a321222', '#ffd9a022'], x: c => { for (let x = 0; x < N; x += 16) { c.fillStyle = '#7c36162e'; c.fillRect(x, 0, 5, N); c.fillStyle = '#ffe0b82a'; c.fillRect(x + 5, 0, 2, N); } } },
    sandlime: { c: [232, 229, 217], mm: 420, n: [[5, 5, 8], [60, 60, 8]], g: 10, e: 10, tones: [0, '#7d785f18', '#ffffff30'] },
    hollow: { c: [218, 138, 92], mm: 320, n: [[4, 4, 18], [36, 8, 10]], g: 10, e: 12, tones: [0, '#7a321224', '#ffe2b626'], x: c => { for (let y = 0; y < N; y += 32) { c.fillStyle = '#7c361630'; c.fillRect(0, y, N, 5); } } },
    sundried: { c: [184, 148, 98], mm: 380, n: [[5, 5, 24], [34, 34, 22]], g: 16, e: 36, tones: [0, '#5c401c26', '#ffe9b826'], x: straw },
    concrete: { c: [168, 171, 170], mm: 700, n: [[4, 3, 22], [18, 18, 10], [70, 70, 8]], g: 8, e: 12, x: dots(60, 9, '#77797988', .8, 2) },
    timber: { c: [222, 176, 108], mm: 260, n: [[26, 2, 30], [70, 3, 20], [5, 2, 14]], g: 6, e: 8, tones: [0, '#8a521c20', '#fff0c420'] },
    wool: { c: [240, 206, 92], mm: 420, n: [[5, 12, 26], [24, 60, 22]], g: 14, e: 40, tones: [0, '#a8741020', '#fff6c020'], x: scatter(520, 11, (c, x, y, q) => { c.strokeStyle = q[0] > .5 ? '#fff3b066' : '#a9780f4d'; c.lineWidth = .9; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14 + q[1] * 16, y + (q[2] - .5) * 22, x + 26 + q[1] * 26, y + (q[3] - .5) * 12); c.stroke(); }) },
    eps: { c: [246, 248, 250], mm: 200, n: [[4, 4, 4]], g: 2, e: 0, tones: [0, '#6f8ea512', '#ffffff40'], x: c => { const r = rnd(21), s = N / 16; for (let j = -1; j <= 16; j++) for (let i = -1; i <= 16; i++) { const a = (i + 16) % 16, b = (j + 16) % 16, x = (i + (b % 2 ? .5 : 0) + .5 + (hash(a, b, 1) - .5) * .3) * s, y = (j + .5 + (hash(a, b, 2) - .5) * .3) * s; c.fillStyle = hash(a, b, 3) > .5 ? '#ffffff' : '#eef3f6'; c.strokeStyle = '#c9d5dd'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, s * .52, 0, 7); c.fill(); c.stroke(); } } },
    osb: { c: [206, 160, 94], mm: 460, n: [[4, 4, 10]], g: 8, e: 0, x: scatter(620, 13, (c, x, y, q) => { c.save(); c.translate(x, y); c.rotate((q[0] - .5) * 2.4); c.fillStyle = `hsl(${32 + q[1] * 9} ${44 + q[2] * 18}% ${50 + q[3] * 24}%)`; c.fillRect(0, 0, 18 + q[2] * 34, 5 + q[1] * 9); c.strokeStyle = '#7a4d1c44'; c.lineWidth = .8; c.strokeRect(0, 0, 18 + q[2] * 34, 5 + q[1] * 9); c.restore(); }) },
    board: { c: [229, 228, 222], mm: 600, n: [[4, 4, 5]], g: 4, e: 4 },
    panel: { c: [74, 98, 112], mm: 700, n: [[5, 4, 12], [40, 40, 6]], g: 6, e: 8, tones: [0, '#0b1a2620', '#d7eaf418'] },
    render: { c: [240, 226, 200], mm: 260, n: [[5, 5, 8], [44, 44, 14], [90, 90, 10]], g: 6, e: 60 },
    plaster: { c: [246, 241, 232], mm: 700, n: [[3, 4, 9], [12, 14, 5]], g: 3, e: 8 },
    clay: { c: [190, 150, 98], mm: 420, n: [[5, 5, 20], [30, 30, 14]], g: 10, e: 34, x: straw },
    mortar: { c: [196, 190, 176], mm: 260, n: [[40, 40, 14]], g: 16, e: 20 },
    claymortar: { c: [160, 126, 80], mm: 260, n: [[40, 40, 14]], g: 14, e: 20 },
    glue: { c: [208, 208, 202], mm: 260, n: [[40, 40, 6]], g: 6, e: 6 },
    steel: { c: [146, 158, 168], mm: 200, n: [[3, 80, 40]], g: 8, e: 10 },
    slab: { c: [190, 186, 176], mm: 800, n: [[5, 4, 14], [60, 60, 10]], g: 8, e: 16 }
  };
  const bases = {}, pats = {};
  function base(mat) {
    if (bases[mat]) return bases[mat];
    const m = M[mat], cv = document.createElement('canvas'); cv.width = cv.height = N;
    const c = cv.getContext('2d'), im = c.createImageData(N, N), d = im.data, r = rnd(mat.length * 97 + 11), ns = m.n.map(([x, y], i) => noise(x, y, 31 + i * 17 + mat.length)), rel = ns.at(-1);
    for (let i = 0; i < N * N; i++) {
      let v = (r() - .5) * m.g; ns.forEach((n, k) => v += (n[i] - .5) * m.n[k][2]);
      const x = i % N, up = (i - N + N * N) % (N * N), lf = i - x + (x + N - 1) % N;
      v += (rel[i] * 2 - rel[up] - rel[lf]) * m.e;                      // light from the upper left
      for (let k = 0; k < 3; k++) d[i * 4 + k] = m.c[k] + v; d[i * 4 + 3] = 255;
    }
    c.putImageData(im, 0, 0); m.x?.(c);
    return bases[mat] = cv;
  }
  const tctx = document.createElement('canvas').getContext('2d');
  const SHADE = ['', '#ffffff3a', '#1a122e6b'];                         // front, top, end
  const tiles = {};
  function shaded(mat, tone, face) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d');
    if (mat === 'timberH') { c.translate(N, 0); c.rotate(Math.PI / 2); c.drawImage(base('timber'), 0, 0); c.setTransform(1, 0, 0, 1, 0, 0); }
    else c.drawImage(base(mat), 0, 0);
    const t = M[mat]?.tones?.[tone]; for (const f of [t, SHADE[face]]) if (f) { c.fillStyle = f; c.fillRect(0, 0, N, N); }
    return cv;
  }
  const pat = (mat, tone, face) => pats[mat + tone + face] ||= tctx.createPattern(shaded(mat, tone, face), 'repeat');
  // drawImage from a 2 by 2 sheet of the texture is about 30 times faster than a pattern fill
  function tile(mat, tone, face) {
    const key = mat + tone + face; if (tiles[key]) return tiles[key];
    const cv = document.createElement('canvas'), one = shaded(mat, tone, face); cv.width = cv.height = 2 * N; const c = cv.getContext('2d');
    for (const x of [0, N]) for (const y of [0, N]) c.drawImage(one, x, y); return tiles[key] = cv;
  }
  const mmOf = mat => (M[mat] || M.timber).mm / N;

  // ---- drawing ----
  function painter(c, cam) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), S = cam.s;
    const ex = [S * cy, S * sy * sp], ey = [0, -S * cp], ez = [S * sy, -S * cy * sp];
    const P = (x, y, z) => [cam.x + ex[0] * x + ez[0] * z, cam.y + ex[1] * x + ey[1] * y + ez[1] * z];
    const dn = [0, -ey[1]], fz = [-ez[0], -ez[1]];
    function face(o, u, v, w, h, fill, k, ox, oy) {
      const over = .5 / (S * k), W = w / k, H = h / k; c.setTransform(u[0] * k, u[1] * k, v[0] * k, v[1] * k, o[0], o[1]);
      for (let y = 0; y < H; y += N) for (let x = 0; x < W; x += N) { const a = Math.min(N, W - x), b = Math.min(N, H - y); c.drawImage(fill, ox, oy, a, b, x, y, a + over, b + over); }
    }
    const plain = (o, u, v, x, y, w, h, fill) => { c.setTransform(u[0], u[1], v[0], v[1], o[0], o[1]); c.fillStyle = fill; c.fillRect(x, y, w, h); };
    // see: which faces are visible, 1 top + 2 end + 4 front
    function box(x, y, z, w, h, d, mat, tone = 0, seed = 0, edge = 0, holes = 0, see = 7) {
      const k = mmOf(mat), ox = Math.floor(seed * 977) % N, oy = Math.floor(seed * 5501) % N, top = P(x, y + h, z + d), fr = P(x, y + h, z), rt = P(x + w, y + h, z);
      if (see & 1) face(top, ex, fz, w, d, tile(mat, tone, 1), k, ox, oy);
      if (holes && see & 1) { const nx = Math.max(2, Math.round(w / holes)), nz = Math.max(2, Math.round(d / holes)), a = w / nx, b = d / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) plain(top, ex, fz, a * (i + .22), b * (j + .22), a * .56, b * .56, '#2b0f08b8'); }
      if (see & 2) face(rt, ez, dn, d, h, tile(mat, tone, 2), k, oy, ox);
      if (!(see & 4)) return;
      face(fr, ex, dn, w, h, tile(mat, tone, 0), k, ox, oy);
      if (edge * S > .7 && !cam.fast) { plain(fr, ex, dn, 0, 0, w, edge, '#fff4e02e'); plain(fr, ex, dn, 0, h - edge, w, edge, '#1a0d1238'); plain(fr, ex, dn, w - edge, 0, edge, h, '#1a0d1224'); }
    }
    function poly(pts, fill) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = fill; c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...P(...p))); c.closePath(); c.fill(); }
    function rod(a, b, w, col = '#8d9aa5') { const p = P(...a), q = P(...b); c.setTransform(1, 0, 0, 1, 0, 0); c.lineCap = 'round'; for (const [lw, st] of [[w, '#3d4852'], [w * .62, col]]) { c.strokeStyle = st; c.lineWidth = Math.max(1, lw * S); c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); } }
    // a thin trowelled coat with an uneven edge
    function coat(X, H, z, t, mat, pic) {
      const pts = [[0, 0]], a = Math.min(26, X * .05);
      for (let y = 0; y <= H; y += 40) pts.push([X + Math.sin(y * .021 + 1) * a + Math.sin(y * .061) * a * .4, y]);
      for (let x = X; x >= 0; x -= 40) pts.push([x, H + Math.sin(x * .019) * a * .8 + Math.sin(x * .053) * a * .4]);
      pts.push([0, H]);
      const k = mmOf(mat), draw = (zz, fill) => { const o = P(0, 0, zz); c.setTransform(ex[0] * k, ex[1] * k, dn[0] * k, dn[1] * k, o[0], o[1]); c.fillStyle = fill; c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x / k, -y / k)); c.closePath(); c.fill(); };
      for (let i = 4; i > 0; i--) draw(z + t * i / 4, `rgb(${M[mat].c.map(v => v * .6 | 0)})`); if (pic) { const f = coatPic(mat, X, H, S); c.setTransform(ex[0] / f.px, ex[1] / f.px, dn[0] / f.px, dn[1] / f.px, ...P(0, H + 50, z)); c.drawImage(f, 0, 0); } else draw(z, pat(mat, 0, 0));
    }
    // a ready-made picture laid on the front plane, px pixels per mm
    const sheet = (img, sx, sy, w, h, x, y, z, px) => { const o = P(x, y, z); c.setTransform(ex[0] / px, ex[1] / px, dn[0] / px, dn[1] / px, o[0], o[1]); c.drawImage(img, sx, sy, w, h, 0, 0, w, h); };
    return { P, box, poly, rod, coat, plain, sheet, ex, dn, c, S };
  }

  // Which part of each layer shows: every layer in front stops shorter and lower
  function layout(ls, base = 1300, tall = 1500) {
    const solid = ls.filter(l => l.type !== 'gap').length, W = base + 110 * solid, H = tall, lo = solid < 3 ? .66 : solid < 4 ? .46 : .36, it = []; let z = 0, k = 0;
    for (const l of ls) {
      const f = l.type === 'gap' || solid < 2 ? 1 : k / (solid - 1), t = thick(l);
      it.push({ id: l.id, l, k, X: W * (lo + (1 - lo) * f), H: H * (lo + .2 + (.8 - lo) * f), z, t }); z += t; if (l.type !== 'gap') k++;
    }
    return { it, W, H, Z: z, solid };
  }
  const DROP = 130, spanOf = l => l.type === 'mas' ? 620 : 280, lifeOf = l => spanOf(l) + DROP;  // ms: one piece falls, a whole layer goes up
  const rowsOf = (l, H) => Math.max(1, Math.round(H / (l.h + l.jh)));
  const mortarOf = l => l.mat === 'sundried' ? 'claymortar' : l.jh <= 4 ? 'glue' : 'mortar';
  // Front of a brick or block layer drawn once, so that turning the wall costs one picture instead of hundreds of bricks
  const fronts = new Map(), FW = 2400, FH = 1600;
  function front(l, S) {
    const px = clamp(Math.ceil(S * 10) / 10, .2, .7), key = [l.mat, l.l, l.h, l.w, l.jh, l.jv, l.n > 1, px].join(); let cv = fronts.get(key);
    if (cv) { fronts.delete(key); fronts.set(key, cv); return cv; }
    cv = document.createElement('canvas'); cv.width = FW * px; cv.height = FH * px; cv.px = px; cv.y0 = FH * px;
    const o = { l, X: FW, H: FH, z: 0, t: thick(l) }, p = painter(cv.getContext('2d'), { yaw: 0, pitch: 0, s: px, x: 0, y: FH * px });
    layerOps(o, {}, null, true, true).forEach(q => q.run(p, 1e9));
    fronts.set(key, cv); if (fronts.size > 10) fronts.delete(fronts.keys().next().value);
    return cv;
  }
  function coatPic(mat, X, H, S) {
    const px = clamp(Math.ceil(S * 10) / 10, .2, .7), key = ['coat', mat, X, H, px].join(); let cv = fronts.get(key); if (cv) return cv;
    cv = document.createElement('canvas'); cv.width = (X + 60) * px; cv.height = (H + 50) * px; cv.px = px;
    painter(cv.getContext('2d'), { yaw: 0, pitch: 0, s: px, x: 0, y: (H + 50) * px }).coat(X, H, 0, 0, mat);
    fronts.set(key, cv); if (fronts.size > 10) fronts.delete(fronts.keys().next().value);
    return cv;
  }
  // A layer as a list of steps in painting order. A step is finished once the layer is "end" ms old.
  function layerOps(o, x, before, done, flatOnly) {
    const { l, X, H, z, t } = o, ops = [], SPAN = spanOf(l);
    const step = (q, f) => { const end = done ? 0 : q * SPAN + DROP; ops.push({ end, run: (p, age) => f(p, q2 => done ? 1 : clamp((age - q2 * SPAN) / DROP, 0, 1), age >= end) }); };
    const put = (p, v, f) => { if (v <= 0) return; if (v < 1) p.c.globalAlpha = v; f((1 - v) * (1 - v) * 260); p.c.globalAlpha = 1; };
    const covered = (xx, yy) => done && before && xx + 340 < before.X && yy + 260 < before.H;
    if (l.type === 'mas') {
      const { l: L, h, w, jh, jv, n } = l, rows = rowsOf(l, H), bond = n > 1 && Math.abs(L - 2 * w - 10) <= 15;
      const mo = mortarOf(l), nt = M[l.mat].tones.length, big = h > 120, hs = { ceramic: 42, hollow: 36, facing: 62 }[l.mat] || 0;
      const each = x.mesh && l.mat !== 'facing' ? Math.max(1, Math.round(x.mesh / (h + jh))) : 0;
      const flat = flatOnly ? 1e9 : X - L / 2 - 20;                     // left of this, neighbours hide all but the front faces
      const high = rows * (h + jh) - jh, pic = o.fast && done;
      const slotsOf = r => { const a = []; for (let d = 0; d < n;) { const two = bond && n - d >= 2 && (r % 2 || d) ? 2 : 1; a.push([d, two]); d += two; } return a; };
      const lenOf = two => two === 2 ? w : L, saw = two => lenOf(two) > 300, stopOf = r => X - (r % 2 ? 130 : 0);   // long blocks are cut, bricks are left toothed
      const fits = (a, r, two) => saw(two) ? a < stopOf(r) - 40 : a + lenOf(two) / 2 <= X;
      const endOf = (r, two) => { const stp = lenOf(two) + jv, off = r % 2 ? -stp / 2 : 0, m = saw(two) ? stopOf(r) - 40.01 : X - lenOf(two) / 2, e = off + Math.floor((m - off) / stp) * stp + lenOf(two); return saw(two) ? Math.min(e, stopOf(r)) : e; };
      const least = [0, 1].map(r => Math.min(...slotsOf(r).map(q => endOf(r, q[1]))));      // how far every even and odd row reaches at any depth
      if (done && !pic && flat > 0 && jh > 0) step(0, p => p.box(0, 0, z + 4, Math.min(flat + jv + 2, FW), high - 3, 1, mo, 0, .3, 0, 0, 4));
      for (let r = 0; r < rows; r++) step(r / rows * .92 + .08, (p, at, ready) => {
        const y = r * (h + jh), top = r === rows - 1, slots = slotsOf(r), b = r ? jh : 0; let end = 0;
        o.shade?.(p, at(r / rows * .92), y, y + h + jh);
        if (top && ready && !flatOnly) p.box(0, y, z + 5, least[r % 2] - 5, h - 4, t - 10, jh ? mo : l.mat, 0, .6, 0, 0, 1);   // joints seen from above
        for (let s = slots.length - 1; s >= 0; s--) {
          const [d, two] = slots[s], len = lenOf(two), dep = two === 2 ? 2 * w + 10 : w, zz = z + d * (w + 10), stp = len + jv, ahead = s ? endOf(r, slots[s - 1][1]) : 0;
          for (let a = r % 2 ? -stp / 2 : 0, i = 0; fits(a, r, two); a += stp, i++) {
            const x0 = Math.max(0, a), ww = (saw(two) ? Math.min(a + len, stopOf(r)) : a + len) - x0; if (ww < 25) continue;
            const inner = x0 + ww <= flat, tail = !fits(a + stp, r, two); end = Math.max(end, x0 + ww);
            if (done && inner && !top && (d || pic) || flatOnly && d || covered(x0 + ww, y + h)) continue;
            const v = at(r / rows * .92 + x0 / X * .08);
            put(p, v, up => {
              // which faces can be seen: the front unless a nearer brick hides it, the top until the next row covers it, the end of the last one
              const falls = v < 1, bare = d ? x0 + ww > ahead + 1 : !pic, side = tail || falls && !d;
              const see = (bare ? 4 : 0) | (top || !done || x0 + ww > least[(r + 1) % 2] + 1 ? 1 : 0) | (side ? 2 : 0), ms = see & (tail ? 6 : 4);
              if (jh > 0 && !falls && ms && !(inner && (d || done && !top))) p.box(x0, y - b + up, zz + 5, ww + (tail ? 0 : jv), h + b - 3, dep - 5, mo, 0, hash(r, i, 9), 0, 0, ms);
              p.box(x0, y + up, zz, ww, h, dep, l.mat, Math.floor(hash(r, i, d) * nt), hash(i, r, d + 3), falls ? 0 : big ? 5 : 4, top || !inner ? hs : 0, see);
            });
          }
        }
        if (pic) { const f = front(l, p.S); p.sheet(f, 0, f.y0 - (y + h) * f.px, Math.min(FW, endOf(r, slots[0][1])) * f.px, (h + b + (r ? 2 : 0)) * f.px, 0, y + h, z, f.px); }
        if (each && r && r % each === 0 && ready) for (const q of [.25, .75]) p.rod([end - 30, y - jh / 2, z + t * q], [end + 70, y - jh / 2, z + t * q], 6);
      });
    } else if (l.type === 'ins' || l.mat === 'panel') {
      const pn = l.mat === 'panel', w = pn ? Math.max(l.sw, l.sh) : l.mat === 'eps' ? 1000 : 1200, h = pn ? Math.min(l.sw, l.sh) : l.mat === 'eps' ? 500 : 600, j = pn ? 8 : 2, rows = Math.ceil(H / (h + j)), nt = M[l.mat].tones.length;
      for (let r = 0; r < rows; r++) for (let a = r % 2 && !pn ? -w / 2 : 0, i = 0; a < X; a += w + j, i++) {
        const x0 = Math.max(0, a), ww = Math.min(a + w, X - (r % 2 ? 50 : 0)) - x0, y = r * (h + j), hh = Math.min(h, H - y), q = r / rows * .7 + i * .12, k = i; if (ww < 20 || hh < 20 || covered(x0 + ww, y + hh)) continue;
        step(q, (p, at) => put(p, at(q), up => p.box(x0, y + up, z, ww, hh, t, l.mat, Math.floor(hash(r, k, 4) * nt), hash(r, k, 5), pn ? 5 : 3)));
      }
    } else if (l.type === 'sheet') {
      for (let a = 0, i = 0; a < X - 20; a += l.sw + 3, i++) { const x0 = a, k = i; step(k * .3, (p, at) => put(p, at(k * .3), up => {
        const w = Math.min(l.sw, X - x0), top = p.P(x0, H + up, z); p.box(x0, up, z, w, H, t, l.mat, 0, hash(k, 2, 2), 4);
        for (let sx = 40; sx < w; sx += 300) for (let sy = 60; sy < H - 30; sy += 200) p.plain(top, p.ex, p.dn, sx, sy, 9, 9, '#4d3a2870');
      })); }
    } else if (l.type === 'coat') step(1, (p, at, ready) => { const v = ready ? 1 : at(0) * .25 + at(.33) * .25 + at(.66) * .25 + at(1) * .25; if (v > 0) p.coat(X, H * v, z, t, l.mat, o.fast && o.rest && done); });
    else if (l.type === 'rc') step(1, (p, at, ready) => {
      const v = ready ? 1 : at(0) * .25 + at(.33) * .25 + at(.66) * .25 + at(1) * .25, h = H * v, zs = t > 140 ? [t - 40, 40] : [t / 2];
      if (!ready) for (const q of zs) for (let a = 90; a < X; a += 200) p.rod([a, 20, z + q], [a, H + 130, z + q], 13, '#a8765a');
      if (h > 5) p.box(0, 0, z, X, h, t, 'concrete', 0, .3, 5);
      for (const q of zs) { for (let a = 90; a < X; a += 200) if (ready) p.rod([a, H, z + q], [a, H + 130, z + q], 13, '#a8765a'); for (let y = 110; y < h - 40; y += 200) p.rod([X, y, z + q], [X + 90, y, z + q], 13, '#a8765a'); }
    });
    else if (l.type === 'frame') {
      const b = l.b, s = Math.max(l.s, b + 20), cnt = Math.floor((X - b) / s) + 1;
      step(0, (p, at) => put(p, at(0), up => p.box(0, up, z, X, b, t, 'timberH', 0, .2, 3)));
      for (let i = 0; i <= cnt; i++) {
        const a = Math.min(i * s, X - b), k = i; if (i && a <= (i - 1) * s + b) break;
        const q1 = .1 + i / cnt * .5, q2 = .5 + i / cnt * .4, bay = Math.min(s - b, X - b - a - b), hh = (H - 2 * b) * (i >= cnt - 1 ? .46 : .74);
        step(q1, (p, at) => put(p, at(q1), up => p.box(a, b + up, z, b, H - 2 * b, t, 'timber', k % 3, hash(k, 1, 1), 3)));
        if (bay > 30) step(q2, (p, at) => put(p, at(q2), up => p.box(a + b, b + up, z + 4, bay, hh, t - 8, 'wool', k % 3, hash(k, 3, 3), 3)));
      }
      step(.6, (p, at) => put(p, at(.6), up => p.box(0, H - b + up, z, X, b, t, 'timberH', 0, .7, 3)));
    }
    return ops;
  }
  // The whole picture as steps, from the ground and the inside face to the outside. of(step) is the layer whose age counts.
  function wallOps(items, x, { box: { W, Z }, near, hot, away, fast, age = () => 1e9 }) {
    const g = -90, solid = items.filter(o => o.l.type !== 'gap'), ops = [];
    ops.push({ end: -1e9, run: p => {
      const far = near ? 190 : 480; for (let i = 4; i > 0; i--) { const s = i * (near ? 12 : 32); p.poly([[-70 - s, g, -70 - s], [W + 130 + s, g, -70 - s], [W + far + s, g, 110 - s], [W + far + s, g, Z + far / 2 + s], [40 - s, g, Z + 240 + s], [-70 - s, g, Z + 70 + s]], '#1b1a3a12'); }
      p.box(-70, g, -70, W + 200, 90, Z + 140, 'slab', 0, .4, 5);
    } });
    for (let i = solid.length - 1; i >= 0; i--) {
      const o = solid[i], f = solid[i - 1], done = age(o) >= lifeOf(o.l); o.fast = fast;
      for (const q of layerOps(o, x, f && !away && age(f) >= lifeOf(f.l) ? f : null, done)) ops.push({ ...q, o });
      if (hot === o.id) ops.push({ end: 0, o, run: p => p.poly([[0, 0, o.z], [o.X, 0, o.z], [o.X, o.H, o.z], [0, o.H, o.z]], '#ffffff52') });
      if (!f) continue;
      // shadow of the layer in front. A wall going up casts it row by row, so that finished rows need no repainting
      const s = Math.min((o.z - f.z) * .6 + 14, 230, o.X - f.X), h = Math.min(f.H, o.H), cap = h - s * .6, up = age(f) < lifeOf(f.l);
      const shade = (p, fa, y0 = 0, y1 = 1e9) => { if (s > 2 && fa > 0 && y0 < cap) for (const m of [1, .8]) p.poly([[f.X - 60, y0, o.z], [f.X + s * m, y0, o.z], [f.X + s * m, Math.min(y1, cap), o.z], [f.X - 60, y1 < cap ? y1 : h, o.z]], 'rgba(24,16,48,' + .17 * fa + ')'); };
      f.shade = up && f.l.type === 'mas' ? shade : null;
      if (!f.shade) ops.push({ end: up ? lifeOf(f.l) : 0, o: f, run: (p, a) => shade(p, clamp(a / lifeOf(f.l), 0, 1)) });
      if (x.ties && i === 1 && f.l.type === 'mas') ops.push({ end: lifeOf(o.l), o, run: (p, a) => { if (a >= lifeOf(o.l)) for (let y = 225; y < o.H - 60; y += 450) for (let b = 200 + (y % 900 > 300 ? 0 : 300); b < o.X - 40; b += 600) if (b > f.X - 60 || y > f.H - 40) p.rod([b, y, o.z], [b, y, o.z - 95], 9, '#d5dde3'); } });
    }
    return ops;
  }
  function dim(c) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#0c1440'; c.globalAlpha = .3; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  function draw(c, items, x, cam, opt) {
    const p = painter(c, cam); for (const q of wallOps(items, x, opt)) q.run(p, 1e9);
    if (opt.night) dim(c); c.setTransform(1, 0, 0, 1, 0, 0); return p;
  }
  function fit(cam, b, w, h) {                                          // scale and centre a wall in a w by h area
    const p = painter(tctx, { ...cam, s: 1, x: 0, y: 0 }); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const x of [-90, 0, b.W + 140]) for (const y of [-100, b.H + 30]) for (const z of [-80, b.Z + 80]) { if (y > 0 && (z < 0 || x < 0)) continue; const q = p.P(x, y, z); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const s = Math.min(w / (x1 - x0), h / (y1 - y0), cam.max || 1e9);
    return { s, x: (w - (x1 - x0) * s) / 2 - x0 * s, y: h - y1 * s, top: h - (y1 - y0) * s };
  }
  const night = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; };

  // A still picture for cards. mm = millimetres across, so several cards can share one scale
  const shots = new Map();
  function thumb(cv, ls, x, max, only) {                                // only: use a stored picture or do nothing
    const r = Math.min(devicePixelRatio || 1, 2), w = Math.round((cv.clientWidth || 180) * r), h = Math.round((cv.clientHeight || 130) * r), nt = night(), key = JSON.stringify([ls, x.ties, x.mesh, w, h, max, nt]);
    let im = shots.get(key); if (!im && only) return false;
    if (!im) {
      im = document.createElement('canvas'); im.width = w; im.height = h;
      const o = layout(ls, 760, 900), cam = { yaw: .66, pitch: .4, max: max * r || 0 }, f = fit(cam, o, w - 8 * r, h - 8 * r);
      draw(im.getContext('2d'), o.it, x, { ...cam, s: f.s, x: f.x + 4 * r, y: f.y + 4 * r }, { box: o, night: nt, near: true });
      shots.set(key, im); if (shots.size > 70) shots.delete(shots.keys().next().value);
    }
    cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0); return true;
  }
  // The outside of a wall seen straight on, as a picture that repeats: w and h in mm, S in px per mm
  const skins = new Map();
  function skin(l, S) {
    const px = [.04, .07, .11, .18].find(v => v >= S) || .25, key = JSON.stringify([l.type, l.mat, l.l, l.h, l.w, l.jh, l.jv, l.n > 1, px]); if (skins.has(key)) return skins.get(key);
    const a = l.l + l.jv, b = 2 * (l.h + l.jh), mas = l.type === 'mas' && a <= FW && b <= FH, mat = l.type === 'rc' ? 'concrete' : l.type === 'frame' ? 'timber' : l.mat, f = mas ? front(l, .3) : base(mat);
    const w = mas ? Math.floor(FW / a) * a : M[mat].mm, h = mas ? Math.floor(FH / b) * b : M[mat].mm, cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(w * px)); cv.height = Math.max(8, Math.round(h * px));
    const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; if (mas) c.drawImage(f, 0, f.y0 - h * f.px, w * f.px, h * f.px, 0, 0, cv.width, cv.height); else c.drawImage(f, 0, 0, cv.width, cv.height);
    const out = { url: cv.toDataURL('image/jpeg', .85), w, h }; skins.set(key, out); return out;
  }
  function swatch(mat) { return base(M[mat] ? mat : 'steel').toDataURL('image/jpeg', .82); }

  class Stage {
    constructor(el, pick) {
      el.innerHTML = '<canvas tabindex="0" role="img"></canvas><svg class="lead" aria-hidden="true"></svg><div class="tags"></div>';
      Object.assign(this, { el, pick, cv: el.children[0], svg: el.children[1], tags: el.children[2], yaw: .62, pitch: .34, ex: 0, exT: 0, live: new Map(), ls: [], x: {}, hot: '', raf: 0, sig: '', lag: 0 });
      this.c = this.cv.getContext('2d'); this.bake = document.createElement('canvas'); this.b = this.bake.getContext('2d');
      let g = null; const cv = this.cv;
      cv.addEventListener('pointerdown', e => { g = [e.clientX, e.clientY, this.yaw, this.pitch]; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', e => { if (g) this.turn(g[2] - (e.clientX - g[0]) * .006, g[3] + (e.clientY - g[1]) * .004 * (e.pointerType === 'mouse')); });
      for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => g = null);
      cv.addEventListener('keydown', e => { const d = { ArrowLeft: [.08, 0], ArrowRight: [-.08, 0], ArrowUp: [0, .06], ArrowDown: [0, -.06] }[e.key]; if (d) { e.preventDefault(); this.turn(this.yaw + d[0], this.pitch + d[1]); } });
      this.tags.addEventListener('pointerover', e => { this.hot = e.target.closest('button')?.dataset.id || ''; this.kick(); });
      this.tags.addEventListener('pointerleave', () => { this.hot = ''; this.kick(); });
      this.tags.addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b.dataset.id); });
      this.ro = new ResizeObserver(() => this.kick()); this.ro.observe(el);
      this.mo = new MutationObserver(() => this.kick()); this.mo.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    }
    calm = matchMedia('(prefers-reduced-motion:reduce)');
    turn(y, p) { this.yaw = clamp(y, .12, 1.15); this.pitch = clamp(p, .08, .85); this.kick(); }
    explode(on) { this.exT = on ? 1 : 0; this.kick(); }
    set(ls, x, tag, alt) {
      const o = layout(ls), now = performance.now(), ids = new Set(ls.map(l => l.id));
      for (const id of this.live.keys()) if (!ids.has(id)) this.live.delete(id);
      const add = this.live.size > 0; let wait = add ? 360 : 40;         // first the wall makes room, then the new layer goes up
      [...o.it].reverse().forEach(t => { const s = this.live.get(t.id); if (s) { s.to = t; s.l = t.l; } else { this.live.set(t.id, { ...t, to: t, born: now + wait }); wait += t.l.type === 'mas' ? 560 : 300; } });
      if (!this.box || !add) this.box = { W: o.W, H: o.H, Z: o.Z }; this.boxTo = o; this.ls = ls; this.x = x; this.cv.setAttribute('aria-label', alt);
      this.tags.innerHTML = [...ls].reverse().map(l => `<button data-id="${l.id}">${tag(l)}</button>`).join('');
      this.sig = ''; this.of = this.named = null; this.kick(); clearTimeout(this.safe); this.safe = setTimeout(() => { if (this.raf) this.frame(performance.now(), true); }, wait + 1800);
    }
    kick() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t)); } if (document.hidden) this.frame(performance.now(), true); }
    frame(now, finish) {
      cancelAnimationFrame(this.raf); this.raf = 0;
      const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h || !this.boxTo) return;
      const still = finish || this.calm.matches, dt = now - this.last, q = still ? 1 : 1 - Math.exp(-Math.min(60, dt) / 70); this.last = now; let moving = false, building = false, waiting = false;
      const ease = (o, k, to) => { o[k] += (to - o[k]) * q; if (Math.abs(to - o[k]) > (k === 'ex' ? .004 : .8)) moving = true; else o[k] = to; };
      for (const s of this.live.values()) { for (const k of ['X', 'H', 'z', 't']) ease(s, k, s.to[k]); if (still) s.born = -1e9; else if (now < s.born) waiting = true; else if (now - s.born < lifeOf(s.l)) building = true; }
      for (const k of ['W', 'H', 'Z']) ease(this.box, k, this.boxTo[k]); ease(this, 'ex', this.exT);
      // a device that cannot keep up gets a softer picture while things move, and a sharp one once they stop
      if (dt > 4 && dt < 400 && this.ran) { this.lag = this.lag * .9 + (dt > 30 ? .1 : 0); if (this.lag > .55) this.low = true; }
      const n = this.ls.length, nt = night(), full = Math.min(devicePixelRatio || 1, 2), view = [this.yaw, this.pitch, this.ex, w, h, full, this.hot, nt, this.box.W, this.box.H, this.box.Z, ...[...this.live.values()].flatMap(s => [s.X, s.H, s.z, s.t])].join(), fresh = view !== this.view; this.view = view;
      if (fresh) this.since = now;
      const settled = still || !building && !waiting && !moving && now - this.since > 130, mode = settled ? 'sharp' : building ? 'build' : 'fast';
      this.ran = !settled; if (!settled) this.raf = requestAnimationFrame(t => this.frame(t));
      const sig = view + mode; if (sig === this.sig && mode !== 'build') return;     // nothing new to draw
      const narrow = w < 560; if (narrow && (this.of !== this.ls || this.at0 !== w)) {      // room for the longest word of the names, whatever the language
        this.of = this.ls; this.at0 = w; this.tags.className = 'tags'; const bs = [...this.tags.children]; for (const b of bs) b.style.width = 'min-content'; this.word = Math.max(0, ...bs.map(b => b.offsetWidth));
      }
      const r = settled || !this.low ? full : full * .6, tw = narrow ? clamp(Math.ceil(this.word) + 10, 112, Math.max(112, w * .4)) : 200, foot = narrow ? 58 : 84, head = narrow ? 14 : 40, pad = narrow ? 8 : 34, cw = Math.round(w * r), ch = Math.round(h * r), c = this.c;
      if (this.cv.width !== cw || this.cv.height !== ch) { this.cv.width = cw; this.cv.height = ch; }
      const gap = this.ex * 170, box = { ...this.box, Z: this.box.Z + gap * Math.max(0, n - 1) };
      const f = fit(this, box, w - tw - pad * 2, h - foot - head), cam = { yaw: this.yaw, pitch: this.pitch, s: f.s * r, x: (f.x + pad) * r, y: (f.y + head) * r, fast: mode === 'fast' }, age = o => now - o.born;
      const items = this.ls.map((l, i) => { const s = this.live.get(l.id); return { ...s, l, z: s.z + i * gap, rest: s.X === s.to.X && s.H === s.to.H }; }), opt = { box, hot: this.hot, away: gap > 1, age, fast: mode === 'fast' };
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch);
      const p = painter(c, cam);
      if (mode === 'build') {                                           // finished pieces are painted once into a spare canvas and reused
        if (sig !== this.sig) { this.bake.width = cw; this.bake.height = ch; this.ops = wallOps(items, this.x, opt); this.at = 0; this.bp = painter(this.b, cam); }
        const ops = this.ops, old = q => q.o ? now - q.o.born : 1e9;
        while (this.at < ops.length && old(ops[this.at]) >= ops[this.at].end) { const q = ops[this.at++]; q.run(this.bp, old(q)); }
        c.drawImage(this.bake, 0, 0);
        for (let i = this.at; i < ops.length; i++) { const a = old(ops[i]); if (a > 0) ops[i].run(p, a); }
      } else for (const q of wallOps(items, this.x, opt)) { const a = q.o ? now - q.o.born : 1e9; if (a > 0) q.run(p, a); }
      if (nt) dim(c); this.sig = sig; if (!fresh && this.named === this.ls) return; this.named = this.ls;
      // names on the right, each with a line to its own strip of the wall
      const bs = [...this.tags.children], y0 = Math.max(f.top + head, 34), y1 = h - foot - 26, st = Math.min(74, (y1 - y0) / Math.max(1, n)), mid = (y0 + y1) / 2; let d = '';
      this.tags.className = 'tags' + (st < 40 ? ' tight tiny' : st < 58 ? ' tight' : '');       // many layers on a small screen: shorter labels
      bs.forEach((b, j) => {
        const i = n - 1 - j, o = items[i], ty = mid + (j - (n - 1) / 2) * st, prev = items.slice(0, i).reverse().find(k => k.l.type !== 'gap'), ga = o.l.type === 'gap';
        const xm = ga ? prev ? prev.X + 12 : 60 : prev ? prev.X + (o.X - prev.X) * .6 : o.X * .6, zz = ga ? o.z + o.t / 2 : o.z, a = p.P(xm, 0, zz), b1 = p.P(xm, 1000, zz), hy = clamp((ty * r - a[1]) / (b1[1] - a[1]) * 1000, 50, Math.max(60, (ga ? prev?.H || o.H : o.H) - 70)), pt = p.P(xm, hy, zz).map(v => v / r), bx = w - tw;
        b.style.transform = `translate(${bx}px,${ty}px) translateY(-50%)`; b.style.width = tw - 10 + 'px';
        d += `<path d="M${pt[0]} ${pt[1]}L${bx - 26} ${ty}H${bx - 4}"/><circle cx="${pt[0]}" cy="${pt[1]}" r="4.5"/>`;
      });
      this.svg.innerHTML = d;
    }
  }
  return { Stage, thumb, swatch, skin };
})();
