// Паролі, сесії та захист від підбору
const crypto = require('node:crypto'), { promisify } = require('node:util'), scrypt = promisify(crypto.scrypt);
const DAY = 864e5, sha = s => crypto.createHash('sha256').update(s).digest('hex');

class Auth {
  static LIFE = 30 * DAY; static TRIES = 10; static WINDOW = 10 * 60e3;
  constructor(users) { this.users = users; this.tries = new Map(); }
  async hash(password, salt = crypto.randomBytes(16).toString('hex')) { return { salt, hash: (await scrypt(password, salt, 64)).toString('hex') }; }
  // не більше TRIES спроб за WINDOW з однієї адреси
  allow(ip) {
    const now = Date.now(), t = this.tries.get(ip); if (this.tries.size > 5000) for (const [k, v] of this.tries) if (v.until < now) this.tries.delete(k);
    if (!t || t.until < now) { this.tries.set(ip, { n: 1, until: now + Auth.WINDOW }); return true; } return ++t.n <= Auth.TRIES;
  }
  async register(email, password) {
    if (this.users.byEmail(email)) return null; const { hash, salt } = await this.hash(password);
    if (this.users.byEmail(email)) return null; return this.open(this.users.add({ email, hash, salt }));
  }
  async login(email, password) {
    const u = this.users.byEmail(email), { hash } = await this.hash(password, u?.salt || 'немає');      // без користувача рахуємо так само довго
    return u && crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(u.pass_hash, 'hex')) ? this.open(u.id) : null;
  }
  open(userId) { const token = crypto.randomBytes(32).toString('hex'); this.users.openSession(sha(token), userId, Date.now() + Auth.LIFE); return token; }
  user(token) { return token ? this.users.bySession(sha(token)) || null : null; }
  close(token) { if (token) this.users.closeSession(sha(token)); }
}
module.exports = { Auth };
