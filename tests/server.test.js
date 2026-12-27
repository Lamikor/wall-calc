// Сервер цілком: база в пам'яті, справжні HTTP-запити
const test = require('node:test'), a = require('node:assert/strict'), { Database } = require('../server/db.js'), { createApp } = require('../server/app.js');
const db = new Database(':memory:'), app = createApp(db); let base;
test.before(() => new Promise(ok => app.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${app.address().port}`; ok(); }))); test.after(() => { app.close(); db.close(); });
class Browser {
  cookie = '';
  async ask(method, path, body, headers = {}) {
    const r = await fetch(base + '/api/' + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), Cookie: this.cookie, ...headers }, body: body && JSON.stringify(body) }), set = r.headers.get('set-cookie'); if (set) { this.set = set; this.cookie = set.split(';')[0]; }
    return [r.status, await r.json()];
  }
}
const guest = new Browser(), ann = new Browser(), bob = new Browser(), data = { walls: [], opens: [], floors: [{ id: 'f1', n: 1 }] }, pass = 'test-pass-1';

test('реєстрація, вхід, вихід', async () => {
  a.deepEqual(await ann.ask('POST', 'register', { email: 'Ann@test.ua', password: pass }), [200, { user: { email: 'ann@test.ua' } }]); a.match(ann.set, /HttpOnly; SameSite=Lax/);
  a.equal((await bob.ask('POST', 'register', { email: 'ann@test.ua', password: pass }))[0], 409); a.equal((await bob.ask('POST', 'register', { email: 'bob@test.ua', password: pass }))[0], 200);
  a.equal((await guest.ask('POST', 'login', { email: 'ann@test.ua', password: 'wrong-pass' }))[0], 401); a.equal((await guest.ask('POST', 'register', { email: 'x', password: 'short' }))[0], 400);
  const x = new Browser(); a.equal((await x.ask('POST', 'login', { email: 'bob@test.ua', password: pass }))[0], 200); const old = x.cookie; await x.ask('POST', 'logout', {}); x.cookie = old; a.deepEqual(await x.ask('GET', 'me'), [200, { user: null }]);
});
test('у базі лише три таблиці', () => a.deepEqual(db.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map(r => r.name), ['projects', 'sessions', 'users']));
test('у базі немає паролів і ключів сесій', () => { const u = db.users.byEmail('ann@test.ua'); a.ok(!JSON.stringify(u).includes(pass)); a.equal(u.pass_hash.length, 128); a.equal(db.users.bySession(ann.cookie.slice(4)), undefined); });
test('проєкти: зберегти, відкрити, змінити, видалити', async () => {
  a.equal((await guest.ask('GET', 'projects'))[0], 401); const [, { id }] = await ann.ask('POST', 'projects', { name: 'Дім', data }); a.deepEqual((await ann.ask('GET', 'projects/' + id))[1], { id, name: 'Дім', data });
  a.equal((await ann.ask('PUT', 'projects/' + id, { name: 'Дача', data }))[0], 200); a.equal((await ann.ask('GET', 'projects'))[1].projects[0].name, 'Дача');
  for (const [m, b] of [['GET'], ['PUT', { name: 'x', data }], ['DELETE']]) a.equal((await bob.ask(m, 'projects/' + id, b))[0], 404, 'чужий проєкт: ' + m);
  a.equal((await ann.ask('POST', 'projects', { name: 'x', data: { walls: 1 } }))[0], 400); a.equal((await ann.ask('DELETE', 'projects/' + id))[0], 200); a.equal((await ann.ask('GET', 'projects'))[1].projects.length, 0);
});
test('захист: інший сайт, чужі файли, підбір пароля', async () => {
  a.equal((await ann.ask('POST', 'projects', { name: 'x', data }, { Origin: 'https://evil.test' }))[0], 403); a.equal((await fetch(base + '/..%2fserver%2fdb.js')).status, 404); a.equal((await fetch(base + '/')).status, 200);
  let last; for (let i = 0; i < 12; i++) [last] = await guest.ask('POST', 'login', { email: 'ann@test.ua', password: 'wrong-pass' }); a.equal(last, 429);
});
