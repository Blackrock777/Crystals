'use strict';
// The LED wall: a dot-matrix pharmacy sign drawn on a canvas, with a real 5×7 font.
// Two modes: "marquee" scrolls a sequence of messages like the sign outside a pharmacy
// at night; "wrap" writes a short message on as many lines as needed and stays still
// (a verdict must never scroll away from an older reader).
(function () {
  const G = {
    A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.', C: '.###.|#...#|#....|#....|#....|#...#|.###.',
    D: '####.|#...#|#...#|#...#|#...#|#...#|####.', E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
    G: '.###.|#...#|#....|#.###|#...#|#...#|.####', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#', I: '.###.|..#..|..#..|..#..|..#..|..#..|.###.',
    J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..', K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
    M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|#...#|##..#|#.#.#|#..##|#...#|#...#', O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
    P: '####.|#...#|#...#|####.|#....|#....|#....', Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
    S: '.####|#....|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..', U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
    V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..', W: '#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
    Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
    0: '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', 1: '..#..|.##..|..#..|..#..|..#..|..#..|.###.', 2: '.###.|#...#|....#|...#.|..#..|.#...|#####',
    3: '#####|...#.|..#..|...#.|....#|#...#|.###.', 4: '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.', 5: '#####|#....|####.|....#|....#|#...#|.###.',
    6: '..##.|.#...|#....|####.|#...#|#...#|.###.', 7: '#####|....#|...#.|..#..|.#...|.#...|.#...', 8: '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
    9: '.###.|#...#|#...#|.####|....#|...#.|.##..',
    ' ': '...|...|...|...|...|...|...', '!': '#|#|#|#|#|.|#', '?': '.###.|#...#|....#|...#.|..#..|.....|..#..', '.': '..|..|..|..|..|##|##',
    ',': '..|..|..|..|##|.#|#.', ':': '..|##|##|..|##|##|..', '-': '....|....|....|####|....|....|....', '+': '.....|..#..|..#..|#####|..#..|..#..|.....',
    "'": '#|#|.|.|.|.|.', '"': '#.#|#.#|...|...|...|...|...', '/': '....#|...#.|...#.|..#..|.#...|.#...|#....', '%': '##..#|##.#.|...#.|..#..|.#...|.#.##|#..##',
    '€': '..###|.#...|####.|.#...|####.|.#...|..###', '°': '.##.|#..#|.##.|....|....|....|....', '@': '.###.|#...#|#.###|#.#.#|#.###|#....|.###.',
    // Pharmacy cross and X, 7×7, used as symbols in messages
    '✚': '..###..|..###..|#######|#######|#######|..###..|..###..', '✖': '#.....#|.#...#.|..#.#..|...#...|..#.#..|.#...#.|#.....#'
  };
  const glyph = ch => (G[ch] || G[ch.normalize('NFD').replace(/[̀-ͯ]/g, '')] || G['?']).split('|');
  const width = text => [...text].reduce((w, ch) => w + glyph(ch)[0].length + 1, 0);

  // Renders a line of text into a set of lit (x,y) columns. Returns columns × 7 bitmap.
  function bitmap(text) {
    const cols = [];
    for (const ch of text) {
      const g = glyph(ch);
      for (let x = 0; x < g[0].length; x++) cols.push(g.map(row => row[x] === '#'));
      cols.push([false, false, false, false, false, false, false]);
    }
    return cols;
  }

  function wrap(text, maxCols) {
    const lines = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (width(next) - 1 <= maxCols || !line) line = next; else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    return lines;
  }

  const sprites = new Map();
  function sprite(color, size, lit) {
    const key = color + size + lit;
    if (sprites.has(key)) return sprites.get(key);
    const pad = lit ? Math.ceil(size * 0.9) : 0;
    const c = document.createElement('canvas');
    c.width = c.height = size + pad * 2;
    const g = c.getContext('2d');
    if (lit) { g.shadowColor = color; g.shadowBlur = size * 0.9; }
    g.fillStyle = color;
    g.beginPath(); g.arc(c.width / 2, c.height / 2, size / 2, 0, Math.PI * 2); g.fill();
    if (lit) { g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(c.width / 2 - size * .15, c.height / 2 - size * .15, size * .18, 0, Math.PI * 2); g.fill(); }
    const s = { canvas: c, pad };
    sprites.set(key, s);
    return s;
  }

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // canvas: the <canvas>. options: { mode: 'marquee'|'wrap', messages: [{ text, color }],
  // dot (px), gap (px), off (unlit colour), maxLines, speed (columns per second) }
  function LedWall(canvas, options) {
    const o = { mode: 'marquee', dot: 8, gap: 3, off: '#1d4a3b', speed: 22, maxLines: 4, ...options };
    const ctx = canvas.getContext('2d');
    let raf = 0, start = 0, cols = 0, rows = 9, layout = null, lightAt = 0;

    function measure() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const step = o.dot + o.gap;
      const cssW = canvas.parentElement.clientWidth;
      cols = Math.max(20, Math.floor((cssW - o.gap) / step));
      if (o.mode === 'wrap') {
        const lines = o.messages.flatMap(m => wrap(m.text.toUpperCase(), cols - 2).slice(0, o.maxLines).map(l => ({ text: l, color: m.color })));
        rows = lines.length * 8 + 1;
        layout = lines.map((l, i) => ({ ...l, bits: bitmap(l.text), y: 1 + i * 8 }));
      } else {
        rows = 9;
        layout = o.messages.map(m => ({ ...m, bits: bitmap(m.text.toUpperCase()) }));
      }
      canvas.style.width = cssW + 'px';
      canvas.style.height = (rows * step + o.gap) + 'px';
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round((rows * step + o.gap) * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(t) {
      const step = o.dot + o.gap;
      const lit = new Map();
      const set = (x, y, color) => { if (x >= 0 && x < cols && y >= 0 && y < rows) lit.set(x + ',' + y, color); };
      if (o.mode === 'wrap') {
        // Light up from the centre outwards, once.
        const progress = reduced() ? 1 : Math.min(1, (t - lightAt) / 700);
        for (const line of layout) {
          const x0 = Math.floor((cols - line.bits.length) / 2);
          line.bits.forEach((col, x) => col.forEach((on, y) => {
            if (!on) return;
            const d = Math.abs(x0 + x - cols / 2) / (cols / 2);
            if (d <= progress * 1.05) set(x0 + x, line.y + y, line.color);
          }));
        }
      } else {
        // Marquee: each message scrolls in from the right and out to the left.
        const total = layout.reduce((s, m) => s + m.bits.length + cols, 0);
        const pos = reduced() ? 0 : Math.floor(((t - start) / 1000) * o.speed) % total;
        let offset = 0, shown = false;
        for (const m of layout) {
          const span = m.bits.length + cols;
          if (pos >= offset && pos < offset + span) {
            const x0 = reduced() ? Math.max(0, Math.floor((cols - m.bits.length) / 2)) : cols - (pos - offset);
            m.bits.forEach((col, x) => col.forEach((on, y) => { if (on) set(x0 + x, 1 + y, m.color); }));
            shown = true;
          }
          offset += span;
        }
        if (!shown && layout[0]) layout[0].bits.forEach((col, x) => col.forEach((on, y) => { if (on) set(x, 1 + y, layout[0].color); }));
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const color = lit.get(x + ',' + y);
        const s = sprite(color || o.off, o.dot, Boolean(color));
        ctx.drawImage(s.canvas, o.gap + x * step - s.pad, o.gap + y * step - s.pad);
      }
    }

    function loop(t) {
      draw(t);
      const still = o.mode === 'wrap' ? t - lightAt > 800 : reduced();
      if (!still && !document.hidden) raf = requestAnimationFrame(loop);
      else raf = 0;
    }
    function play() { cancelAnimationFrame(raf); lightAt = performance.now(); raf = requestAnimationFrame(loop); }
    measure();
    start = performance.now();
    play();
    const ro = new ResizeObserver(() => { measure(); draw(performance.now() + 10000); if (o.mode === 'marquee') play(); });
    ro.observe(canvas.parentElement);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && o.mode === 'marquee') play(); });
    return { stop() { cancelAnimationFrame(raf); ro.disconnect(); } };
  }
  window.LedWall = LedWall;
})();
