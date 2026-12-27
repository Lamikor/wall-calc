// Доступ до даних. Два класи з однаковими методами: ServerApi звертається до сервера,
// DemoApi замінює сервер у демонстрації без нього (усе лишається в браузері).

class ServerApi {
  demo = false;
  async ask(method, path, body) {
    let r;
    try { r = await fetch('/api/' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
    catch { throw { code: 'server' }; }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: data.error || 'server' };
    return data;
  }
  me() { return this.ask('GET', 'me'); }
  login(email, password) { return this.ask('POST', 'login', { email, password }); }
  register(email, password) { return this.ask('POST', 'register', { email, password }); }
  logout() { return this.ask('POST', 'logout', {}); }
  projects() { return this.ask('GET', 'projects'); }
  project(id) { return this.ask('GET', 'projects/' + id); }
  saveProject(p) { return p.id ? this.ask('PUT', 'projects/' + p.id, p) : this.ask('POST', 'projects', p); }
  deleteProject(id) { return this.ask('DELETE', 'projects/' + id); }
}

class DemoApi {
  static KEY = 'wallcalc-demo-users';
  demo = true;
  constructor() {
    try { this.db = JSON.parse(localStorage.getItem(DemoApi.KEY)); } catch { }
    this.db ||= { next: 1, email: '', users: [], projects: [] };
  }
  keep() { try { localStorage.setItem(DemoApi.KEY, JSON.stringify(this.db)); } catch { } }
  // пароль не зберігається, лише хеш
  async hash(password, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 200000 }, key, 256);
    return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
  }
  need() { if (!this.db.email) throw { code: 'auth' }; }
  mine() { this.need(); return this.db.projects.filter(p => p.email === this.db.email); }
  enter(email) { this.db.email = email; this.keep(); return this.me(); }
  async me() { return { user: this.db.email ? { email: this.db.email } : null }; }
  async register(email, password) {
    email = email.trim().toLowerCase(); if (password.length < 8) throw { code: 'input' }; if (this.db.users.some(u => u.email === email)) throw { code: 'taken' };
    const salt = crypto.randomUUID(); this.db.users.push({ email, salt, hash: await this.hash(password, salt) }); return this.enter(email);
  }
  async login(email, password) {
    email = email.trim().toLowerCase(); const u = this.db.users.find(u => u.email === email);
    if (!u || u.hash !== await this.hash(password, u.salt)) throw { code: 'login' }; return this.enter(email);
  }
  async logout() { return this.enter(''); }
  async projects() { return { projects: this.mine().map(({ data, email, ...p }) => p).sort((a, b) => b.updated - a.updated) }; }
  async project(id) { const p = this.mine().find(p => p.id === +id); if (!p) throw { code: 'input' }; return structuredClone(p); }
  async saveProject({ id, name, data }) {
    let p = this.mine().find(p => p.id === id); if (!p) this.db.projects.push(p = { id: this.db.next++, email: this.db.email });
    Object.assign(p, { name, data: structuredClone(data), updated: Date.now() }); this.keep(); return { id: p.id };
  }
  async deleteProject(id) { this.need(); this.db.projects = this.db.projects.filter(p => p.id !== +id || p.email !== this.db.email); this.keep(); return {}; }
}
