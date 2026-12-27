// The order list as an Excel workbook that goes on calculating: sizes, allowances and prices can be changed there and the formulas follow.
// The library ExcelJS writes the file, here is only what stands in the cells.
const Excel = (() => {
  const D = typeof module !== 'undefined' ? require('./calc.js') : { calc, order, lintelsAcross, wallThick };
  const L = i => String.fromCharCode(65 + i);
  // looks: b bold, z size, c colour, f fill, n number format, w wrapped, r to the right, l line above or below
  const IN = 'FFE3EFFB', BLUE = 'FF0B4FA8', X = { text: {}, title: { b: 1, z: 16 }, dim: { c: 'FF666666' }, tip: { c: BLUE }, head: { b: 1, f: 'FFF0EDE8', w: 1, l: 'bottom' }, headr: { b: 1, f: 'FFF0EDE8', w: 1, l: 'bottom', r: 1 }, sub: { b: 1 }, warn: { b: 1, c: 'FFC0301A' }, grey: { c: 'FF999999' }, greyNum: { c: 'FF999999', n: '0.0000;-0.0000;' }, in: { c: BLUE, f: IN },
    n0: { n: '#,##0;-#,##0;' }, z0: { n: '#,##0' }, n1: { n: '#,##0.0' }, n2: { n: '#,##0.00;-#,##0.00;' }, z2: { n: '#,##0.00' }, n4: { n: '0.0000' }, in0: { c: BLUE, f: IN, n: '#,##0' }, inn: { c: BLUE, f: IN }, inr: { c: BLUE, f: IN, n: '#,##0.000' }, in2: { c: BLUE, f: IN, n: '#,##0.00' }, b0: { b: 1, n: '#,##0' }, b2: { b: 1, n: '#,##0.00' }, all: { b: 1, z: 13, l: 'top' }, all0: { b: 1, z: 13, l: 'top', n: '#,##0' }, all2: { b: 1, z: 13, l: 'top', n: '#,##0.00' } };
  const line = { style: 'thin', color: { argb: 'FF888888' } }, STYLE = Object.fromEntries(Object.entries(X).map(([k, x]) => [k, {
    font: { name: 'Calibri', size: x.z || 11, bold: !!x.b, color: { argb: x.c || 'FF1A1A1A' } }, alignment: { vertical: x.w ? 'top' : 'middle', wrapText: !!x.w, ...(x.r ? { horizontal: 'right' } : {}) },
    ...(x.f ? { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: x.f } } } : {}), ...(x.l ? { border: { [x.l]: line } } : {}), ...(x.n ? { numFmt: x.n } : {}) }]));
  // the sheets made below into a workbook of ExcelJS, then into the bytes of a file
  async function pack(sheets) {
    const Lib = typeof ExcelJS === 'undefined' ? require('../lib/exceljs.min.js') : ExcelJS, book = new Lib.Workbook(); book.calcProperties.fullCalcOnLoad = true;
    for (const s of sheets) {
      const w = book.addWorksheet(s.name, { views: [{ showGridLines: false, ...(s.freeze ? { state: 'frozen', ySplit: s.freeze } : {}) }], pageSetup: { paperSize: 9, orientation: s.wide ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
      s.cols.forEach((width, i) => Object.assign(w.getColumn(i + 1), { width, hidden: (s.hide || []).includes(i) }));
      for (const [r, cells] of s.rows) for (const [c, v, k, f] of cells) { const cell = w.getCell(r, c + 1); cell.value = f ? { formula: f, result: v } : v === '' ? null : v; cell.style = STYLE[k]; }
      for (const r in s.tall) w.getRow(+r).height = s.tall[r];
      for (const [ref, f] of s.lists) { const [, c, a, b] = ref.match(/^([A-Z])(\d+):[A-Z](\d+)$/); for (let r = +a; r <= +b; r++) w.getCell(c + r).dataValidation = { type: 'list', allowBlank: true, showErrorMessage: true, formulae: [f] }; }
    }
    return new Uint8Array(await book.xlsx.writeBuffer());
  }

  // ---- the workbook ----
  // o: lang and t translate, types [{name, m: {layers, x}}], floors [{name, n, walls: [{l, h, q, a, b, m}], opens: [{w, h, q, door, gap, m}]}] with the same m,
  // waste(row), price(row) and pack(row) as set on the page, rooms and fin: the finishing (finish in data.js), cont and vat percent, cur, info: the line under the title
  // Every formula carries its result, so that programs which only show the file have numbers too
  const SPARE = 6, digits = u => u === 'm3' ? 'z2' : u === 'pc' ? 'z0' : 'n1';
  function sheets(o) {
    const { t } = o, sum = (a, f) => a.reduce((s, r) => s + f(r), 0), up = v => Math.ceil(v - 1e-6), taken = [], unique = (s, max) => { let n = s = s.slice(0, max).trim() || '1', i = 2; while (taken.includes(n.toLowerCase())) n = `${s.slice(0, max - 4)} (${i++})`; taken.push(n.toLowerCase()); return n; };
    const make = (k, cols, more) => ({ name: unique(t(k).replace(/[[\]:*?/\\']/g, ' '), 31), cols, rows: new Map(), tall: {}, lists: [], ...more }), put = (s, r, c, v, k = 'text', f) => { if (!s.rows.has(r)) s.rows.set(r, []); s.rows.get(r).push([c, typeof v === 'number' && !Number.isFinite(v) ? 0 : v, k, f]); return v; }, head = (s, r, names, right, ht = 54) => { names.forEach((n, i) => put(s, r, i, n, right.includes(i) ? 'headr' : 'head')); s.tall[r] = ht; };            // right: columns of numbers
    const order = make('result', [36, 21, 12, 10, 12, 8, 14, 15, 12, 11], { first: true, freeze: 4 }), walls = make('walls', [18, 32, 11, 11, 10, 15, 13, 19, 19], { freeze: 4, wide: true }), opens = make('openings', [18, 32, 20, 11, 11, 10, 13, 10, 13, 13, 13, 13, 30, 14], { freeze: 4, wide: true, hide: [12, 13] }), inner = o.fin?.length && make('fin', [22, 30, 12, 14, 12, 14, 16, 16], { freeze: 4, wide: true }), work = make('xlsCalc', [32, 28, 19, 14, 13, 13, 13, 13, 14, 8], { wide: true });
    const small = k => { const s = t(k).split(',')[0]; return s.toLowerCase(); }, at = s => `'${s.name}'!`, mm = t('mm'), kinds = [t('window'), t('door'), t('passage')], kind = r => kinds[r.gap ? 2 : r.door ? 1 : 0]; taken.length = 0;
    const types = o.types.map(({ m, name }, i) => ({ m, name: unique(name, 60), r: 5 + i, across: m.x.bear ? D.lintelsAcross(m.layers, m.x.lw) : 0 })), typeOf = m => types.find(x => x.m === m), T1 = 4 + types.length, tab = c => `${at(work)}$${c}$5:$${c}$${T1}`, find = (c, cell) => `SUMPRODUCT((${tab('A')}=${cell})*${tab(c)})`;
    for (const [s, k] of [[order, 'result'], [walls, 'walls'], [opens, 'openings'], [work, 'xlsCalc']]) { put(s, 1, 0, t(k), 'title'); s.tall[1] = 26; put(s, 2, 0, s === order ? o.info : s === work ? t('areaTip') : s === opens ? t('openTip') : t('lenTip'), 'dim'); if (s !== work) put(s, 3, 0, t('xlsTip'), 'tip'); }

    // walls: every row an input, the corners in the last two columns
    const W = []; for (const f of o.floors) for (const w of f.walls) W.push({ ...w, f }); const W1 = 4 + W.length + SPARE, wa = c => `${at(walls)}$${c}$5:$${c}$${W1}`, lead = new Map(), face = w => w.l * w.q * w.h * w.f.n;
    head(walls, 4, [t('floor'), t('wallType'), t('length'), t('height'), t('qty'), t('sameFloors'), t('gross') + ', ' + t('m2'), t('xlsCorner'), t('xlsCornerB')], [2, 3, 4, 5, 6, 7, 8]);
    for (let i = 0; i < W.length + SPARE; i++) { const w = W[i], r = 5 + i, first = w && lead.get(w.f); if (w && !first) lead.set(w.f, r);
      put(walls, r, 0, w ? w.f.name : '', 'in'); put(walls, r, 1, w ? typeOf(w.m).name : '', 'in'); put(walls, r, 2, w ? w.l : '', 'inn'); put(walls, r, 3, w ? w.h : '', 'inn'); put(walls, r, 4, w ? w.q : '', 'in0');
      if (first) put(walls, r, 5, w.f.n, 'n0', `$F$${first}`); else put(walls, r, 5, w ? w.f.n : '', 'in0'); put(walls, r, 6, w ? face(w) : 0, 'n2', `C${r}*D${r}*E${r}*F${r}`); put(walls, r, 7, w ? +w.a.toFixed(6) : '', 'greyNum'); put(walls, r, 8, w ? +w.b.toFixed(6) : '', 'greyNum'); }
    walls.lists.push([`B5:B${W1}`, tab('A')]); const gross = sum(W, face); put(walls, W1 + 1, 0, t('total'), 'all'); for (let c = 1; c < 6; c++) put(walls, W1 + 1, c, '', 'all'); put(walls, W1 + 1, 6, gross, 'all2', `SUM(G5:G${W1})`);

    // openings, with the lintels over them
    const O = []; for (const f of o.floors) for (const r of f.opens) if (r.w > 0 && r.h > 0 && r.q > 0) O.push({ ...r, f, T: typeOf(r.m) }); const O1 = 4 + O.length + SPARE, op = c => `${at(opens)}$${c}$5:$${c}$${O1}`;
    for (const r of O) { r.n = r.q * r.f.n; r.lin = r.T.across * r.n; r.len = r.T.across ? Math.round(r.w * 1000 + 2 * r.m.x.bear) : 0; r.lw = r.m.x.lw || 0; r.key = [kind(r), r.T.name, Math.round(r.w * 1000), Math.round(r.h * 1000)].join('|'); r.lkey = r.lin ? `${r.len}×${r.lw}` : ''; }
    head(opens, 4, [t('floor'), t('wallType'), t('type'), t('width'), t('height'), t('qty'), t('sameFloors'), t('total') + ', ' + t('pc'), t('holes') + ', ' + t('m2'), `${t('lintels')}: ${small('length')}, ${mm}`, `${t('lintels')}: ${small('width')}, ${mm}`, `${t('lintels')}, ${t('pc')}`, t('xlsKey'), t('xlsKey')], [3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (let i = 0; i < O.length + SPARE; i++) { const w = O[i], r = 5 + i, first = w && lead.get(w.f);
      put(opens, r, 0, w ? w.f.name : '', 'in'); put(opens, r, 1, w ? w.T.name : '', 'in'); put(opens, r, 2, w ? kind(w) : '', 'in'); put(opens, r, 3, w ? w.w : '', 'inn'); put(opens, r, 4, w ? w.h : '', 'inn'); put(opens, r, 5, w ? w.q : '', 'in0');
      if (first) put(opens, r, 6, w.f.n, 'n0', `${at(walls)}$F$${first}`); else put(opens, r, 6, w ? w.f.n : '', 'in0'); put(opens, r, 7, w ? w.n : 0, 'n0', `F${r}*G${r}`); put(opens, r, 8, w ? w.w * w.h * w.n : 0, 'n2', `D${r}*E${r}*H${r}`);
      put(opens, r, 9, w ? w.len : 0, 'n0', `IF(L${r}=0,0,ROUND(D${r}*1000+2*${find('C', 'B' + r)},0))`); put(opens, r, 10, w ? w.lw : 0, 'n0', find('D', 'B' + r)); put(opens, r, 11, w ? w.lin : 0, 'n0', `H${r}*${find('E', 'B' + r)}`);
      put(opens, r, 12, w ? w.key : '', 'grey', `IF(H${r}=0,"",C${r}&"|"&B${r}&"|"&ROUND(D${r}*1000,0)&"|"&ROUND(E${r}*1000,0))`); put(opens, r, 13, w ? w.lkey : '', 'grey', `IF(L${r}=0,"",J${r}&"×"&K${r})`); }
    opens.lists.push([`B5:B${O1}`, tab('A')], [`C5:C${O1}`, `"${kinds.join(',')}"`]); const holes = sum(O, r => r.w * r.h * r.n); put(opens, O1 + 1, 0, t('total'), 'all'); for (let c = 1; c < 7; c++) put(opens, O1 + 1, c, '', 'all'); put(opens, O1 + 1, 7, sum(O, r => r.n), 'all0', `SUM(H5:H${O1})`); put(opens, O1 + 1, 8, holes, 'all2', `SUM(I5:I${O1})`);

    // the calculation: kinds of walls, then every layer of each
    head(work, 4, [t('wallType'), `${t('thickness')}, ${mm}`, t('xbear'), t('xlw'), t('xlsAcross')], [1, 2, 3, 4], 70); for (const x of types) { put(work, x.r, 0, x.name); put(work, x.r, 1, D.wallThick(x.m.layers)); put(work, x.r, 2, x.m.x.bear || 0, 'in0'); put(work, x.r, 3, x.m.x.lw || 0, 'z0'); put(work, x.r, 4, x.across, 'in0'); }
    let r = T1 + 2; head(work, r, [t('wallType'), t('material'), t('xlsSize'), t('xlsDepth'), t('xlsLayer'), t('holes') + ', ' + t('m2'), t('net') + ', ' + t('m2'), t('xlsRate'), t('exact'), t('xlsUnit')], [3, 4, 5, 6, 7, 8]);
    const lines = new Map();                                            // material -> what it is and the cells that add up to it
    for (const x of types) {
      const mine = W.filter(w => w.m === x.m).map(w => ({ ...w, q: w.q * w.f.n })), gaps = O.filter(w => w.m === x.m).map(w => ({ ...w, q: w.n })), hole = sum(gaps, w => w.w * w.h * w.q), last = new Map();
      for (const row of D.calc(x.m.layers, x.m.x, mine, gaps).rows) if (row.w !== 'lintels') {
        const id = [row.mat, row.dim, row.unit].join('|'); if (!lines.has(id)) lines.set(id, { row, qty: 0, cells: [] }); const line = lines.get(id);
        for (const { c, rate } of row.how.length ? row.how : [{}]) {
          r++; put(work, r, 0, x.name); put(work, r, 1, t(row.mat)); put(work, r, 2, row.dim); put(work, r, 9, t(row.unit)); const me = `(${wa('B')}=$A${r})`, there = `(${op('B')}=$A${r})`, len = `(${wa('C')}+${wa('H')}+${wa('I')}*$D${r})`, long = w => Math.max(0, w.l + w.a + w.b * c); let q, f;
          if (row.per === 'closers') { q = row.qty; f = `SUMPRODUCT(${there}*(2*${op('E')}+(${op('C')}="${kinds[0]}")*${op('D')})*${op('H')})`; }
          else {
            const deep = c !== undefined, area = sum(mine, w => (deep ? long(w) : w.l) * w.h * w.q), net = Math.max(0, area - hole); if (deep) put(work, r, 3, +c.toFixed(6), 'n4');
            put(work, r, 4, area, 'z2', `SUMPRODUCT(${me}*${deep ? `(${len}>0)*${len}` : wa('C')}*${wa('D')}*${wa('E')}*${wa('F')})`); put(work, r, 5, hole, 'z2', `SUMPRODUCT(${there}*${op('I')})`); put(work, r, 6, net, 'z2', `MAX(0,E${r}-F${r})`);
            if (row.studs) { q = row.qty; f = `IF(G${r}=0,0,SUMPRODUCT(${me}*((ROUNDUP(${len}*1000/${row.studs}-0.000001,0)+1)*${wa('D')}+3*${len})*${wa('E')}*${wa('F')})+SUMPRODUCT(${there}*(2*E${r}/SUMPRODUCT(${me}*${len}*${wa('E')}*${wa('F')})+2*${op('D')})*${op('H')}))`; }
            else { q = net * rate; f = `G${r}*H${r}`; put(work, r, 7, rate, 'inr'); if (row.per === 'ties') { q += sum(gaps, w => w.q * 2 * up(w.h / .3)); f += `+SUMPRODUCT(${there}*2*ROUNDUP(${op('E')}/0.3-0.000001,0)*${op('H')})`; } }
          }
          put(work, r, 8, q, 'z2', f); line.qty += q; line.cells.push(`${at(work)}I${r}`);
        }
      }
    }

    // the order list
    head(order, 4, [t('material'), t('xlsSize'), t('exact'), t('waste'), t('toOrder'), t('xlsUnit'), `${t('price')}, ${o.cur}`, `${t('sum')}, ${o.cur}`, t('xlsPack'), t('xlsPacks')], [2, 3, 4, 6, 7, 8, 9], 36); let n = 4, subt = 0; const priced = [], ask = [];
    const item = (name, size, qty, f, unit, row, pct, nf, sf) => {
      const r = ++n, bag = pct !== null && unit !== 'm3' && row.w !== 'lintels', k = bag && o.pack?.(row) || 0, e = pct === null ? qty : D.order({ qty, unit }, pct, k), p = o.price(row), has = p > 0; put(order, r, 0, name, 'text', nf); put(order, r, 1, size, 'text', sf); put(order, r, 2, qty, digits(unit), f);
      if (pct === null) put(order, r, 4, e, 'b0', `C${r}`); else { put(order, r, 3, pct, 'inn'); put(order, r, 4, e, unit === 'm3' ? 'b2' : 'b0', unit === 'm3' ? `ROUNDUP(MAX(0,C${r}*(1+D${r}/100)-0.00000001),2)` : bag ? `IF(N(I${r})>0,ROUNDUP(MAX(0,C${r}*(1+D${r}/100)/I${r}-0.000001),0)*I${r},ROUNDUP(MAX(0,C${r}*(1+D${r}/100)-0.000001),0))` : `ROUNDUP(MAX(0,C${r}*(1+D${r}/100)-0.000001),0)`); }
      if (bag) { put(order, r, 8, k || '', 'inn'); put(order, r, 9, k ? Math.round(e / k) : '', 'z0', `IF(N(I${r})>0,E${r}/I${r},"")`); }
      put(order, r, 5, t(unit)); put(order, r, 6, has ? p : '', 'in2'); put(order, r, 7, has ? p * e : '', 'z2', `IF(G${r}="","",E${r}*G${r})`); if (has) subt += p * e; else priced.push(r); ask.push(r); return r;
    };
    const last = ['mortar', 'glue', 'ties', 'closers', 'mesh']; for (const { row, qty, cells } of [...lines.values()].sort((a, b) => last.indexOf(a.row.w) - last.indexOf(b.row.w))) item(t(row.mat), row.dim, qty, cells.join('+'), row.unit, row, o.waste(row));
    // one line for every size. A size that turns up twice after a change is counted once, and a new one is pointed out below
    const groups = (key, col, count, list, line) => { const seen = []; list.map((x, i) => [x, 5 + i]).sort(([a], [b]) => key === 'lkey' ? a.len - b.len || a.lw - b.lw : 0).forEach(([x, r]) => { if (!x[key] || seen.some(s => s.k === x[key])) return; const me = `${at(opens)}$${col}$${r}`, twice = seen.length && seen.length < 40 ? `IF(OR(${seen.map(s => `${s.c}=${me}`).join(',')}),0,` : ''; seen.push({ k: x[key], c: me }); line(x, r, sum(list.filter(y => y[key] === x[key]), y => y[count[0]]), `${twice}SUMPRODUCT((${op(col)}=${me})*${op(count[1])})${twice && ')'}`); }); };
    const l0 = n + 1; groups('lkey', 'N', ['lin', 'L'], O, (x, r, qty, f) => { const row = { mat: 'lintels', w: 'lintels', dim: x.lw ? `${x.len}×${x.lw}` : `${x.len}` }, a = at(opens); item(t('lintels'), row.dim, qty, f, 'pc', row, o.waste(row), undefined, `${a}J${r}&IF(${a}K${r}=0,"","×"&${a}K${r})`); }); const l1 = n;
    const odd = (a, b, all) => put(order, ++n, 0, '', 'warn', `IF(ABS(${a > b ? 0 : `SUM(C${a}:C${b})`}-${all})>0.001,"${t('xlsCheck').replace(/"/g, '""')}","")`); odd(l0, l1, `SUM(${op('L')})`);
    if (inner) {                                                       // finishing: the rooms, what every material goes on and how much of it a metre takes
      put(inner, 1, 0, t('fin'), 'title'); inner.tall[1] = 26; put(inner, 2, 0, t('xlsTip'), 'tip'); const R1 = 4 + o.rooms.length + SPARE, c = k => `$${k}$5:$${k}$${R1}`;
      const base = { floor: [r => r.area, `SUMPRODUCT(${c('C')}*${c('H')})`], walls: [r => Math.max(0, r.per * r.h - r.holes), `SUMPRODUCT((${c('D')}*${c('E')}>${c('F')})*(${c('D')}*${c('E')}-${c('F')})*${c('H')})`], skirt: [r => Math.max(0, r.per - r.gaps), `SUMPRODUCT((${c('D')}>${c('G')})*(${c('D')}-${c('G')})*${c('H')})`] };
      head(inner, 4, [t('floor'), t('room'), `${t('rooms')}, ${t('m2')}`, t('xlsRound'), t('height'), `${t('holes')}, ${t('m2')}`, t('xlsGaps'), t('sameFloors')], [2, 3, 4, 5, 6, 7]);
      for (let i = 0; i < o.rooms.length + SPARE; i++) { const q = o.rooms[i]; put(inner, 5 + i, 0, q ? q.floor : '', 'in'); put(inner, 5 + i, 1, q ? q.name || t('room') : '', 'in'); ['area', 'per', 'h', 'holes', 'gaps'].forEach((k, j) => put(inner, 5 + i, 2 + j, q ? q[k] : '', 'inn')); const first = q && lead.get(o.floors[q.f]); if (first) put(inner, 5 + i, 7, q.n, 'n0', `${at(walls)}$F$${first}`); else put(inner, 5 + i, 7, q ? q.n : '', 'in0'); }
      let r = R1 + 2; head(inner, r, [t('material'), t('xlsSize'), t('exact'), t('xlsRate'), t('toOrder'), t('xlsUnit')], [2, 3, 4], 36);
      for (const row of o.fin) { r++; const [f, F] = base[row.of], b = sum(o.rooms, q => f(q) * q.n); put(inner, r, 0, t(row.mat)); put(inner, r, 1, row.dim); put(inner, r, 2, b, 'z2', F); put(inner, r, 3, row.rate, 'inr'); put(inner, r, 4, b * row.rate, 'z2', `C${r}*D${r}`); put(inner, r, 5, t(row.unit)); item(t(row.mat), row.dim, b * row.rate, `${at(inner)}E${r}`, row.unit, row, o.waste(row)); }
    }
    put(order, ++n, 0, t('openings'), 'sub'); order.tall[n] = 24; const o0 = n + 1; const list = [...O.keys()].filter(i => !O[i].gap);
    for (const door of [false, true]) { const seen = list.filter(i => !!O[i].door === door); groups('key', 'M', ['n', 'H'], O.map((x, i) => seen.includes(i) ? x : { ...x, key: '' }), (x, r, qty, f) => { const a = at(opens), mat = x.door ? 'door' : 'window', dim = `${Math.round(x.w * 1000)}×${Math.round(x.h * 1000)}`; item(`${kind(x)}, ${x.T.name}`, dim, qty, f, 'pc', { mat, dim, m: x.m }, null, `${a}C${r}&", "&${a}B${r}`, `ROUND(${a}D${r}*1000,0)&"×"&ROUND(${a}E${r}*1000,0)`); }); } const o1 = n;
    odd(o0, o1, `SUMPRODUCT((${op('C')}<>"${kinds[2]}")*${op('H')})`);
    const end = n, line = (name, pct, v, f, k = 'z2', l = 'text') => { const r = ++n; put(order, r, 0, name, l); for (let c = 1; c < 7; c++) if (c === 3 && pct !== null) put(order, r, c, pct, 'inn'); else if (l === 'all') put(order, r, c, '', 'all'); put(order, r, 7, v, k, f(r)); return v; };
    const a = line(t('subtotal'), null, subt, () => `SUM(H5:H${end})`), b = line(t('cont').split(',')[0], o.cont, a * o.cont / 100, r => `H${r - 1}*D${r}/100`), v = line(t('vat').split(',')[0], o.vat, (a + b) * o.vat / 100, r => `(H${r - 2}+H${r - 1})*D${r}/100`); line(t('total'), null, a + b + v, r => `SUM(H${r - 3}:H${r - 1})`, 'all2', 'all'); order.tall[n] = 24;
    const side = (name, v, f, k) => { put(order, ++n, 0, name, 'dim'); put(order, n, 2, v, k, f); }; n++; side(t('unpriced'), priced.length, ask.length ? `COUNTBLANK(G5:G${end})-${end - 4 - ask.length}` : '0', 'z0'); side(`${t('gross')}, ${t('m2')}`, gross, `${at(walls)}G${W1 + 1}`, 'z2'); side(`${t('holes')}, ${t('m2')}`, holes, `${at(opens)}I${O1 + 1}`, 'z2'); put(order, n + 2, 0, t('openTip'), 'dim'); put(order, n + 3, 0, t('warn'), 'dim');
    return [order, walls, opens, inner, work].filter(Boolean);
  }
  return { sheets, pack, build: async o => pack(sheets(o)) };
})();
if (typeof module !== 'undefined') module.exports = Excel;
