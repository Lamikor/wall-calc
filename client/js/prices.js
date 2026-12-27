// Ціни з файлу CSV: прочитати таблицю, знайти стовпці, підібрати рядок файлу до кожного рядка замовлення
class PriceFile {
  static COLUMNS = { name: /назв|найм|матер|товар|наимен|name|material/i, size: /розм|разм|size/i, unit: /^од|^ед|unit/i, price: /цін|цен|вартіст|price/i };
  static UNITS = { pc: /^(шт|pc|piece)/, m3: /^(м3|m3|куб)/, m2: /^(м2|m2|кв)/, m: /^(м|m|пог\.?\s*м|м\.?\s*п\.?)$/, kg: /^(кг|kg)/, l: /^(л|l|літр|liter|litre)/ };

  // байти файлу → текст: UTF-8, а якщо не вийшло, то Windows-1251, у якій зберігає Excel
  static text(bytes) { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1251').decode(bytes); } }

  // текст → таблиця. Роздільник той, що найчастіше трапляється на початку файлу. У лапках він не рахується
  static table(text) {
    const start = text.slice(0, 3000).replace(/"[^"]*"/g, ''), split = [';', '\t', ','].map(c => [start.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
    const rows = [[]]; let cell = '', quoted = false; text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
      else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
      else if (c === split || c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; if (c === '\n') rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows.at(-1).push(cell.trim()); return rows.filter(r => r.some(Boolean));
  }

  // "1 234,50 грн" → 1234.5
  static number(s) {
    let v = String(s).replace(/[^\d.,]/g, '').replace(/[.,]+$/, ''); const last = Math.max(v.lastIndexOf(','), v.lastIndexOf('.'));
    if (last >= 0) v = v.slice(0, last).replace(/[.,]/g, '') + '.' + v.slice(last + 1); return parseFloat(v) || 0;
  }
  static unit(s) { const u = s.toLowerCase().replace('²', '2').replace('³', '3').trim(); return Object.keys(PriceFile.UNITS).find(k => PriceFile.UNITS[k].test(u)) || ''; }
  // розміри як набір чисел: 600×300×200 і 200x300x600 вважаються однаковими
  static size(s) { return (s.replace(/,/g, '.').match(/\d+(\.\d+)?/g) || []).map(Number).sort((a, b) => a - b).join('×'); }
  static words(s) { return s.toLowerCase().replace(/[’'`]/g, '').split(/[^a-zа-яіїєґ]+/).filter(w => w.length > 2 && w !== 'для').map(w => w.slice(0, 5)); }

  constructor(bytes) {
    const rows = PriceFile.table(PriceFile.text(bytes)), C = PriceFile.COLUMNS, head = rows.slice(0, 15).findIndex(r => [C.name, C.price].every(re => r.some(c => re.test(c))));
    if (head < 0) throw { code: 'csvBad' };
    const at = {}; for (const k in C) at[k] = rows[head].findIndex((c, i) => C[k].test(c) && !Object.values(at).includes(i));
    this.rows = rows.slice(head + 1).map(r => {
      const name = r[at.name] || '', inName = name.match(/\d+([.,]\d+)?(\s*[×xх*]\s*\d+([.,]\d+)?)+|\d+([.,]\d+)?(?=\s*(мм|mm))/i)?.[0] || '';
      return { name, words: PriceFile.words(name), size: PriceFile.size(r[at.size] || inName), unit: PriceFile.unit(r[at.unit] || ''), price: PriceFile.number(r[at.price] || '') };
    }).filter(r => r.name && r.price > 0);
    if (!this.rows.length) throw { code: 'csvBad' };
  }

  // lines: рядки замовлення; materials: каталог. Повертає для кожного рядка { line, row, price } або { line }
  match(lines, materials) {
    // рядок файлу належить матеріалу, усі слова якого в ньому є; якщо таких кілька, то найточнішому
    for (const r of this.rows) {
      let best = 0; r.mat = '';
      for (const m of materials) for (const name of [m.uk, m.en]) { const w = PriceFile.words(name); if (w.length > best && w.every(x => r.words.includes(x))) { best = w.length; r.mat = m.code; } }
    }
    return lines.map(line => {
      let found = { line }, score = 0;
      for (const row of this.rows) if (row.mat === line.mat) {
        const unit = row.unit || line.unit, bySize = !['kg', 'l', 'm3'].includes(unit), same = !line.dim || row.size === PriceFile.size(line.dim);      // ціна за кг, л або м³ від розміру не залежить
        if (bySize && row.size && !same) continue;
        const price = CostCalculator.unitPrice({ price: row.price, unit }, line), s = same ? 2 : 1; if (price > 0 && s > score) { score = s; found = { line, row, price }; }
      }
      return found;
    });
  }

  // список для заповнення: ті самі стовпці, які потім читаються
  static template(head, rows) { const q = v => /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; return new TextEncoder().encode('\uFEFF' + [head, ...rows].map(r => r.map(v => q(String(v))).join(';')).join('\r\n')); }
}
if (typeof module !== 'undefined') { globalThis.CostCalculator ||= require('./calc.js').CostCalculator; module.exports = { PriceFile }; }
