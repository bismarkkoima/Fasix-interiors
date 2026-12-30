const nav = document.getElementById('nav'), menu = document.getElementById('menu');
const toggle = open => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
menu.onclick = () => toggle(!nav.classList.contains('open'));
addEventListener('keydown', e => e.key === 'Escape' && toggle(false));

// Liquid edge: a displacement map per element bends the backdrop near its rim.
// Only Chromium applies SVG filters to backdrops; other browsers keep the CSS blur.
if (navigator.userAgentData && !matchMedia('(prefers-reduced-transparency:reduce)').matches) {
  const NS = 'http://www.w3.org/2000/svg', RIM = 26;
  const el = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); parent.append(e); return e; };
  const svg = el('svg', { width: 0, height: 0, 'aria-hidden': true }, document.body);
  svg.style.position = 'absolute';

  function map(w, h, r) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), d = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const px = i + .5 - w / 2, py = j + .5 - h / 2;
      const qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r;
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
      const inside = r - len - Math.min(Math.max(qx, qy), 0);
      const k = Math.max(0, 1 - inside / RIM) ** 2;
      const nx = len ? ox / len : qx > qy ? 1 : 0, ny = len ? oy / len : qx > qy ? 0 : 1;
      const o = (j * w + i) * 4;
      d.data[o] = 128 - Math.sign(px) * nx * k * 127;
      d.data[o + 1] = 128 - Math.sign(py) * ny * k * 127;
      d.data[o + 2] = 128; d.data[o + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    return c.toDataURL();
  }
  document.querySelectorAll('.lens').forEach((node, i) => {
    const f = el('filter', { id: 'lens' + i, x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' }, svg);
    const im = el('feImage', { result: 'm', x: 0, y: 0, preserveAspectRatio: 'none' }, f);
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 5, result: 'b' }, f);
    el('feDisplacementMap', { in: 'b', in2: 'm', scale: 70, xChannelSelector: 'R', yChannelSelector: 'G' }, f);
    let timer;
    new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => {
      const w = node.offsetWidth, h = node.offsetHeight;
      im.setAttribute('width', w); im.setAttribute('height', h);
      im.setAttribute('href', map(w, h, Math.min(parseFloat(getComputedStyle(node).borderRadius) || 0, h / 2)));
      node.style.backdropFilter = `url(#lens${i}) saturate(1.6)`;
    }, 80); }).observe(node);
  });
}
