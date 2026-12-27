// Розрахунок стіни: матеріали, опір теплопередачі, вартість. Працює і в браузері, і в Node (тести).
// Розміри шарів у міліметрах, розміри стін і прорізів у метрах. Шари йдуть від зовнішнього боку до внутрішнього.

const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);

// ===== Шари =====
// Шар зберігається як простий об'єкт { id, type, mat, ... }, а Layer.from() дає йому поведінку.
class Layer {
  constructor(data) { Object.assign(this, data); }
  static from(data) { return new Layer.TYPES[data.type](data); }
  get thickness() { return this.t; }
  // Рядки матеріалів. area: чиста площа посередині шару, м²; c: глибина середини шару, м; wall: дані для каркаса
  quantities() { return []; }
  // Один рядок. rate: витрата на 1 м², вона ж іде у формули Excel
  row(kind, mat, unit, dim, area, c, rate, key = this.id) { return { key, w: kind, mat, unit, dim, qty: area * rate, how: [{ c, rate }] }; }
}

class MasonryLayer extends Layer {
  get thickness() { return this.n * (this.w + 10) - 10; }                              // n рядів, між ними шов 10 мм
  get perM2() { return this.n * 1e6 / ((this.l + this.jv) * (this.h + this.jh)); }      // штук на м²: 1 м² / площа блока разом зі швами
  get mortarPerM2() { return Math.max(0, this.thickness / 1000 - this.perM2 * this.l * this.h * this.w / 1e9); }      // м³: об'єм кладки мінус об'єм каменю
  get onGlue() { return this.jh <= 4; }                                                // тонкий шов: клей, а не розчин
  quantities(area, c) { return [this.row('mas', this.mat, 'pc', `${this.l}×${this.w}×${this.h}`, area, c, this.perM2)]; }
}

class InsulationLayer extends Layer {
  quantities(area, c) { return [this.row('ins', this.mat, 'm2', `${this.t}`, area, c, 1)]; }
}

class AirGap extends Layer {}

class ConcreteLayer extends Layer {
  quantities(area, c) {
    const m = this.t / 1000;
    return [this.row('concrete', 'concrete', 'm3', `${this.t}`, area, c, m), this.row('rebar', 'rebar', 'kg', '', area, c, m * this.bar, this.id + 'b')];
  }
}

class FrameLayer extends Layer {
  // Стійки з кроком s плюс одна, три обв'язки по довжині, дві стійки та два бруси на кожен проріз. Між стійками мінвата
  quantities(area, c, wall) {
    const run = sum(wall.walls, w => wall.long(w, c) * w.q), height = run ? wall.gross / run : 0;
    const studs = w => Math.ceil(wall.long(w, c) * 1000 / this.s - 1e-6) + 1;
    const length = area && sum(wall.walls, w => w.q * (studs(w) * w.h + 3 * wall.long(w, c))) + sum(wall.opens, o => o.q * (2 * height + 2 * o.w));
    const wool = 1 - this.b / this.s;
    return [{ key: this.id, w: 'frame', mat: 'timber', unit: 'm', dim: `${this.b}×${this.t}`, qty: length, how: [{ c }], studs: this.s }, this.row('ins', 'wool', 'm2', `${this.t}`, area, c, wool, this.id + 'w')];
  }
}

class SheetLayer extends Layer {
  quantities(area, c) { return [this.row('sheet', this.mat, 'pc', `${this.sw}×${this.sh}×${this.t}`, area, c, 1e6 / (this.sw * this.sh))]; }
}

class CoatLayer extends Layer {
  quantities(area, c) { return [this.row('coat', this.mat, 'kg', `${this.t}`, area, c, this.t * this.kg)]; }
}

Layer.TYPES = { mas: MasonryLayer, ins: InsulationLayer, gap: AirGap, rc: ConcreteLayer, frame: FrameLayer, sheet: SheetLayer, coat: CoatLayer };

