// План, намальований tools/draw-sample.py: усі розміри, назви кімнат і прорізи відомі наперед
const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), zlib = require('node:zlib'), path = require('node:path'), Reader = require('../client/js/reader.js');
const raw = zlib.inflateSync(fs.readFileSync(path.join(__dirname, 'sample.bin'))), end = raw.indexOf(10), [w, h] = raw.subarray(0, end).toString().split(' ').map(Number), data = new Uint8ClampedArray(w * h * 4); for (let p = 0; p < w * h; p++) { data.fill(raw[end + 1 + p], p * 4, p * 4 + 3); data[p * 4 + 3] = 255; }
Reader.learn(require('../client/js/glyphs.js')); const got = Reader.read({ width: w, height: h, data }, {});
const near = (x, y, tol) => a.ok(Math.abs(x - y) <= tol, `${x}, а має бути ${y}`);
test('прочитано всі 15 розмірів', () => a.deepEqual(got.info.numbers.map(Number).sort((x, y) => x - y), [600, 1000, 1200, 1400, 1500, 1500, 1500, 1900, 2100, 2500, 3100, 4200, 5500, 8000, 10000]));
test('прочитано назви кімнат', () => a.deepEqual(got.rooms.map(r => r[0]), ['Вітальня', 'Кухня', 'Спальня', 'Коридор', 'Санвузол']));
test('будинок 10 × 8 м, стіни 0,4 м, 4 вікна, 5 дверей', () => { a.deepEqual(got.outline, [[0, 0], [10, 0], [10, 8], [0, 8]]); near(got.info.thick, .4, .02); a.equal(got.windows.length, 4); a.equal(got.doors.length, 5); });
test('ширина вікон і дверей з точністю 3 см', () => { const w = l => l.map(o => o[2]).sort(); [.6, 1.5, 1.5, 1.5].forEach((v, i) => near(w(got.windows)[i], v, .03)); [.8, .9, .9, .9, 1].forEach((v, i) => near(w(got.doors)[i], v, .03)); });
