// Файл Excel: формули в аркушах мають дати ті самі числа, що й калькулятор
const test = require('node:test'), a = require('node:assert/strict'), ExcelJS = require('../client/lib/exceljs.min.js'), Excel = require('../client/js/excel.js'), C = require('../client/js/calc.js'), SEED = require('../client/js/catalog.js'), { TEXT } = require('../client/js/i18n.js');
const t = k => SEED.materials.find(m => m.code === k)?.uk || TEXT.uk[k] || k, main = { ...SEED.walls[0], id: 'etics2' }, inner = { ...SEED.walls.at(-1), id: 'partition' };
test('книга відкривається, підсумок збігається', async () => {
  const floors = [{ name: '1 поверх', n: 2, walls: [{ l: 10, h: 2.7, q: 2, a: 0, b: -2, m: main }, { l: 5, h: 2.7, q: 1, a: 0, b: 0, m: inner }], opens: [{ w: 1.2, h: 1.2, q: 3, door: false, m: main }, { w: .9, h: 2.1, q: 1, door: true, m: inner }] }];
  const bytes = await Excel.build({ lang: 'uk', t, types: [main, inner].map(m => ({ name: m.uk, m })), floors, waste: () => 5, pack: () => 0, rooms: [], fin: [], price: () => 10, cont: 5, vat: 20, cur: 'UAH', info: '' });
  const book = new ExcelJS.Workbook(); await book.xlsx.load(bytes); let formulas = 0; const seen = new Set(); book.eachSheet(s => s.eachRow(r => r.eachCell(c => { if (c.formula) { formulas++; a.ok(!/NaN|undefined/.test(c.formula) && !Number.isNaN(c.result) && !c.result?.error, c.formula); } if (typeof c.result === 'number') seen.add(+c.result.toFixed(4)); }))); a.ok(formulas > 50);
  const parts = [main, inner].map(m => ({ layers: m.layers, x: m.x, walls: floors[0].walls.filter(w => w.m === m).map(w => ({ ...w, q: w.q * 2 })), opens: floors[0].opens.filter(w => w.m === m).map(w => ({ ...w, q: w.q * 2 })) })), r = C.calcProject(parts);
  for (const x of r.rows) a.ok(seen.has(+x.qty.toFixed(4)), `${x.mat} ${x.dim}: ${x.qty}`);
});