const thick = l => Layer.from(l).thickness;
const wallThick = layers => sum(layers, thick);
const unitsPerM2 = l => Layer.from(l).perM2;
// Перемички над одним прорізом: скільки шириною lw стає в кожен мурований шар. lw = 0: одна на всю стіну
function lintelsAcross(layers, lw) {
  const masonry = layers.filter(l => l.type === 'mas'); if (!masonry.length) return 0;
  return lw ? sum(masonry, l => Math.max(1, Math.floor((thick(l) + 10) / (lw + 10) + 1e-9))) : 1;
}

// ===== Матеріали =====
// walls: [{ l, h, q, a, b }], a і b: поправка довжини на кути (Floor.trims); opens: [{ w, h, q, door }]
// extra: { ties: зв'язків на м², closers: утеплення прорізів, mesh: сітка через стільки мм, bear: обпирання перемички, lw: її ширина }
class MaterialCalculator {
  constructor(layers, extra, walls, opens) { this.layers = layers.map(Layer.from); this.extra = extra; this.walls = walls; this.opens = opens; }
  // довжина стіни на глибині c метрів: через кути внутрішні шари коротші за зовнішні
  long(w, c) { return Math.max(0, w.l + (w.a || 0) + (w.b || 0) * c); }
  run() {
    const { walls, opens, extra } = this, gross = sum(walls, w => w.l * w.h * w.q), holes = sum(opens, o => o.w * o.h * o.q), net = Math.max(0, gross - holes);
    const rows = [], mortar = { qty: 0, how: [] }, glue = { qty: 0, how: [] }; let depth = 0, main = null;
    for (const layer of this.layers) {
      const c = (depth + layer.thickness / 2) / 1000, side = sum(walls, w => this.long(w, c) * w.h * w.q), area = Math.max(0, side - holes); depth += layer.thickness;
      rows.push(...layer.quantities(area, c, { walls, opens, gross: side, long: (w, c) => this.long(w, c) }));
      if (layer instanceof MasonryLayer) {
        const [to, rate] = layer.onGlue ? [glue, layer.mortarPerM2 * 1500] : [mortar, layer.mortarPerM2];      // 1500 кг клею на м³ шва
        to.qty += area * rate; to.how.push({ c, rate }); if (!main || layer.thickness > main.t) main = { t: layer.thickness, area, c };
      }
    }
    const add = (w, unit, qty, how, more, dim = '', key = w) => rows.push({ key, w, mat: w, unit, dim, qty, how, ...more });
    add('mortar', 'm3', mortar.qty, mortar.how, {});
    add('glue', 'kg', glue.qty, glue.how);
    if (extra.ties) add('ties', 'pc', net * extra.ties + sum(opens, o => o.q * 2 * Math.ceil(o.h / .3 - 1e-6)), [{ rate: extra.ties }], { per: 'ties' });      // ще по зв'язку на 300 мм обабіч прорізу
    if (extra.closers) add('closers', 'm', sum(opens, o => o.q * (2 * o.h + (o.door ? 0 : o.w))), [], { per: 'closers' });
    if (extra.mesh && main) add('mesh', 'm2', main.area * main.t / extra.mesh, [{ c: main.c, rate: main.t / extra.mesh }]);
    const across = lintelsAcross(this.layers, extra.lw);
    if (extra.bear && across) {
      const byLength = {}; for (const o of opens) { const l = Math.round(o.w * 1000 + 2 * extra.bear); byLength[l] = (byLength[l] || 0) + o.q * across; }
      for (const l in byLength) add('lintels', 'pc', byLength[l], [], {}, extra.lw ? `${l}×${extra.lw}` : l, 'lin' + l);
    }
    return { gross, holes, net, count: sum(opens, o => o.q), rows: rows.filter(r => r.qty > 0) };
  }
}
const calc = (layers, extra, walls, opens) => new MaterialCalculator(layers, extra, walls, opens).run();

