// Ціни з CSV: різні роздільники, кодування, одиниці та порядок розмірів
const test = require('node:test'), a = require('node:assert/strict'), { PriceFile } = require('../client/js/prices.js'), { materials } = require('../client/js/catalog.js');
const file = s => new PriceFile(new TextEncoder().encode(s)), L = (mat, dim, unit) => ({ mat, dim, unit }), prices = (s, lines) => file(s).match(lines, materials).map(f => f.price ?? null);
const block = L('aac', '600×300×200', 'pc'), wool = L('wool', '100', 'm2'), render = L('render', '5', 'kg'), facing = L('facing', '250×120×65', 'pc'), brick = L('brick', '250×120×65', 'pc'), glue = L('glue', '', 'kg');

test('ціна за ту саму одиницю', () => a.deepEqual(prices('Назва;Розмір;Од.;Ціна\nЦегла;250×120×65;шт;12,50\nФасадна штукатурка;5;кг;14', [brick, render]), [12.5, 14]));
test('ціна за м³ переводиться на блок і на м² утеплювача', () => a.deepEqual(prices('Назва,Од.,Ціна\nГазобетонний блок D400 200x300x600,м³,"3 500,00"\nМінвата,м3,4200', [block, wool]), [126, 420]));
test('назви з прайсу: розмір і зайві слова в назві', () => a.deepEqual(prices('Товар\tОд. виміру\tЦіна, грн\nГазобетонний блок AEROC D400 600x200x300\tшт\t130 грн\nМінвата фасадна 100 мм\tм2\t410', [block, wool]), [130, 410]));
test('інший розмір не підставляється', () => a.deepEqual(prices('Назва;Од.;Ціна\nГазобетонний блок 600x200x250;шт;110\nМінвата 150 мм;м2;600', [block, wool]), [null, null]));
test('облицювальна цегла не плутається зі звичайною', () => a.deepEqual(prices('Назва;Од.;Ціна\nОблицювальна цегла;шт;25\nЦегла;шт;11', [facing, brick]), [25, 11]));
test('чого немає у файлі, те без ціни', () => a.deepEqual(prices('Назва;Од.;Ціна\nЦегла;шт;11', [glue]), [null]));
test('кодування Windows-1251', () => { const s = 'Назва;Од.;Ціна\r\nЦегла;шт;11', bytes = Uint8Array.from(s, c => { const n = c.charCodeAt(0); return n < 128 ? n : n - 0x410 + 0xC0; }); /* і, ї, є тут немає */ a.equal(PriceFile.text(bytes.map((b, i) => s[i] === 'і' ? 0xB3 : b)), s); });
test('список для заповнення читається назад', () => { const f = new PriceFile(PriceFile.template(['Матеріал', 'Розмір, мм', 'Од.', 'Ціна без ПДВ'], [['Цегла', '250×120×65', 'шт', '11,5'], ['Клей для кладки', '', 'кг', '9']])); a.deepEqual(f.match([brick, glue], materials).map(x => x.price), [11.5, 9]); });
test('числа', () => { for (const [s, v] of [['1 234,50 грн', 1234.5], ['1.234,50', 1234.5], ['1,234.50', 1234.5], ['99', 99], ['12.', 12], ['', 0]]) a.equal(PriceFile.number(s), v, s); });
test('файл без потрібних стовпців відхиляється', () => a.throws(() => file('привіт;світ\n1;2'), { code: 'csvBad' }));
