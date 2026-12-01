// Keeps the site navigation in the page's current language (pages set <html lang>), and
// draws the LED sign: the green dotted cross that hangs outside every Italian pharmacy.
(function () {
  const labels = { it: { check: 'Verifica', method: 'Metodo', gym: 'Palestra' }, en: { check: 'Check', method: 'Method', gym: 'Practice' } };
  function update() {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'it';
    for (const link of document.querySelectorAll('[data-nav]')) {
      link.textContent = labels[lang][link.dataset.nav];
      const url = new URL(link.getAttribute('href'), location.href);
      url.searchParams.set('lang', lang);
      link.href = url.pathname.split('/').pop() + url.search;
    }
  }
  new MutationObserver(update).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  // LED patterns on an n×n grid. The sign speaks the verdict: a cross when the official
  // checks add up, an X for "don't buy", "!" for "stop and check".
  const PATTERNS = {
    cross: (r, c, n) => { const a = Math.floor(n / 3), b = n - 1 - a; return (c >= a && c <= b) || (r >= a && r <= b); },
    x: (r, c, n) => r === c || r + c === n - 1,
    bang: (r, c, n) => { const m = Math.floor(n / 2); return (c === m && r !== n - 2) || (n > 5 && Math.abs(c - m) === 1 && r < n - 3); },
    dim: () => false
  };
  function led(target, pattern = 'cross', size = 7) {
    if (!target) return;
    const test = PATTERNS[pattern] || PATTERNS.cross;
    const mid = (size - 1) / 2;
    target.classList.add('led');
    target.style.setProperty('--n', size);
    target.replaceChildren(...Array.from({ length: size * size }, (_, i) => {
      const r = Math.floor(i / size), c = i % size, dot = document.createElement('i');
      if (test(r, c, size)) { dot.className = 'on'; dot.style.setProperty('--d', Math.round(Math.hypot(r - mid, c - mid) * 45) + 'ms'); }
      return dot;
    }));
  }
  window.SecondoClicLed = led;

  function clock() {
    const el = document.getElementById('signClock');
    if (!el) return;
    const tick = () => { el.textContent = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); };
    tick(); setInterval(tick, 20000);
  }

  // "Testo grande": one tap makes every page 20% larger, remembered on this device. Applied
  // before the first paint when the preference exists.
  const BIG = 'sc-big';
  const bigOn = () => { try { return localStorage.getItem(BIG) === 'on'; } catch { return false; } };
  if (bigOn()) document.documentElement.classList.add('big');
  function textSizeButton() {
    const bar = document.querySelector('header .bar');
    if (!bar || document.getElementById('textSize')) return;
    const label = { it: { on: 'Testo grande attivo', off: 'Testo grande' }, en: { on: 'Large text on', off: 'Large text' } };
    const wrap = document.createElement('div'); wrap.className = 'a11y-tools';
    const b = document.createElement('button'); b.type = 'button'; b.id = 'textSize'; b.textContent = 'A';
    const paint = () => {
      const lang = document.documentElement.lang === 'en' ? 'en' : 'it';
      const on = document.documentElement.classList.contains('big');
      b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', label[lang][on ? 'on' : 'off']); b.title = label[lang][on ? 'on' : 'off'];
    };
    b.addEventListener('click', () => {
      const on = document.documentElement.classList.toggle('big');
      try { localStorage.setItem(BIG, on ? 'on' : 'off'); } catch {}
      paint();
    });
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    wrap.append(b); bar.append(wrap); paint();
  }

  // The app shell is cached by sw.js, so the page opens at once and text checks work offline.
  if ('serviceWorker' in navigator && !/\/rules-practice\//.test(location.pathname)) {
    navigator.serviceWorker.register(new URL('./sw.js', document.currentScript?.src || location.href).pathname.replace(/\/[^/]*$/, '/sw.js')).catch(() => {});
  }

  document.addEventListener('DOMContentLoaded', () => {
    update();
    textSizeButton();
    for (const mark of document.querySelectorAll('.brandmark')) led(mark, 'cross', 5);
    for (const sign of document.querySelectorAll('[data-led]')) led(sign, sign.dataset.led, Number(sign.dataset.size) || 7);
    clock();
  });
})();