// Кілька різних стін в одному проєкті: однакові матеріали додаються
function calcProject(parts) {
  const all = { gross: 0, holes: 0, net: 0, over: false, rows: [] }, last = ['mortar', 'glue', 'ties', 'closers', 'mesh', 'lintels'];
  for (const p of parts) {
    const r = calc(p.layers, p.x, p.walls, p.opens); all.gross += r.gross; all.holes += r.holes; all.net += r.net; if (r.holes > r.gross + 1e-9) all.over = true;
    for (const x of r.rows) { const same = all.rows.find(y => y.mat === x.mat && y.dim === x.dim && y.unit === x.unit); if (same) same.qty += x.qty; else all.rows.push({ ...x }); }
  }
  all.rows.sort((a, b) => last.indexOf(a.w) - last.indexOf(b.w)); return all;
}

// Вікна й двері для замовлення: однакові разом, з кількістю на кожному поверсі
function schedule(floors) {
  const rows = [], mm = v => Math.round(v * 1000);
  floors.forEach((f, i) => { for (const o of f.opens) {
    if (o.gap || !(o.w > 0 && o.h > 0 && o.q > 0)) continue; const mat = o.door ? 'door' : 'window', dim = `${mm(o.w)}×${mm(o.h)}`;
    let row = rows.find(x => x.mat === mat && x.dim === dim && x.m === o.m); if (!row) rows.push(row = { mat, dim, m: o.m, unit: 'pc', qty: 0, at: floors.map(() => 0) });
    row.qty += o.q * f.n; row.at[i] += o.q;
  } });
  return rows.sort((a, b) => (a.mat === 'door') - (b.mat === 'door'));
}

// Скільки замовити: чиста кількість плюс запас, округлена вгору до цілих штук, мішків або сотих м³
function order(row, waste, pack) {
  const q = row.qty * (1 + waste / 100), up = v => Math.ceil(v - 1e-6);
  if (pack > 0) return +(up(q / pack) * pack).toFixed(3);
  return row.unit === 'm3' ? up(q * 100) / 100 : up(q);
}
const bagOf = r => r.unit !== 'kg' ? 0 : r.mat === 'plaster' ? 30 : ['glue', 'render', 'screed'].includes(r.mat) ? 25 : 0;      // звичайний мішок, кг

// ===== Опір теплопередачі =====
// Опір теплопередачі за ДСТУ EN ISO 6946: R = Rsi + Σ d/λ + Rse, U = 1/R. Для каркаса береться середнє верхньої та нижньої меж.
// Кути, зв'язки та інші містки холоду не враховуються
class HeatCalculator {
  static RSI = .13; static RSE = .04;                                    // тепловіддача внутрішньої та зовнішньої поверхонь, м²·К/Вт
  constructor(layers, lambda) { this.layers = layers; this.lambda = lambda; }        // lambda(шар або { mat }) дає теплопровідність
  static stillAir(t) { return t >= 25 ? .18 : t >= 15 ? .17 : t >= 10 ? .15 : t >= 7 ? .13 : t >= 5 ? .11 : 0; }      // опір замкненого прошарку завтовшки t мм
  run() {
    const { RSI, RSE } = HeatCalculator, gapAt = this.layers.findIndex(l => l.type === 'gap'), vented = gapAt > 0 && this.layers[gapAt - 1].mat === 'panel';      // за легкою панеллю повітря рухається: усе зовні від нього не рахується
    const surface = RSI + (vented ? RSI : RSE), rows = []; let lower = surface, paths = [{ share: 1, r: surface }];
    const add = r => { lower += r; for (const p of paths) p.r += r; };
    this.layers.forEach((l, i) => {
      const skip = vented && i <= gapAt, d = thick(l) / 1000;
      if (l.type === 'gap') { const r = skip ? 0 : HeatCalculator.stillAir(l.t); rows.push({ l, r, skip }); return add(r); }
      const k = this.lambda(l); if (l.type !== 'frame') { const r = skip ? 0 : d / k; rows.push({ l, mat: l.mat, k, r, skip }); return add(r); }
      const kWool = this.lambda({ mat: 'wool' }), share = Math.min(.5, l.b / l.s + .05), rWood = d / k, rWool = d / kWool, r = 1 / (share / rWood + (1 - share) / rWool);      // share: частка дерева, 5% додають обв'язки
      rows.push({ l, mat: 'timber', k, r, f: share }, { l, mat: 'wool', k: kWool, r: null }); lower += r;
      paths = paths.flatMap(p => [{ share: p.share * share, r: p.r + rWood }, { share: p.share * (1 - share), r: p.r + rWool }]);
    });
    const upper = 1 / sum(paths, p => p.share / p.r), R = (upper + lower) / 2; return { R, U: 1 / R, rows };
  }
}
// Мінімальний опір зовнішніх стін житлових будинків, ДБН В.2.6-31:2021
const NORM = { code: 'ДБН В.2.6-31:2021', zones: [{ id: 'z1', name: 'I', R: 4 }, { id: 'z2', name: 'II', R: 3.5 }] };

