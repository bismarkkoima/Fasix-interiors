// Tagged template that escapes every value unless it is already html`...`.
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const put = v => v instanceof Raw ? v.s
  : Array.isArray(v) ? v.map(put).join('')
  : v == null || v === false || v === true ? ''
  : String(v).replace(/[&<>"']/g, c => map[c]);
export const html = (parts, ...vals) => new Raw(parts.reduce((out, p, i) => out + put(vals[i - 1]) + p));
export const paras = text => String(text || '').split(/\n\s*\n/).filter(t => t.trim()).map(t => html`<p>${t.trim()}</p>`);
