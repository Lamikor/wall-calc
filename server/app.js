// HTTP-сервер: статичні файли з client/ та REST API. Рахувати можна без входу, вхід потрібен для проєктів
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), check = require('./validate.js'), { Auth } = require('./auth.js');
const CLIENT = path.join(__dirname, '..', 'client'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }, LIMIT = 1e6;
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'" };
const fail = (status, code) => { throw { status, code }; };

function createApp(db, { secure = false } = {}) {
  const auth = new Auth(db.users), session = (token, age = Auth.LIFE / 1000) => ({ 'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${secure ? '; Secure' : ''}` });
  const person = ({ email }) => ({ email }), enter = token => [{ user: person(auth.user(token)) }, session(token)];
  // шлях, чи потрібен вхід, дія({ body, id, user, token }) => дані або [дані, заголовки]
  const ROUTES = {
    'GET me': [false, ({ user }) => ({ user: user && person(user) })],
    'POST register': [false, async ({ body }) => { const a = check.account(body), token = await auth.register(a.email, a.password); if (!token) fail(409, 'taken'); return enter(token); }],
    'POST login': [false, async ({ body }) => { const a = check.account(body), token = await auth.login(a.email, a.password); if (!token) fail(401, 'login'); return enter(token); }],
    'POST logout': [false, ({ token }) => { auth.close(token); return [{}, session('', 0)]; }],
    'GET projects': [true, ({ user }) => ({ projects: db.projects.list(user.id) })],
    'GET projects/:id': [true, ({ user, id }) => db.projects.get(user.id, id) || fail(404, 'input')],
    'POST projects': [true, ({ user, body }) => { const p = check.project(body); return { id: db.projects.add(user.id, p.name, p.data) }; }],
    'PUT projects/:id': [true, ({ user, id, body }) => { const p = check.project(body); if (!db.projects.update(user.id, id, p.name, p.data)) fail(404, 'input'); return { id }; }],
    'DELETE projects/:id': [true, ({ user, id }) => db.projects.remove(user.id, id) ? {} : fail(404, 'input')]
  };
  async function read(req) {
    if (!(req.headers['content-type'] || '').startsWith('application/json')) fail(415, 'input'); const parts = []; let size = 0;
    for await (const part of req) { if ((size += part.length) > LIMIT) fail(413, 'input'); parts.push(part); }
    try { const body = JSON.parse(Buffer.concat(parts)); return body && typeof body === 'object' ? body : fail(400, 'input'); } catch { fail(400, 'input'); }
  }
  async function api(req, url) {
    const [name, num, ...more] = url.pathname.slice(5).split('/'), found = !more.length && (num === undefined || /^\d{1,12}$/.test(num)) && ROUTES[`${req.method} ${name}${num === undefined ? '' : '/:id'}`]; if (!found) fail(404, 'input');
    if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) fail(403, 'auth');      // запит з іншого сайту
    if (['login', 'register'].includes(name) && !auth.allow(req.socket.remoteAddress)) fail(429, 'many');
    const token = /(?:^|;\s*)sid=([0-9a-f]{64})/.exec(req.headers.cookie || '')?.[1], user = auth.user(token), [needUser, act] = found;
    if (needUser && !user) fail(401, 'auth');
    const r = await act({ body: ['POST', 'PUT'].includes(req.method) ? await read(req) : null, id: num && +num, user, token }); return Array.isArray(r) ? r : [r, {}];
  }
  function file(url, res) {
    let name; try { name = decodeURIComponent(url.pathname); } catch { name = ''; } const at = path.join(CLIENT, name === '/' ? 'index.html' : name);
    if (!at.startsWith(CLIENT + path.sep) || !TYPES[path.extname(at)] || !fs.existsSync(at)) { res.writeHead(404, HEADERS); return res.end(); }
    res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(at)] + '; charset=utf-8', 'Cache-Control': 'no-cache' }); fs.createReadStream(at).pipe(res);
  }
  return http.createServer(async (req, res) => {
    const send = (status, data, more = {}) => { res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...more }); res.end(JSON.stringify(data)); };
    try {
      const url = new URL(req.url, 'http://x'); if (!url.pathname.startsWith('/api/')) return file(url, res);
      const [data, more] = await api(req, url); send(200, data, more);
    } catch (e) { if (!e.code || !e.status) console.error(e); send(e.status || 500, { error: e.status ? e.code : 'server' }); }
  });
}
module.exports = { createApp };
