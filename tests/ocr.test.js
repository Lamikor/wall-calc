// Розпізнавання плану: намальований план із відомими розмірами (tests/plan.bin) читається без допомоги людини
const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), zlib = require('node:zlib'), path = require('node:path');
const Floor = require('../client/js/floor.js'), Scan = require('../client/js/scan.js'), Reader = require('../client/js/reader.js');
const near = (x, y, tol, m) => a.ok(Math.abs(x - y) <= tol, `${m}: ${x}, а має бути ${y}`);

// plan.bin: перший рядок JSON з розмірами картинки й правильною відповіддю, далі яскравість кожної точки
const raw = zlib.inflateSync(fs.readFileSync(path.join(__dirname, 'plan.bin'))), end = raw.indexOf(10), { w, h, truth } = JSON.parse(raw.subarray(0, end)), data = new Uint8ClampedArray(w * h * 4);
for (let p = 0; p < w * h; p++) { data.fill(raw[end + 1 + p], p * 4, p * 4 + 3); data[p * 4 + 3] = 255; }
let n = 0; const wall = thin => ({ r: { id: 'r' + ++n, l: 1, h: 2.7, q: 1, t: thin ? 'p' : '' }, m: {}, T: thin ? .12 : .5, h: 2.7, inner: thin });
Reader.learn(require(process.env.GLYPHS || '../client/js/glyphs.js'));
const got = Reader.read({ width: w, height: h, data }, {}), right = Scan.build({ plan: true, dims: 'written', ...truth }, wall), read = Scan.build(got, wall);

test('масштаб узято з розмірних ліній, габарити правильні', () => { a.equal(got.info.how, 'dims'); near(read.w, right.w, .05, 'ширина'); near(read.d, right.d, .05, 'глибина'); });
test('кількість стін, прорізів і кімнат правильна', () => a.deepEqual([read.hs.length, read.us.length, Floor.rooms(read.hs).length], [right.hs.length, right.us.length, Floor.rooms(right.hs).length]));
test('назви кімнат прочитано', () => a.deepEqual(got.rooms.map(r => r[0]).filter(Boolean), truth.rooms.map(r => r[0])));
test('вікна й двері стоять на своїх місцях', () => { const flat = l => l.map(([x, y, w]) => [x, y, w]).sort((p, q) => p[0] + p[1] * .7 - q[0] - q[1] * .7).flat(); for (const k of ['windows', 'doors']) { a.equal(got[k].length, truth[k].length); flat(got[k]).forEach((v, i) => near(v, flat(truth[k])[i], .15, k)); } });
