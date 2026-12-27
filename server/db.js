// Робота з базою SQLite. Кожен клас відповідає за свої таблиці, усі запити з параметрами
const { DatabaseSync } = require('node:sqlite'), fs = require('node:fs'), path = require('node:path');

class Users {
  constructor(db) { this.db = db; }
  byEmail(email) { return this.db.prepare('SELECT * FROM users WHERE email = ?').get(email); }
  add({ email, hash, salt }) { return Number(this.db.prepare('INSERT INTO users (email, pass_hash, salt) VALUES (?, ?, ?)').run(email, hash, salt).lastInsertRowid); }
  openSession(tokenHash, userId, expires) { this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now()); this.db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(tokenHash, userId, expires); }
  bySession(tokenHash) { return this.db.prepare('SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').get(tokenHash, Date.now()); }
  closeSession(tokenHash) { this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash); }
}

// Кожен запит містить user_id, тому чужий проєкт не можна ні прочитати, ні змінити
class Projects {
  constructor(db) { this.db = db; }
  list(user) { return this.db.prepare('SELECT id, name, updated_at AS updated FROM projects WHERE user_id = ? ORDER BY updated_at DESC, id DESC').all(user); }
  get(user, id) { const p = this.db.prepare('SELECT id, name, data FROM projects WHERE id = ? AND user_id = ?').get(id, user); return p && { ...p, data: JSON.parse(p.data) }; }
  add(user, name, data) { return Number(this.db.prepare('INSERT INTO projects (user_id, name, data, updated_at) VALUES (?, ?, ?, ?)').run(user, name, JSON.stringify(data), Date.now()).lastInsertRowid); }
  update(user, id, name, data) { return this.db.prepare('UPDATE projects SET name = ?, data = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(name, JSON.stringify(data), Date.now(), id, user).changes > 0; }
  remove(user, id) { return this.db.prepare('DELETE FROM projects WHERE id = ? AND user_id = ?').run(id, user).changes > 0; }
}

class Database {
  constructor(file) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file); this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;'); this.db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    this.users = new Users(this.db); this.projects = new Projects(this.db);
  }
  close() { this.db.close(); }
}
module.exports = { Database };
