// Каталог матеріалів і типових стін. Користувач змінює ціни, запаси й теплопровідність у своєму розрахунку.
// Ціни орієнтовні, без ПДВ. λ: звичайні значення за нормальної вологості; для диплома їх треба звірити з ДСТУ 9191.
// code, група, тип шару, λ, запас %, ціна, одиниця ціни, розміри нового шару, назви
const M = (code, grp, type, lambda, waste, price, unit, spec, uk, en) => ({ code, grp, type, lambda, waste, price, unit, spec, uk, en });
const materials = [
  M('facing', 'g1', 'mas', .77, 5, 22, 'pc', { l: 250, h: 65, w: 120, jh: 10, jv: 10, n: 1 }, 'Облицювальна цегла', 'Facing brick'),
  M('brick', 'g1', 'mas', .77, 5, 11, 'pc', { l: 250, h: 65, w: 120, jh: 10, jv: 10, n: 3 }, 'Цегла', 'Brick'),
  M('aac', 'g1', 'mas', .14, 5, 3300, 'm3', { l: 600, h: 200, w: 300, jh: 3, jv: 3, n: 1 }, 'Газобетонний блок', 'Aerated concrete block'),
  M('ceramic', 'g1', 'mas', .25, 5, 3600, 'm3', { l: 373, h: 238, w: 250, jh: 12, jv: 0, n: 1 }, 'Керамічний блок', 'Clay block'),
  M('cblock', 'g1', 'mas', 1.13, 5, 2400, 'm3', { l: 390, h: 188, w: 190, jh: 10, jv: 10, n: 1 }, 'Бетонний блок', 'Concrete block'),
  M('sandlime', 'g1', 'mas', .99, 5, 3000, 'm3', { l: 248, h: 248, w: 175, jh: 2, jv: 0, n: 1 }, 'Силікатний блок', 'Sand-lime block'),
  M('concrete', 'g1', 'rc', 2.3, 3, 3400, 'm3', { t: 200, bar: 100 }, 'Бетон', 'Concrete'),
  M('timber', 'g1', 'frame', .13, 10, 14000, 'm3', { t: 145, b: 45, s: 600 }, 'Брус каркаса', 'Frame timber'),
  M('wool', 'g2', 'ins', .036, 5, 4000, 'm3', { t: 100 }, 'Мінвата', 'Mineral wool'),
  M('eps', 'g2', 'ins', .036, 5, 2600, 'm3', { t: 100 }, 'Пінополістирол', 'EPS foam'),
  M('gap', 'g2', 'gap', null, 0, 0, '', { t: 40 }, 'Повітряний прошарок', 'Air gap'),
  M('osb', 'g3', 'sheet', .13, 10, 240, 'm2', { t: 9, sw: 1250, sh: 2500 }, 'Плита ОСП', 'OSB board'),
  M('board', 'g3', 'sheet', .21, 10, 130, 'm2', { t: 12.5, sw: 1200, sh: 2500 }, 'Гіпсокартон', 'Plasterboard'),
  M('panel', 'g3', 'sheet', .35, 10, 800, 'm2', { t: 10, sw: 600, sh: 1200 }, 'Фасадна панель', 'Facade panel'),
  M('render', 'g4', 'coat', 1, 10, 12, 'kg', { t: 20, kg: 1.6 }, 'Фасадна штукатурка', 'External render'),
  M('plaster', 'g4', 'coat', .4, 10, 13, 'kg', { t: 15, kg: .9 }, 'Гіпсова штукатурка', 'Gypsum plaster'),
  // те, що додає розрахунок
  M('mortar', '', '', null, 10, 2800, 'm3', {}, 'Розчин', 'Mortar'),
  M('glue', '', '', null, 10, 8, 'kg', {}, 'Клей для кладки', 'Thin-joint adhesive'),
  M('rebar', '', '', null, 5, 38, 'kg', {}, 'Арматура', 'Rebar'),
  M('ties', '', '', null, 5, 6, 'pc', {}, 'Гнучкі зв’язки', 'Wall ties'),
  M('mesh', '', '', null, 10, 60, 'm2', {}, 'Кладкова сітка', 'Bed joint mesh'),
  M('closers', '', '', null, 5, 70, 'm', {}, 'Утеплення прорізів', 'Cavity closers'),
  M('lintels', '', '', null, 0, 320, 'pc', {}, 'Перемички', 'Lintels'),
  M('window', '', '', null, 0, 6500, 'm2', {}, 'Вікно', 'Window'),
  M('door', '', '', null, 0, 7000, 'm2', {}, 'Двері', 'Door'),
  M('screed', '', '', null, 10, 5, 'kg', {}, 'Стяжка підлоги, суха суміш', 'Floor screed, dry mix'),
  M('floorc', '', '', null, 10, 600, 'm2', {}, 'Покриття підлоги', 'Floor covering'),
  M('skirt', '', '', null, 10, 90, 'm', {}, 'Плінтус', 'Skirting'),
  M('wpaint', '', '', null, 10, 180, 'l', {}, 'Фарба для стін', 'Wall paint'),
  M('cpaint', '', '', null, 10, 160, 'l', {}, 'Фарба для стелі', 'Ceiling paint')
];
const spec = code => { const m = materials.find(m => m.code === code); return { type: m.type, mat: code, ...m.spec }; };
const L = (code, change) => ({ ...spec(code), ...change });
// code, назви, додаткове (ties, closers, mesh, bear, lw), шари від зовнішнього до внутрішнього
const W = (code, uk, en, x, layers) => ({ id: code, uk, en, x: { ties: 0, closers: 0, mesh: 0, bear: 200, lw: 120, ...x }, layers: layers.map((l, i) => ({ id: `${code}-${i}`, ...l })) });
const walls = [
  W('etics2', 'Газоблок з утепленням', 'Aerated block, insulated', {}, [L('render', { t: 5 }), L('wool'), L('aac'), L('plaster')]),
  W('blockFacing', 'Газоблок з облицюванням', 'Aerated block with facing brick', { ties: 5 }, [L('facing'), L('gap'), L('wool'), L('aac'), L('plaster')]),
  W('etics', 'Керамоблок з утепленням', 'Clay block, insulated', {}, [L('render', { t: 5 }), L('wool', { t: 150 }), L('ceramic'), L('plaster')]),
  W('solidIns', 'Цегла з утепленням', 'Brick, insulated', { mesh: 375 }, [L('render', { t: 5 }), L('wool', { t: 150 }), L('brick'), L('plaster')]),
  W('timber', 'Дерев’яний каркас', 'Timber frame', { bear: 0, lw: 0 }, [L('render', { t: 5 }), L('wool', { t: 80 }), L('osb'), L('timber'), L('board')]),
  W('partition', 'Перегородка', 'Partition', { bear: 0, lw: 0 }, [L('board'), L('timber', { t: 70 }), L('board')])
];
const CATALOG = { materials, walls };
if (typeof module !== 'undefined') module.exports = CATALOG;