// ===== Оздоблення кімнат =====
const FIN = { screed: { unit: 'kg', of: 'floor', t: 50, kg: 2 }, floorc: { unit: 'm2', of: 'floor' }, skirt: { unit: 'm', of: 'skirt' }, wpaint: { unit: 'l', of: 'walls', n: 2, k: 10 }, cpaint: { unit: 'l', of: 'floor', n: 2, k: 10 } };
const finRate = (k, set = {}) => { const f = { ...FIN[k], ...set }; return f.kg ? f.t * f.kg : f.k ? f.n / f.k : 1; };
// rooms: [{ area, per, h, holes, gaps, n }] площа, периметр, висота, площа прорізів, ширина дверей, кількість поверхів
function finish(rooms, on) {
  const of = { floor: r => r.area, walls: r => Math.max(0, r.per * r.h - r.holes), skirt: r => Math.max(0, r.per - r.gaps) }, total = k => sum(rooms, r => of[k](r) * r.n);
  const rows = Object.keys(FIN).filter(k => on[k]?.on).map(k => { const rate = finRate(k, on[k]); return { key: 'fin.' + k, w: 'fin', mat: k, unit: FIN[k].unit, dim: k === 'screed' ? `${on[k].t ?? FIN[k].t}` : '', qty: total(FIN[k].of) * rate, of: FIN[k].of, rate, how: [] }; });
  return { floor: total('floor'), walls: total('walls'), skirt: total('skirt'), rows: rows.filter(r => r.qty > 0) };
}

// ===== Вартість =====
class CostCalculator {
  constructor(reserve, vat) { this.reserve = reserve; this.vat = vat; }
  total(rows) { const sub = sum(rows, r => r.sum), c = sub * this.reserve / 100, v = (sub + c) * this.vat / 100; return { sub, c, v, all: sub + c + v, miss: rows.filter(r => !(r.price > 0)).length }; }
  // Ціна з каталогу за одиницю рядка. У каталозі блоки та утеплювач оцінено за м³, листи й вікна за м², решту за штуку або кг
  static unitPrice(material, row) {
    if (!(material?.price > 0)) return 0; const [a, b, c] = row.dim.split('×').map(v => v / 1000), p = material.price, round = v => +v.toFixed(2);
    if (material.unit === row.unit) return p;
    if (material.unit === 'm3') return row.unit === 'pc' ? round(p * a * b * c) : row.unit === 'm2' ? round(p * a) : row.unit === 'm' ? round(p * a * b) : 0;
    return material.unit === 'm2' && row.unit === 'pc' ? round(p * a * b) : 0;
  }
}

// Куди стає новий шар: облицювання зовні, оздоблення всередині, решта між ними
const OUTER = ['facing', 'panel', 'render'], FINISH = ['board', 'plaster', 'clay'];
function slot(layers, mat) { if (OUTER.includes(mat)) return 0; if (FINISH.includes(mat)) return layers.length; let i = layers.length; while (i > 1 && FINISH.includes(layers[i - 1].mat)) i--; return i; }
const bears = layers => layers.some(l => l.type === 'rc' || l.type === 'frame' || l.type === 'mas' && l.mat !== 'facing' && thick(l) >= 90);

if (typeof module !== 'undefined') module.exports = { Layer, MaterialCalculator, HeatCalculator, CostCalculator, NORM, FIN, finRate, finish, calc, calcProject, schedule, order, bagOf, thick, wallThick, lintelsAcross, unitsPerM2, slot, bears };
