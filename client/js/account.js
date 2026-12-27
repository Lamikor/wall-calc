// Сторінки поза калькулятором: вхід з реєстрацією та мої проєкти. Адреса: #login, #projects
class Account {
  // app: те, що дає калькулятор (див. кінець app.js)
  constructor(api, app) { this.api = api; this.app = app; this.user = null; this.mode = 'login'; this.sure = ''; }

  route() { const r = location.hash.slice(1); return r === 'projects' && this.user || r === 'login' && !this.user ? r : ''; }
  nav() {
    const { t, esc } = this.app, at = this.route(), link = (r, k) => `<a href="#${r}" ${at === r ? 'aria-current="page"' : ''}>${t(k)}</a>`;
    return this.user ? `${link('projects', 'projects')}<button data-acc="logout" title="${esc(this.user.email)}">${t('logout')}</button>` : link('login', 'login');
  }
  // показує потрібну сторінку або повертає калькулятор
  async show() {
    const at = this.route(), page = document.getElementById('page'), { t } = this.app;
    page.hidden = !at; document.getElementById('calc').hidden = !!at; this.app.head(); if (!at) return this.app.redraw();
    const html = await this[at]().catch(e => `<p class="err">${this.fault(e)}</p>`);
    if (at === this.route()) page.innerHTML = `<p><a href="#calc">${t('back')}</a></p>${html}`;
  }
  fault(e) { if (!e?.code) console.error(e); return this.app.t('e_' + (e?.code || 'server')); }
  say(e) { const p = document.querySelector('#page .err'); if (p) p.textContent = this.fault(e); }
  go(hash) { if (location.hash === hash) this.show(); else location.hash = hash; }

  async login() {
    const { t } = this.app, more = this.mode === 'register';
    return `<h2>${t(more ? 'register' : 'login')}</h2>${this.api.demo ? `<p>${t('demoTip')}</p>` : ''}<form class="form" data-form>
<label>${t('email')}<input name="email" type="email" maxlength="120" required autocomplete="email"></label>
<label>${t('password')}<input name="password" type="password" minlength="8" maxlength="100" required autocomplete="${more ? 'new-password' : 'current-password'}"></label><p class="err" role="alert"></p>
<div class="row"><button class="main">${t(more ? 'register' : 'login')}</button><button type="button" data-acc="mode">${t(more ? 'toLogin' : 'toRegister')}</button></div></form>`;
  }
  async projects() {
    const { t, esc, lang } = this.app, { projects } = await this.api.projects();
    const row = p => { const ask = this.sure === String(p.id), word = t(ask ? 'svSure' : 'svDel'); return `<li><span><b>${esc(p.name)}</b><small>${t('changedAt')}: ${new Date(p.updated).toLocaleString(lang(), { dateStyle: 'medium', timeStyle: 'short' })}</small></span><span class="row"><button data-acc="open" data-v="${p.id}">${t('svOpen')}</button><button data-acc="remove" data-v="${p.id}" ${ask ? 'class="main"' : ''} aria-label="${word}: ${esc(p.name)}">${word}</button></span></li>`; };
    return `<h2>${t('projects')}</h2><p class="err" role="alert"></p>${projects.length ? `<ul class="shelf">${projects.map(row).join('')}</ul>` : `<p>${t('noProjects')}</p>`}<div class="row go"><button class="main" data-acc="fresh">${t('newProject')}</button></div>`;
  }

  actions = {
    mode: () => { this.mode = this.mode === 'login' ? 'register' : 'login'; this.show(); },
    logout: async () => { await this.api.logout(); this.user = null; this.app.fresh(); this.go('#calc'); },
    fresh: () => { this.app.fresh(); this.go('#calc'); },
    open: async id => { this.app.load(await this.api.project(id)); this.go('#calc'); },
    remove: async id => {                                                               // перше натискання питає, друге видаляє
      if (this.sure !== id) { this.sure = id; return this.show(); }
      this.sure = ''; await this.api.deleteProject(id); this.app.removed(+id); this.show();
    }
  };
  async enter(form) {
    const { email, password } = Object.fromEntries(new FormData(form));
    this.user = (await this.api[this.mode](email, password)).user; this.go('#calc');
  }
  async start() {
    const guard = async work => { try { await work(); } catch (e) { this.say(e); } };
    document.addEventListener('click', e => { const b = e.target.closest('[data-acc]'); if (b) guard(() => this.actions[b.dataset.acc](b.dataset.v)); });
    document.addEventListener('submit', e => { e.preventDefault(); guard(() => this.enter(e.target)); });
    addEventListener('hashchange', () => { this.sure = ''; this.show(); scrollTo(0, 0); });
    try { this.user = (await this.api.me()).user; } catch (e) { this.fault(e); }
    if (this.route()) this.show(); else this.app.head();
  }
}
