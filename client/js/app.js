// Калькулятор: стан, малювання сторінки, дії користувача. Розрахунки в calc.js, план у plan.js, малюнок стіни у wall3d.js
{
const $ = id => document.getElementById(id), KEY = 'wallcalc-vkr';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const copyOf = o => JSON.parse(JSON.stringify(o));
const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ===== Каталог =====
const CAT = CATALOG, MAT = new Map(CAT.materials.map(m => [m.code, m]));
const groups = () => ['g1', 'g2', 'g3', 'g4'].map(g => [g, CAT.materials.filter(m => m.grp === g)]);
const newLayer = code => { const m = MAT.get(code); return { id: uid(), type: m.type, mat: code, ...copyOf(m.spec) }; };
const lambdaOf = l => S.lam[l.mat] ?? MAT.get(l.mat)?.lambda ?? 1;

// ===== Стан розрахунку =====
// S зберігається цілком: у браузері та в проєкті на сервері. walls, opens, marks належать відкритому поверху, решта чекає у floors
const fresh = () => ({
  tab: 'pick', tpl: '', mine: [], prices: {}, waste: {}, rates: {}, packs: {}, lam: {}, heat: {}, fin: {}, view: 'top', marks: [], floors: [{ id: 'f1', n: 1 }], floor: 0,
  walls: [{ id: 'long', l: 10, h: 2.7, q: 2, t: '' }, { id: 'side', l: 8, h: 2.7, q: 2, t: '' }, { id: 'cross', l: 5.6, h: 2.7, q: 2, t: 'partition' }, { id: 'hall', l: 9.3, h: 2.7, q: 1, t: 'partition' }],
  opens: [{ w: 1.2, h: 1.2, q: 6, door: false, t: '', p: [['long/1', 7.5], ['long/1', 4.4], ['long/1', 1.3], ['long/0', 1.3], ['long/0', 7.5], ['side/1', 2.5]].map(([k, x]) => ({ k, x, y: .9 })) }, { w: 1, h: 2.1, q: 1, door: true, t: '', p: [{ k: 'long/0', x: 4.5, y: 0 }] }, { w: .9, h: 2.1, q: 3, door: true, t: 'partition', p: [1, 4.15, 7.3].map(x => ({ k: 'hall/0', x, y: 0 })) }]
});
let S = fresh(), lang = 'uk', proj = null, past = [], lastField = '', lastAt = 0, sig = '', raf = 0, shown = {}, stage, plan, openL = '', added = '', apart = false, account;

const t = k => { const m = MAT.get(k); return m ? m[lang] || m.uk : TEXT[lang][k] ?? k; };
const say = (k, o = {}) => t(k).replace(/\{(\w)\}/g, (_, n) => o[n]);
const fmt = (n, d = 0, least = 0) => n.toLocaleString(lang, { maximumFractionDigits: d, minimumFractionDigits: least });
const money = n => n.toLocaleString(lang, { style: 'currency', currency: 'UAH', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 2 });
const mm = n => `${fmt(n, 1)}\u00a0${t('mm')}`;
const list = () => [...CAT.walls, ...S.mine];
const chosen = () => list().find(x => x.id === S.tpl) || CAT.walls[0];
const wallOf = id => list().find(x => x.id === id) || chosen();
const wallName = m => m.own ? m.name : m[lang] || m.uk;
const deep = m => wallThick(m.layers) / 1000;
const rate = k => S.rates[k] ?? { cont: 5, vat: 20 }[k];                                // непередбачені витрати та ПДВ, %
const pkey = r => r.mat + '|' + r.dim + (r.m ? '|' + r.m.id : '');                      // ключ рядка замовлення; вікна й двері ще й за стіною
const wasteOf = r => S.waste[pkey(r)] ?? MAT.get(r.mat)?.waste ?? 0;
const packOf = r => r.unit === 'm3' || r.w === 'lintels' || r.m ? 0 : S.packs[pkey(r)] ?? bagOf(r);
const priceOf = r => S.prices[pkey(r)] ?? CostCalculator.unitPrice(MAT.get(r.mat), r);

function store() { try { localStorage.setItem(KEY, JSON.stringify({ S, lang, proj })); } catch { } }
function remember(field = '') {                                                        // один крок скасування на одне поле
  const now = Date.now();
  if (!field || field !== lastField || now - lastAt > 1500) { past.push(JSON.stringify(S)); if (past.length > 60) past.shift(); }
  lastField = field; lastAt = now; document.querySelectorAll('[data-a=undo]').forEach(b => b.disabled = false);
}

// ===== Дрібні частини сторінки =====
const LOOK = { screed: 'mortar', floorc: 'timber', skirt: 'timber', wpaint: 'plaster', cpaint: 'plaster', rebar: 'steel', ties: 'steel', mesh: 'steel', lintels: 'concrete', closers: 'eps' };
const swatches = () => {
  const s = document.createElement('style');
  s.textContent = [...new Set([...CAT.materials.filter(m => m.grp && m.code !== 'gap').map(m => m.code), 'mortar', 'glue', 'steel'])].map(m => `.sw-${m}{background-image:url(${Wall3D.swatch(m)})}`).join('') + '.sw-gap{background:linear-gradient(90deg,#c4502f 0 26%,#d6eefb 26% 74%,#dadad2 74%)}'; document.head.append(s);
};
const sw = m => `<i class="sw sw-${LOOK[m] || m}"></i>`;
const opt = (v, label, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
const num = (id, v, label, attr) => `<label>${label}<input type="number" inputmode="decimal" min="0" step="any" id="${id}" value="${v}" ${attr}></label>`;
const undoBtn = () => `<button data-a="undo" ${past.length ? '' : 'disabled'}>${t('undo')}</button>`;
function head() {
  $('head').innerHTML = `<div><h1><a href="#calc"><span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>${t('app')}</a></h1><nav>${account.nav()}<select id="lang" aria-label="${t('language')}">${Object.keys(LANGS).map(l => opt(l, LANGS[l], l === lang)).join('')}</select></nav></div>`;
}

// ===== Стіна: малюнок, вибір, складання =====
function show() {
  const m = chosen();
  stage.set(m.layers, m.x, l => `${esc(t(l.mat))}<small>${mm(thick(l))}</small>`, `${wallName(m)}: ${m.layers.map(l => t(l.mat) + ' ' + mm(thick(l))).join(', ')}`);
  $('ctl').innerHTML = m.layers.length ? `<b>${mm(wallThick(m.layers))}</b><button data-a="apart" aria-pressed="${apart}">${t('explode')}</button>` : `<div class="void">${t('emptyWall')}</div>`;
}
const card = m => `<button class="card" data-a="tpl" data-v="${m.id}" aria-pressed="${m === chosen()}"><canvas data-th="${m.id}"></canvas><span>${esc(wallName(m))}<small>${mm(wallThick(m.layers))}</small></span></button>`;
// малюнки на картках: готові одразу, нові по одному за кадр
let queue = [], qraf = 0;
const shot = (cv, max, only) => { const m = wallOf(cv.dataset.th); return Wall3D.thumb(cv, m.layers, m.x, max, only); };
function next() { qraf = 0; queue = queue.filter(([cv]) => cv.isConnected); const q = queue.shift(); if (q) shot(...q); if (queue.length) qraf = requestAnimationFrame(next); }
function thumbs(root, max) { for (const cv of root.querySelectorAll('canvas[data-th]')) if (document.hidden) shot(cv, max); else if (!shot(cv, max, true)) queue.push([cv, max]); if (queue.length && !qraf) qraf = requestAnimationFrame(next); }

function panel() {
  const m = chosen(), b = S.tab === 'build';
  $('panel').innerHTML = `<div class="seg${b ? ' b' : ''}"><button data-a="tab" data-v="pick" aria-pressed="${!b}">${t('pick')}</button><button data-a="tab" data-v="build" aria-pressed="${b}">${t('build')}</button></div>${b ? m.own ? editor(m) : starter(m) : picker(m)}<details id="heat" ${opened.has('heat') ? 'open' : ''}></details>`;
  thumbs($('panel')); heatBox();
}
const NEW = () => `<button class="card new" data-a="zero"><i>+</i><span>${t('newWall')}</span></button>`;
const picker = m => `<div class="cards">${CAT.walls.map(card).join('')}</div>${S.mine.length ? `<h3>${t('mine')}</h3><div class="cards">${S.mine.map(card).join('')}${NEW()}</div>` : ''}
<div class="go row"><button class="main" data-a="${m.own ? 'edit' : 'base'}">${t('editWall')}</button>${S.mine.length ? '' : `<button data-a="zero">${t('newWall')}</button>`}</div>`;
const starter = m => `<h2 style="margin-bottom:18px">${t('build')}</h2><div class="cards"><button class="card new" data-a="zero"><i>+</i><span>${t('fromZero')}</span></button>
<button class="card" data-a="base"><canvas data-th="${m.id}"></canvas><span>${t('fromThis')}<small>${esc(wallName(m))}</small></span></button></div>${S.mine.length ? `<h3>${t('mine')}</h3><div class="cards">${S.mine.map(card).join('')}</div>` : ''}`;
const FIELDS = { mas: { l: 'fl', h: 'fh', w: 'fw', n: 'fn', jh: 'fjh', jv: 'fjv' }, ins: {}, gap: {}, rc: { bar: 'fbar' }, frame: { b: 'fb', s: 'fs' }, sheet: { sw: 'fsw', sh: 'fsh' }, coat: { kg: 'fkg' } };
const sub = l => l.type === 'mas' ? `${l.l}×${l.w}×${l.h}${l.n > 1 ? ' · ' + l.n : ''}` : l.type === 'sheet' ? `${l.sw}×${l.sh}` : t('sizesOf');
function row(l) {
  const f = Object.entries(FIELDS[l.type]), op = openL === l.id;
  return `<div class="lay${added === l.id ? ' new' : ''}" data-id="${l.id}"><button class="grip" data-grip aria-label="${esc(t(l.mat))}. ${t('move')}" title="${t('move')}"></button>${sw(l.mat)}
<button class="nm" ${f.length ? `data-a="open" data-v="${l.id}" aria-expanded="${op}"` : 'disabled style="opacity:1"'}>${esc(t(l.mat))}${f.length ? `<small id="sub-${l.id}">${sub(l)}</small>` : ''}</button>
<div class="mm" data-u="${t('mm')}">${l.type === 'mas' ? `<output id="th-${l.id}">${fmt(thick(l), 1)}</output>` : `<input type="number" inputmode="decimal" min="1" step="any" id="L-${l.id}-t" value="${l.t}" data-l="${l.id}" data-p="t" aria-label="${esc(t(l.mat))}: ${t('ft')}">`}</div>
<button class="x" data-a="delLayer" data-v="${l.id}" aria-label="${t('remove')}: ${esc(t(l.mat))}">×</button>${op && f.length ? `<div class="flds">${f.map(([k, n]) => num(`L-${l.id}-${k}`, l[k], t(n), `data-l="${l.id}" data-p="${k}"`)).join('')}</div>` : ''}</div>`;
}
const editor = m => `<input class="name" id="ownName" maxlength="40" value="${esc(m.name)}" aria-label="${t('ownName')}" autocomplete="off">
${m.layers.length ? `<div class="edge">${t('outside')}</div><div id="lays">${m.layers.map(row).join('')}</div><div class="edge">${t('inside')}</div>` : ''}<p class="hint" id="hint" ${m.layers.length && !bears(m.layers) ? '' : 'hidden'}>${t('noStruct')}</p>
<div class="row go"><button class="main" data-a="tab" data-v="pick">${t('done')}</button>${undoBtn()}<button data-a="delOwn">${t('delOwn')}</button></div>
<h3 style="font-size:22px;margin-bottom:0">${t('palette')}</h3>${groups().map(([g, ms]) => `<h3 class="dim" style="font-weight:400;margin:14px 0 8px">${t(g)}</h3><div class="pal">${ms.map(k => `<button data-a="addLayer" data-v="${k.code}">${sw(k.code)}<span>${esc(t(k.code))}</span></button>`).join('')}</div>`).join('')}
<details id="extras" ${openL === 'x' ? 'open' : ''}><summary>${t('extras')}</summary><div class="flds">${['ties', 'mesh', 'bear', 'lw'].map(k => num('X-' + k, m.x[k], t('x' + k), `data-x="${k}"`)).join('')}<label class="chk"><input type="checkbox" id="X-closers" data-x="closers" ${m.x.closers ? 'checked' : ''}>${esc(t('closers'))}</label></div></details>`;

// опір теплопередачі стіни з малюнка. typing: поля не чіпаємо, міняються лише результати
function heatBox(typing) {
  const box = $('heat'), m = chosen(); box.hidden = !m.layers.length; if (box.hidden) return;
  const h = new HeatCalculator(m.layers, lambdaOf).run(), inner = m.id === 'partition', at = S.heat.at || NORM.zones[0].id, own = at === 'own', norm = inner ? 0 : own ? S.heat.own || 0 : NORM.zones.find(z => z.id === at)?.R || 0, two = v => fmt(v, 2, 2);
  const ok = norm > 0 ? +h.R.toFixed(2) >= norm : null, verdict = ok === null ? '' : say(ok ? 'heatOk' : 'heatBad', { a: two(h.R), b: two(norm) }), sum = `R ${two(h.R)}`;
  const res = `<dl class="uv"><div><dt>${t('heatR')}</dt><dd>${two(h.R)}</dd></div><div><dt>${t('heatU')}</dt><dd>${two(h.U)}</dd></div></dl>`;
  if (typing && $('h-sum')) { $('h-sum').textContent = sum; $('h-res').innerHTML = res; $('h-say').textContent = verdict; $('h-say').className = ok === false ? 'err' : ''; box.querySelectorAll('[data-hr]').forEach(e => { const r = h.rows[+e.dataset.hr]?.r; if (r != null) e.textContent = two(r); }); return; }
  const seen = new Set(), rows = h.rows.map((r, i) => { const name = esc(t(r.mat || r.l.mat)), first = r.mat && !seen.has(r.mat); if (r.mat) seen.add(r.mat); return `<tr><td>${name}</td><td class="n">${r.skip || !r.mat ? '' : first ? `<input type="number" inputmode="decimal" min="0.001" step="any" id="lam-${r.mat}" data-lam="${r.mat}" value="${+r.k.toFixed(3)}" aria-label="${t('lam')}: ${name}">` : fmt(r.k, 3)}</td><td class="n" ${r.r == null ? '' : `data-hr="${i}"`}>${r.r == null ? '' : two(r.r)}</td></tr>`; }).join('');
  box.innerHTML = `<summary>${t('heat')} <b id="h-sum">${sum}</b></summary><div id="h-res">${res}</div>${inner ? '' : `<label>${t('limit')}<select id="h-at" data-heat="at">${NORM.zones.map(z => opt(z.id, `${t('norm')}: R ${two(z.R)}, ${t('zone')} ${z.name}`, z.id === at)).join('')}${opt('own', t('limOwn'), own)}${opt('none', t('limNone'), at === 'none')}</select></label>`}
${own && !inner ? num('h-own', S.heat.own || '', `${t('limOwn')}, R`, 'data-heat="own"') : ''}<p id="h-say" role="status" class="${ok === false ? 'err' : ''}">${verdict}</p>
<table class="lamt"><thead><tr><th>${t('material')}</th><th class="n">${t('lam')}</th><th class="n">R</th></tr></thead><tbody>${rows}</tbody></table><p class="dim">${t('heatTip')}</p>`;
}

// ===== Списки стін, прорізів, кімнат, оздоблення =====
const opened = new Set();                                                              // розгорнуті блоки
const ICON = { fin: '<path d="M9 8h22v9H9zM31 12h4v9H21v6M18 27h6v9h-6z"/>', wall: '<path d="M6 10h30v22H6zM6 17.3h30M6 24.6h30M16 10v7.3M27 10v7.3M11 17.3v7.3M22 17.3v7.3M31 17.3v7.3M16 24.6V32M27 24.6V32"/>', partition: '<path d="M6 21h11M25 21h11M17 7h8v28h-8z"/>', passage: '<path d="M6 34h6V8h18v26h6"/>', rooms: '<path d="M7 7h28v28H7zM7 20h12M19 7v7M19 27v8"/>', window: '<path d="M10 9h22v24H10zM21 9v24M10 21h22"/>', door: '<path d="M12 34V8h18v26M8 34h26M25 21v2"/>' };
function blockOf(r) {
  if ('w' in r) return r.gap ? 'passage' : r.door ? 'door' : 'window';
  const m = wallOf(r.t); return m !== chosen() && (m.id === 'partition' || wallThick(m.layers) < 130) ? 'partition' : 'wall';
}
const rowsOf = b => S[b === 'wall' || b === 'partition' ? 'walls' : 'opens'].map((r, i) => [r, i]).filter(([r]) => blockOf(r) === b);
function headOf(b) {                                                                   // кількість і загальна довжина або площа
  const l = rowsOf(b), sum = f => l.reduce((s, [r]) => s + (r.q || 0) * f(r), 0);
  return [sum(() => 1), !l.length ? '' : b === 'wall' || b === 'partition' ? `${fmt(sum(r => r.l || 0), 1)} ${t('m')}` : `${fmt(sum(r => (r.w || 0) * (r.h || 0)), 1)} ${t('m2')}`];
}
function heads() { document.querySelectorAll('#sizes .grp').forEach(d => { const b = d.dataset.b; if (b === 'rooms' || b === 'fin') return; const [n, s] = headOf(b), x = d.querySelector('summary span'); x.firstChild.data = n; x.querySelector('small').textContent = s; }); }
function sizes() {
  const f = (k, i, p, l) => num(`${k}-${i}-${p}`, S[k][i][p] ?? 0, l, `data-k="${k}" data-i="${i}" data-p="${p}"`);
  const del = (k, i) => `<button class="x" data-a="del" data-k="${k}" data-i="${i}" aria-label="${t('remove')}">×</button>`;
  const which = (k, i) => { const v = S[k][i].t, has = list().some(m => m.id === v); return `<select id="${k}-${i}-t" data-k="${k}" data-i="${i}" data-type aria-label="${t('wallType')}">${opt('', `${wallName(chosen())} (${t('inPicture')})`, !has)}${list().map(m => opt(m.id, wallName(m), m.id === v)).join('')}</select>`; };
  const wall = (r, i) => `<div class="item"><small class="dim" id="no-${i}"></small><div class="top">${which('walls', i)}${del('walls', i)}</div><div class="n3">${f('walls', i, 'l', t('length'))}${f('walls', i, 'h', t('height'))}${f('walls', i, 'q', t('qty'))}</div></div>`;
  const open = (r, i) => `<div class="item"><div class="top"><select class="k" id="opens-${i}-door" data-i="${i}" data-door aria-label="${t('type')}">${opt(0, t('window'), !r.door)}${opt(1, t('door'), r.door && !r.gap)}${opt(2, t('passage'), r.gap)}</select>${which('opens', i)}${del('opens', i)}</div><div class="n3">${f('opens', i, 'w', t('width'))}${f('opens', i, 'h', t('height'))}${f('opens', i, 'q', t('qty'))}</div></div>`;
  const tops = {}; document.querySelectorAll('#sizes .list').forEach(l => tops[l.dataset.b] = l.scrollTop);
  const block = (b, name, n, sum, body, add = '', tip = '') => `<details class="grp" data-b="${b}" ${opened.has(b) ? 'open' : ''}><summary><svg class="ic" viewBox="0 0 42 42" aria-hidden="true">${ICON[b]}</svg><b>${t(name)}</b><span>${n}<small>${sum}</small></span></summary><div class="list" data-b="${b}">${body}</div>${tip ? `<p class="dim">${tip}</p>` : ''}${add}</details>`;
  const part = (b, name, a, label, tip) => { const l = rowsOf(b), w = a === 'addWall'; if (b === 'passage' && !l.length) return ''; return block(b, name, ...headOf(b), l.map(([r, i]) => (w ? wall : open)(r, i)).join(''), `<button data-a="${a}" data-v="${b}">+ ${t(label)}</button>`, tip); };
  $('sizes').innerHTML = `<h2>${t('sizes')}</h2>${S.walls.some(r => r.id === 'long') ? `<p class="dim" style="margin-top:8px">${t('sample')}</p>` : ''}<div class="row tabs" id="tabs2" hidden></div><div class="grps">${part('wall', 'walls', 'addWall', 'wall', t('lenTip'))}${part('partition', 'partitions', 'addWall', 'partition')}${part('window', 'windows', 'addOpen', 'window')}${part('door', 'doors', 'addOpen', 'door')}${part('passage', 'passages', 'addOpen', 'passage')}${block('rooms', 'rooms', '', '', '')}${block('fin', 'fin', '', '', '')}</div><div class="row" style="margin-top:12px">${undoBtn()}</div>`;
  document.querySelectorAll('#sizes .list').forEach(l => l.scrollTop = tops[l.dataset.b] || 0);
}
function unfold(b, id) { opened.add(b); const d = $('sizes').querySelector(`details[data-b="${b}"]`); if (d) d.open = true; if (id) $(id)?.focus(); }
function roomList() {
  const d = $('sizes').querySelector('details[data-b=rooms]'); if (!d) return; const l = plan.rooms(); d.hidden = !l.length;
  d.querySelector('summary span').innerHTML = `${l.length}<small>${fmt(l.reduce((s, r) => s + r.area, 0), 1)} ${t('m2')}</small>`;
  d.querySelector('.list').innerHTML = l.map(r => `<div class="rm"><span>${esc(r.name || t('room'))}</span><b>${r.rough ? '≈ ' : r.whole ? '' : '≤ '}${fmt(r.w, 2)} × ${fmt(r.h, 2)} ${t('m')}</b><span>${fmt(r.area, r.p ?? 2, r.p ?? 0)} ${t('m2')}</span></div>`).join('');
}
function finList(typing) {
  const d = $('sizes').querySelector('details[data-b=fin]'); if (!d) return; const F = finish(indoors(), S.fin), none = !F.floor; d.querySelector('summary span').innerHTML = `${F.rows.length}<small></small>`; const box = d.querySelector('.list');
  const said = none ? t('finNone') : say('finTip', { a: fmt(F.floor, 1), b: fmt(F.walls, 1), c: fmt(F.skirt, 1) }); if (typing && box.firstChild) { $('f-say').textContent = said; return; }
  const field = (k, p, l) => num(`f-${k}-${p}`, S.fin[k]?.[p] ?? FIN[k][p], t(l), `data-f="${k}" data-p="${p}"`);
  box.innerHTML = `<p class="dim" id="f-say" style="margin:0">${said}</p>` + (none ? '' : Object.keys(FIN).map(k => { const on = S.fin[k]?.on; return `<div class="item"><label class="chk"><input type="checkbox" id="f-${k}" data-f="${k}" data-p="on" ${on ? 'checked' : ''}>${esc(t(k))}</label>${on && FIN[k].t ? `<div class="n3">${field(k, 't', 'ft')}${field(k, 'kg', 'fkg')}</div>` : on && FIN[k].k ? `<div class="n3">${field(k, 'n', 'coats')}${field(k, 'k', 'perl')}</div>` : ''}</div>`; }).join(''));
}
let inSig = '', inGot = [];                                                            // кімнати шукаємо знову лише після зміни плану
function indoors() {
  const fs = S.floors.map((f, i) => i === S.floor ? { n: f.n || 1, walls: S.walls, opens: S.opens, marks: S.marks } : { n: f.n || 1, walls: f.walls, opens: f.opens, marks: f.marks }), now = JSON.stringify([fs, list().map(m => [m.id, m === chosen(), wallThick(m.layers)])]);
  if (now !== inSig) { inSig = now; inGot = fs.flatMap((f, i) => Plan.indoors(f.walls, f.opens, f.marks, wallOf, deep).map(r => ({ ...r, n: f.n, f: i, floor: floorName(i) }))); } return inGot;
}

// ===== Поверхи =====
const whole = () => S.floors.map((f, i) => ({ n: f.n || 1, walls: i === S.floor ? S.walls : f.walls, opens: i === S.floor ? S.opens : f.opens }));
const storeys = () => S.floors.reduce((s, f) => s + (f.n || 1), 0);
function floorName(i) {
  const zero = lang === 'en' ? 0 : 1, a = S.floors.slice(0, i).reduce((s, f) => s + (f.n || 1), zero), b = a + (S.floors[i].n || 1) - 1, one = n => n ? t('floorN').replace('{a}', n) : t('floor0');
  return a === b ? one(a) : a ? t('floorsN').replace('{a}', a).replace('{b}', b) : `${one(0)} – ${one(b)}`;
}
const tabs = () => S.floors.map((f, i) => `<button data-a="floor" data-v="${i}" aria-pressed="${i === S.floor}">${floorName(i)}</button>`).join('');
function floors(box) {
  const [a, b] = box.children, put = (el, html) => { if (el.made !== html) el.innerHTML = el.made = html; };
  put(a, tabs() + `<button data-a="addFloor" ${S.floors.length > 19 ? 'disabled' : ''}>+ ${t('floor')}</button>`);
  put(b, `<label>${t('sameFloors')}<input type="number" inputmode="numeric" min="1" step="1" id="same" data-same></label>${S.floors.length > 1 ? `<button data-a="delFloor">${t('delFloor')}</button>` : ''}`);
  const i = $('same'); if (i !== document.activeElement) i.value = S.floors[S.floor].n || 1;
  const s = $('tabs2'); if (s) { s.hidden = S.floors.length < 2; put(s, s.hidden ? '' : tabs()); }
}
function toFloor(i) {
  const f = S.floors[S.floor]; Object.assign(f, { walls: S.walls, opens: S.opens, marks: S.marks }); const g = S.floors[S.floor = i]; S.walls = g.walls; S.opens = g.opens; S.marks = g.marks; delete g.walls; delete g.opens; delete g.marks; lastField = ''; sizes(); result();
}
// новий поверх повторює стіни відкритого; вхідні двері стають вікном
function moreFloor() {
  const f = copyOf({ walls: S.walls, opens: S.opens, marks: S.marks.filter(m => m.k !== 'text') }), to = new Map(), id = k => { if (!to.has(k)) to.set(k, uid()); return to.get(k); }, like = f.opens.find(r => !r.door && r.w > 0 && r.h > 0) || { w: 1.2, h: 1.2 }, y = like.p?.find(Boolean)?.y ?? .9;
  for (const r of f.walls) { r.o = id(r.o || r.id); r.id = id(r.id); } for (const m of f.marks) m.id = uid();
  for (const r of f.opens) { const w = wallOf(r.t); if (r.door && !r.gap && w.id !== 'partition' && wallThick(w.layers) >= 130) { const d = (r.w - like.w) / 2; r.p = r.p?.map(p => p && { ...p, x: Math.max(0, +(p.x + d).toFixed(3)), y }); Object.assign(r, { w: like.w, h: like.h, door: false }); } r.p = r.p?.map(p => p && { ...p, k: id(p.k.split('/')[0]) + '/' + p.k.split('/')[1] }); }
  const rows = []; for (const r of f.opens) { const s = rows.find(q => ['w', 'h', 'door', 't', 'gap'].every(k => q[k] === r[k])), full = r => Array.from({ length: r.q }, (_, i) => r.p?.[i] || null); if (s) { s.p = [...full(s), ...full(r)]; s.q += r.q; } else rows.push(r); } f.opens = rows;
  S.floors.push({ id: uid(), n: 1, ...f }); toFloor(S.floors.length - 1);
}

// ===== Розрахунок =====
const house = () => whole().map((f, i) => ({ name: floorName(i), n: f.n, walls: Plan.measured(f.walls, wallOf, deep).filter(w => w.l > 0 && w.h > 0 && w.q > 0).map(({ r, ...w }) => ({ ...w, m: wallOf(r.t) })), opens: f.opens.map(r => ({ ...r, m: wallOf(r.t) })) }));
function compute() {
  const floors = house(), parts = new Map();                                           // стіни й прорізи збираються за типом стіни
  for (const f of floors) for (const k of ['walls', 'opens']) for (const r of f[k]) { if (!parts.has(r.m)) parts.set(r.m, { layers: r.m.layers, x: r.m.x, walls: [], opens: [] }); parts.get(r.m)[k].push({ ...r, q: r.q * f.n }); }
  const r = calcProject([...parts.values()]); r.floors = floors; r.opens = schedule(floors); r.rows.push(...finish(indoors(), S.fin).rows);
  r.rows.forEach(x => { x.waste = wasteOf(x); x.pack = packOf(x); x.order = order(x, x.waste, x.pack); }); r.opens.forEach(x => x.order = x.qty);
  r.all = [...r.rows, ...r.opens]; r.all.forEach(x => { x.price = priceOf(x); x.sum = x.price > 0 ? x.price * x.order : 0; });
  r.cost = new CostCalculator(rate('cont'), rate('vat')).total(r.all); return r;
}
const onFloors = x => r => r.at.map((q, i) => q ? `${x[i].name}: ${q}${x[i].n > 1 ? ` × ${x[i].n}` : ''}` : '').filter(Boolean).join(', ');
const digits = u => u === 'm3' ? 2 : u === 'pc' ? 0 : 1, ordered = (x, v) => fmt(v, x.unit === 'm3' ? 2 : x.pack % 1 ? 2 : 0);
const bags = x => x.pack > 0 && !(x.unit === 'pc' && x.pack === 1) ? `${fmt(x.order / x.pack)} × ${fmt(x.pack, 2)} ${t(x.unit)}` : '';
const label = r => t(r.mat) + (r.dim ? `, ${r.dim} ${t('mm')}` : '');
function result() {
  const r = compute(), s = [lang, ...r.rows.map(pkey), '', ...r.opens.map(x => pkey(x) + wallName(x.m))].join();
  if (s !== sig) {                                                                     // таблиця будується наново лише за нового набору рядків
    sig = s; shown = {};
    const td = (l, c, h) => `<td class="${c}" data-l="${t(l)}">${h}</td>`, price = (id, x) => `<input class="p" type="number" min="0" step="any" id="${id}" data-c="${esc(pkey(x))}" value="${x.price || ''}" aria-label="${t('price')} ${esc(label(x))}">`;
    $('result').innerHTML = `<h2>${t('result')}</h2><p class="dim" id="s-fl"></p><div class="sums"><span>${t('net')}<b id="s-net"></b></span><span>${t('gross')}<b id="s-gross"></b></span><span>${t('holes')}<b id="s-holes"></b></span></div><p class="dim" style="margin-bottom:14px">${t('areaTip')}</p><p class="err" id="err" role="alert"></p>
<table class="stack tight"><thead><tr><th>${t('material')}</th><th class="n">${t('exact')}</th><th class="n">${t('waste')}</th><th class="n">${t('toOrder')}</th><th class="n">${t('price')}</th><th class="n">${t('sum')}</th></tr></thead><tbody>${r.rows.map((x, i) =>
      `<tr><td><div class="m">${sw(x.mat)}<div>${esc(t(x.mat))}<small>${x.dim ? x.dim + ' ' + t('mm') : ''}</small></div></div></td>${td('exact', 'n', `<span id="e${i}"></span>`)}${td('waste', 'n', `<input type="number" min="0" step="any" id="w${i}" data-w="${esc(pkey(x))}" value="${x.waste}" aria-label="${t('waste')} ${esc(label(x))}">`)}${td('toOrder', 'n o', `<span id="o${i}"></span><small id="b${i}"></small>`)}${td('price', 'n', price('c' + i, x))}${td('sum', 'n', `<span id="m${i}"></span>`)}</tr>`).join('')}</tbody></table>
<details class="packs" id="packs" ${opened.has('packs') ? 'open' : ''}><summary>${t('packs')}</summary><p class="dim">${t('packTip')}</p><div class="pk">${r.rows.map(x => x.unit === 'm3' || x.w === 'lintels' ? '' : `<label>${esc(label(x))}<span><input type="number" inputmode="decimal" min="0" step="any" id="pk-${esc(pkey(x))}" data-pk="${esc(pkey(x))}" value="${x.pack || ''}">${t(x.unit)}</span></label>`).join('')}</div></details>
${r.opens.length ? `<h3>${t('openings')}</h3><table class="stack tight" id="doors"><thead><tr><th>${t('type')}</th><th class="n">${t('toOrder')}</th><th class="n">${t('price')}</th><th class="n">${t('sum')}</th></tr></thead><tbody>${r.opens.map((x, i) =>
      `<tr><td><div class="m"><svg class="sw ic" viewBox="0 0 42 42" aria-hidden="true">${ICON[x.mat]}</svg><div>${esc(t(x.mat))} ${x.dim} ${t('mm')}<small>${esc(wallName(x.m))}</small><small id="oa${i}"></small></div></div></td>${td('toOrder', 'n o', `<span id="oq${i}"></span>`)}${td('price', 'n', price('oc' + i, x))}${td('sum', 'n', `<span id="om${i}"></span>`)}</tr>`).join('')}</tbody></table><p class="dim" style="margin:10px 0 0">${t('openTip')}</p>` : ''}
<div class="tot"><span>${t('subtotal')}</span><span id="t-sub"></span><label>${t('cont')}<input type="number" min="0" step="any" id="r-cont" data-r="cont" value="${rate('cont')}"></label><span id="t-c"></span><label>${t('vat')}<input type="number" min="0" step="any" id="r-vat" data-r="vat" value="${rate('vat')}"></label><span id="t-v"></span><strong>${t('total')}</strong><strong id="t-all"></strong></div><p id="miss"></p>`;
    $('extra').innerHTML = `<div class="acts"><button class="main" data-a="xls" id="xls">${t('xls')}</button><button data-a="copy" id="copy">${t('copy')}</button><button data-a="csv">${t('csv')}</button><button data-a="csvTpl" id="csvTpl">${t('csvTpl')}</button><input type="file" id="csvIn" accept=".csv,.txt,text/csv,text/plain" aria-label="${t('csv')}" hidden></div><div id="csvBox"></div><p id="said" role="status"></p><textarea id="tsv" readonly hidden aria-label="${t('copy')}"></textarea><p class="dim">${t('priceTip')} ${t('warn')}</p><div id="shelf"></div>`; projectBox(); csvBox();
  }
  const T = r.cost, to = {}, set = (id, v, f) => to[id] = [v, f];
  for (const k of ['gross', 'holes', 'net']) set('s-' + k, r[k], v => fmt(v, 1) + ' ' + t('m2'));
  r.rows.forEach((x, i) => { set('e' + i, x.qty, v => fmt(v, digits(x.unit))); set('o' + i, x.order, v => ordered(x, v) + ' ' + t(x.unit)); $('b' + i).textContent = bags(x); set('m' + i, x.sum, v => x.price > 0 ? money(v) : '–'); });
  r.opens.forEach((x, i) => { set('oq' + i, x.qty, v => fmt(v) + ' ' + t('pc')); set('om' + i, x.sum, v => x.price > 0 ? money(v) : '–'); $('oa' + i).textContent = storeys() > 1 ? onFloors(r.floors)(x) : ''; });
  set('t-sub', T.sub, money); set('t-c', T.c, money); set('t-v', T.v, money); set('t-all', T.all, money);
  $('miss').textContent = T.miss ? `${t('unpriced')}: ${T.miss}` : ''; $('err').textContent = r.over ? t('tooBig') : ''; $('s-fl').textContent = storeys() > 1 ? `${t('allFloors')}: ${storeys()}` : '';
  tween(to); plan.draw(); roomList(); const at = document.activeElement?.dataset; finList(at?.f && at.p !== 'on');
}
function tween(to) {                                                                   // числа плавно доходять до нового значення
  cancelAnimationFrame(raf); clearTimeout(tween.end);
  const from = {}, still = document.hidden || $('result').getBoundingClientRect().top > innerHeight || matchMedia('(prefers-reduced-motion:reduce)').matches, t0 = performance.now();
  for (const id in to) from[id] = shown[id] ?? 0;
  const step = now => {
    const p = still ? 1 : Math.min(1, Math.max(0, (now - t0) / 450)), e = 1 - (1 - p) ** 3;
    for (const id in to) { const v = p === 1 ? to[id][0] : from[id] + (to[id][0] - from[id]) * e; shown[id] = v; const el = $(id); if (el) el.textContent = to[id][1](v); }
    if (p < 1) raf = requestAnimationFrame(step);
  };
  step(t0); if (!still) { raf = requestAnimationFrame(step); tween.end = setTimeout(() => { cancelAnimationFrame(raf); step(t0 + 1e4); }, 600); }
}
function all() { document.documentElement.lang = lang; document.title = t('app'); sig = ''; plan.clear(); head(); panel(); show(); sizes(); result(); }
function wallChanged(typing) { if (!typing) panel(); else heatBox(true); show(); if (!typing) sizes(); result(); added = ''; }

// ===== Збереження: проєкт, Excel, буфер обміну =====
function projectBox(said = '', bad) {
  $('shelf').innerHTML = `<h3>${t('svTitle')}${proj ? `: ${esc(proj.name)}` : ''}</h3>${account.user ? `<div class="acts"><input type="text" id="svName" maxlength="60" autocomplete="off" value="${esc(proj?.name || '')}" placeholder="${t('svName')}" aria-label="${t('svName')}"><button data-a="svSave">${t('svSave')}</button>${proj ? `<button data-a="svCopy">${t('svNew')}</button>` : ''}</div>` : `<p>${t('svLogin')} <a href="#login">${t('login')}</a></p>`}<p id="svSaid" role="status" class="${bad ? 'err' : ''}">${esc(said)}</p>`;
}
async function saveProject(id) {
  const name = $('svName').value.trim() || `${t('svTitle')} ${new Date().toLocaleDateString(lang)}`;
  try { const got = await account.api.saveProject({ id, name, data: S }); proj = { id: got.id, name }; store(); projectBox(t('svDone')); } catch (e) { projectBox(account.fault(e), 1); }
}
// чужі або зіпсовані дані: пропускаємо лише числа, прості ключі та назви
const NAMES = ['name', 's'], tidy = (v, k = '', depth = 0) => depth > 12 ? null : Array.isArray(v) ? v.slice(0, 5000).map(x => tidy(x, k, depth + 1)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([n]) => n !== '__proto__').map(([n, x]) => [n, tidy(x, n, depth + 1)])) : typeof v === 'string' ? NAMES.includes(k) ? v.slice(0, 200) : /^[\w/|.×-]{0,80}$/.test(v) ? v : '' : typeof v === 'number' || typeof v === 'boolean' ? v : null;
function take(data) {
  const s = tidy(data); if (!s || !Array.isArray(s.walls) || !Array.isArray(s.opens) || !Array.isArray(s.floors) || !s.floors.length) throw { code: 'input' };
  S = Object.assign(fresh(), s); S.floor = Math.min(Math.max(0, S.floor | 0), S.floors.length - 1);
  for (const m of S.mine) m.layers = m.layers.filter(l => MAT.has(l.mat));             // матеріал могли прибрати з каталогу
}

// віддає файл браузеру як завантаження
function save(name, data) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
let excelLib = null;                                                                   // бібліотека велика, тому завантажується лише за потреби
const loadExcel = () => excelLib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/exceljs.min.js'; s.onload = ok; s.onerror = () => { excelLib = null; s.remove(); no(); }; document.head.append(s); });
async function excel() {
  try {
    await loadExcel();
    const r = compute(), types = [...new Set(r.floors.flatMap(f => [...f.walls, ...f.opens]).map(w => w.m))].map(m => ({ name: wallName(m), m }));
    const file = await Excel.build({ lang, t, types, floors: r.floors, waste: wasteOf, pack: packOf, rooms: indoors(), fin: r.rows.filter(x => x.w === 'fin'), price: x => priceOf(x) || undefined, cont: rate('cont'), vat: rate('vat'), cur: 'UAH', info: [proj?.name, new Date().toLocaleDateString(lang)].filter(Boolean).join(' · ') });
    save(`${t('result')} ${new Date().toISOString().slice(0, 10)}.xlsx`, file); $('said').textContent = t('xlsDone');
  } catch (e) { console.error(e); $('said').textContent = t('xlsFail'); }
}
async function copyTable() {
  const r = compute(), T = r.cost, n = (v, d = 2) => v.toLocaleString(lang, { useGrouping: false, maximumFractionDigits: d }), price = x => x.price > 0 ? [n(x.price), n(x.sum)] : ['', ''];
  const text = [[t('material'), t('exact'), t('waste'), t('toOrder'), '', t('price') + ', UAH', t('sum')], ...r.rows.map(x => [label(x), n(x.qty), n(x.waste), n(x.order), t(x.unit), ...price(x)]), ...r.opens.map(x => [`${label(x)}, ${wallName(x.m)}`, n(x.qty), '', n(x.order), t(x.unit), ...price(x)]), [], [t('subtotal'), n(T.sub)], [t('cont'), n(rate('cont')), n(T.c)], [t('vat'), n(rate('vat')), n(T.v)], [t('total'), n(T.all)]].map(a => a.map(v => /^[=+\-@]/.test(v) ? "'" + v : v).join('\t')).join('\n');
  try { await navigator.clipboard.writeText(text); $('said').textContent = t('copied'); $('tsv').hidden = true; }
  catch { $('said').textContent = t('copyFail'); $('tsv').hidden = false; $('tsv').value = text; $('tsv').select(); }
}

// ===== Ціни з CSV =====
let csv = null;                                                                        // відкритий файл: { file: PriceFile, vat }
const csvFound = () => csv.file.match(compute().all, CAT.materials), withoutVat = p => +(csv.vat ? p / (1 + rate('vat') / 100) : p).toFixed(2);
function csvBox(said = '', bad) {
  if (!csv) { $('csvBox').innerHTML = said ? `<p role="status" class="${bad ? 'err' : ''}">${esc(said)}</p>` : ''; return; }
  const found = csvFound(), n = found.filter(f => f.row).length;
  $('csvBox').innerHTML = `<div class="csv"><h3>${t('csv')}</h3><p role="status">${say('csvGot', { n, m: found.length })}</p><label class="chk"><input type="checkbox" id="csvVat" ${csv.vat ? 'checked' : ''}>${say('csvVat', { n: fmt(rate('vat'), 2) })}</label>
<table><thead><tr><th>${t('material')}</th><th>${t('csvRow')}</th><th class="n">${t('csvPrice')}</th></tr></thead><tbody>${found.map(f => `<tr><td>${esc(label(f.line))}</td><td>${f.row ? esc(f.row.name) : `<span class="dim">${t('csvNone')}</span>`}</td><td class="n">${f.row ? `${money(withoutVat(f.price))} / ${t(f.line.unit)}` : '–'}</td></tr>`).join('')}</tbody></table>
<div class="row go"><button class="main" data-a="csvFill" ${n ? '' : 'disabled'}>${t('csvFill')}</button><button data-a="csvNo">${t('csvNo')}</button></div></div>`;
}
async function openCsv(f) {
  csv = null;
  try { if (f.size > 5e6) throw { code: 'csvBig' }; const bytes = new Uint8Array(await f.arrayBuffer()); if (bytes[0] === 0x50 && bytes[1] === 0x4B || bytes[0] === 0xD0 && bytes[1] === 0xCF) throw { code: 'csvXls' }; csv = { file: new PriceFile(bytes), vat: false }; csvBox(); }
  catch (e) { if (!e?.code) console.error(e); csvBox(t(e?.code || 'csvBad'), 1); }
}
function csvTemplate() {
  const rows = compute().all.filter((x, i, l) => l.findIndex(y => label(y) === label(x) && y.unit === x.unit) === i);
  try { save(`${t('csvName')}.csv`, PriceFile.template([t('material'), t('xlsSize'), t('xlsUnit'), t('csvPrice')], rows.map(x => [t(x.mat), x.dim, t(x.unit), x.price ? String(x.price).replace('.', lang === 'uk' ? ',' : '.') : '']))); $('said').textContent = t('xlsDone'); }
  catch (e) { console.error(e); $('said').textContent = t('xlsFail'); }
}

// ===== Дії =====
function create(name, layers, x) {
  remember(); const names = S.mine.map(m => m.name); let n = name, i = 2; while (names.includes(n)) n = `${name} ${i++}`;
  const m = { id: uid(), own: true, name: n, layers, x }; S.mine.push(m); S.tpl = m.id; S.tab = 'build'; openL = ''; wallChanged(); toPanel();
}
const toPanel = () => { const y = $('panel').getBoundingClientRect().top; if (innerWidth > 940 && y < -40) scrollTo({ top: 0, behavior: 'smooth' }); };
const layerOf = id => chosen().layers.find(l => l.id === id);
function shift(id, to) { const a = chosen().layers, i = a.findIndex(l => l.id === id); to = Math.max(0, Math.min(a.length - 1, to)); if (i < 0 || to === i) return false; remember(); a.splice(to, 0, ...a.splice(i, 1)); wallChanged(); return true; }
function focusTab() { if (document.activeElement === document.body) $('plan').querySelector('.tabs [aria-pressed=true]')?.focus({ preventScroll: true }); }
const ACT = {                                                                          // false: зберігати нічого
  tab: d => { S.tab = d.v; openL = ''; panel(); $('panel').querySelector(`.seg [data-v=${d.v}]`).focus({ preventScroll: true }); toPanel(); },
  tpl: d => { remember(); S.tpl = d.v; wallChanged(); $('panel').querySelector('.card[aria-pressed=true], #ownName')?.focus({ preventScroll: true }); },
  apart: () => { apart = !apart; stage.explode(apart); $('ctl').querySelector('button').setAttribute('aria-pressed', apart); return false; },
  zero: () => create(t('myWall'), [], { ties: 0, closers: 0, mesh: 0, bear: 200, lw: 120 }),
  base: () => { const m = chosen(), c = copyOf({ layers: m.layers, x: m.x }); for (const l of c.layers) l.id = uid(); create(`${wallName(m)} (${t('myWall').toLowerCase()})`.slice(0, 40), c.layers, c.x); },
  edit: () => { S.tab = 'build'; panel(); toPanel(); },
  open: d => { openL = openL === d.v ? '' : d.v; const y = scrollY; panel(); scrollTo(0, y); $('panel').querySelector(`.nm[data-v="${d.v}"]`)?.focus({ preventScroll: true }); return false; },
  addLayer: d => { remember(); const a = chosen().layers, l = newLayer(d.v), at = () => $('panel').querySelector(`.pal [data-v="${d.v}"]`); added = l.id; a.splice(slot(a, d.v), 0, l); const y = at().getBoundingClientRect().top; wallChanged(); scrollBy(0, at().getBoundingClientRect().top - y); at().focus({ preventScroll: true }); },
  delLayer: d => { remember(); const a = chosen().layers; a.splice(a.findIndex(l => l.id === d.v), 1); wallChanged(); },
  delOwn: () => { remember(); const m = chosen(); S.mine = S.mine.filter(x => x !== m); S.tpl = ''; S.tab = 'pick'; wallChanged(); toPanel(); },
  addWall: d => { remember(); S.walls.push({ id: uid(), l: d.v === 'partition' ? 3 : 5, h: S.walls.at(-1)?.h ?? 2.7, q: 1, t: d.v === 'partition' ? d.v : '' }); sizes(); result(); unfold(blockOf(S.walls.at(-1)), `walls-${S.walls.length - 1}-l`); },
  addOpen: d => { remember(); const like = S.opens.find(r => blockOf(r) === d.v), door = d.v !== 'window'; S.opens.push({ w: like?.w || (door ? .9 : 1.2), h: like?.h || (door ? 2.1 : 1.2), q: 1, door, ...(d.v === 'passage' ? { gap: true } : {}), t: like?.t || '' }); sizes(); result(); unfold(d.v, `opens-${S.opens.length - 1}-w`); },
  floor: d => { if (+d.v !== S.floor) toFloor(+d.v); focusTab(); }, addFloor: () => { remember(); moreFloor(); focusTab(); },
  delFloor: () => { remember(); const i = S.floor; toFloor(i ? i - 1 : 1); S.floors.splice(i, 1); if (!i) S.floor = 0; result(); focusTab(); },
  del: d => { remember(); S[d.k].splice(+d.i, 1); sizes(); result(); },
  undo: () => { if (!past.length) return; S = JSON.parse(past.pop()); lastField = ''; const y = scrollY; all(); scrollTo(0, y); },
  xls: () => { excel(); return false; }, copy: () => { copyTable(); return false; },
  csv: () => { $('csvIn').click(); return false; }, csvTpl: () => { csvTemplate(); return false; }, csvNo: () => { csv = null; csvBox(); return false; },
  csvFill: () => { remember(); const got = csvFound().filter(f => f.row); for (const f of got) S.prices[pkey(f.line)] = withoutVat(f.price); csv = null; sig = ''; result(); csvBox(say('csvDone', { n: got.length })); },
  svSave: () => { saveProject(proj?.id); return false; }, svCopy: () => { saveProject(); return false; }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && ACT[b.dataset.a](b.dataset) !== false) store(); });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'lang') { lang = el.value; all(); account.show(); $('lang').focus({ preventScroll: true }); }
  else if (el.id === 'csvIn') { const f = el.files[0]; el.value = ''; if (f) openCsv(f); return; }
  else if (el.id === 'csvVat') { csv.vat = el.checked; csvBox(); $('csvVat').focus({ preventScroll: true }); return; }
  else if (el.id === 'same') el.value = S.floors[S.floor].n;
  else if (el.id === 'ownName') { if (!el.value.trim()) el.value = chosen().name = t('myWall'); sizes(); }
  else return; store();
});
const MIN = { l: 40, h: 30, w: 30, n: 1, s: 100, b: 20, sw: 200, sh: 200, t: 1 };
document.addEventListener('input', e => {
  const el = e.target, d = el.dataset; if (el.closest('#page')) return;
  if (el.id === 'ownName') { remember('ownName'); if (el.value.trim()) chosen().name = el.value.trim(); return store(); }
  if (!Object.keys(d).length) return;
  const v = Math.max(0, parseFloat(el.value) || 0), line = el.closest('#sizes') && ('type' in d ? S[d.k] : 'door' in d ? S.opens : null)?.[d.i], was = line && blockOf(line); remember(el.id);
  if ('pk' in d) S.packs[d.pk] = v;
  else if ('lam' in d) { if (v > 0) S.lam[d.lam] = v; else delete S.lam[d.lam]; heatBox(true); return store(); }
  else if ('heat' in d) { S.heat[d.heat] = d.heat === 'at' ? el.value : v; heatBox(d.heat !== 'at'); if (d.heat === 'at') $('h-at').focus({ preventScroll: true }); return store(); }
  else if (d.f) { const o = S.fin[d.f] ||= {}; if (d.p === 'on') o.on = el.checked; else o[d.p] = d.p === 'n' ? Math.min(9, Math.round(v)) : v; }
  else if ('door' in d) { const r = S.opens[d.i]; r.door = el.value !== '0'; if (el.value === '2') r.gap = true; else delete r.gap; }
  else if ('same' in d) S.floors[S.floor].n = Math.min(200, Math.max(1, Math.round(v)));
  else if ('type' in d) S[d.k][d.i].t = el.value;
  else if (d.k) S[d.k][d.i][d.p] = d.p === 'q' ? Math.round(v) : v;
  else if (d.w) S.waste[d.w] = v;
  else if (d.c) S.prices[d.c] = v;
  else if (d.r) S.rates[d.r] = v;
  else {
    const m = chosen(); if (!m.own) return;
    if (d.x) m.x[d.x] = d.x === 'closers' ? +el.checked : v;
    else if (d.l) {
      const l = layerOf(d.l); l[d.p] = Math.min(Math.max(d.p === 'n' ? Math.round(v) : v, MIN[d.p] || 0), d.p === 'n' ? 8 : 6000); if (l.type === 'frame') l.s = Math.max(l.s, l.b + 20);
      if ($('th-' + l.id)) $('th-' + l.id).textContent = fmt(thick(l), 1); if ($('sub-' + l.id)) $('sub-' + l.id).textContent = sub(l); $('hint').hidden = bears(m.layers);
    } else return;
    wallChanged(true);
  }
  if (el.closest('#plan') || line && blockOf(line) !== was) sizes(); else if (el.closest('#sizes')) heads(); if (line && blockOf(line) !== was) unfold(blockOf(line), el.id); result(); store(); if (d.f && d.p === 'on') $(el.id)?.focus({ preventScroll: true });
});
// поки працюють із планом, сторінка не зсувається
for (const n of ['pointerdown', 'focusin']) document.addEventListener(n, e => document.querySelector('.two').classList.toggle('still', !!e.target.closest('#plan')), true);
// стіни або вікна з рядка, який редагують, виділяються на плані
document.addEventListener('focusin', e => { const d = e.target.closest('#sizes [data-i]')?.dataset; plan?.mark(d ? { k: d.k || 'opens', i: +d.i } : null); });
document.addEventListener('toggle', e => { const b = e.target.closest?.('#sizes .grp')?.dataset.b; if (b) opened[e.target.open ? 'add' : 'delete'](b); if (['heat', 'packs'].includes(e.target.id)) opened[e.target.open ? 'add' : 'delete'](e.target.id); if (e.target.id === 'extras') openL = e.target.open ? 'x' : openL === 'x' ? '' : openL; }, true);
// порядок шарів: перетягнути за ручку або стрілками
document.addEventListener('keydown', e => {
  const g = e.target.closest?.('[data-grip]'), s = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!g || !s) return;
  e.preventDefault(); const id = g.parentNode.dataset.id; if (shift(id, chosen().layers.findIndex(l => l.id === id) + s)) store(); $('lays').querySelector(`[data-id="${id}"] .grip`).focus({ preventScroll: true });
});
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-grip]'); if (!g) return; e.preventDefault(); g.focus({ preventScroll: true });
  const el = g.parentNode, rows = [...el.parentNode.children], from = rows.indexOf(el), mids = rows.map(r => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 + scrollY; }), h = el.offsetHeight, y0 = e.clientY + scrollY; let to = from;
  g.setPointerCapture(e.pointerId); el.classList.add('drag');
  const mv = ev => { const dy = ev.clientY + scrollY - y0, m = mids[from] + dy; el.style.transform = `translateY(${dy}px)`; to = mids.filter((c, i) => i !== from && c < m).length; rows.forEach((r, i) => { if (r !== el) { r.style.transition = 'transform .2s'; r.style.transform = `translateY(${i > from && i <= to ? -h : i < from && i >= to ? h : 0}px)`; } }); };
  const up = ev => { g.removeEventListener('pointermove', mv); el.classList.remove('drag'); rows.forEach(r => r.style.cssText = ''); if (ev.type === 'pointerup' && shift(el.dataset.id, to)) store(); };
  g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up, { once: true }); g.addEventListener('pointercancel', up, { once: true });
});
const redraw = () => { thumbs($('panel')); stage.kick(); };
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => stage && redraw()); new MutationObserver(() => stage && redraw()).observe(document.documentElement, { attributeFilter: ['data-theme'] });

// ===== Запуск =====
async function start() {
  const api = document.documentElement.dataset.demo ? new DemoApi() : new ServerApi();
  let saved; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { }
  if (LANGS[saved?.lang]) lang = saved.lang;
  if (saved?.S) try { take(saved.S); proj = saved.proj || null; } catch { S = fresh(); }
  const renew = () => { past = []; sig = ''; store(); };
  account = new Account(api, {
    t, esc, head, lang: () => lang, redraw: all,
    load: p => { take(p.data); proj = { id: p.id, name: p.name }; renew(); }, fresh: () => { S = fresh(); proj = null; renew(); }, removed: id => { if (proj?.id === id) { proj = null; store(); } }
  });
  swatches(); stage = new Wall3D.Stage($('wall'), id => { if (!chosen().own) return; S.tab = 'build'; openL = id; panel(); $('panel').querySelector(`.lay[data-id="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  plan = Plan.mount($('plan'), { S: () => S, t, fmt, esc, num, uid, kind: wallOf, deep, floors, store, remember, undo: undoBtn, changed: () => { sizes(); result(); store(); } });
  $('scene').innerHTML = scene(); all(); await account.start(); if (!account.route()) projectBox();
}
start();
}
