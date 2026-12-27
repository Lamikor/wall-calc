// Перевірка того, що надіслав браузер. Повертає чисті дані або кидає помилку input
const bad = () => { throw { status: 400, code: 'input' }; };
const text = (v, max) => typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : bad();

const account = b => ({
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) ? text(b.email, 120).toLowerCase() : bad(),
  password: typeof b.password === 'string' && b.password.length >= 8 && b.password.length <= 100 ? b.password : bad()
});
const project = b => ({
  name: text(b.name, 60),
  data: b.data && typeof b.data === 'object' && ['walls', 'opens', 'floors'].every(k => Array.isArray(b.data[k])) ? b.data : bad()
});
module.exports = { account, project };
