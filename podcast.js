// The Skool Talk logo, made of dots like the planet. They swirl into place when you arrive,
// a voice-like wave passes through them, they move out of the pointer's way, and a click sends a ring out.
(() => {
  const box = document.querySelector('.logo');
  if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return; // the plain logo stays
  const img = box.querySelector('img');
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas);

  const PAD = 80; // room around the logo, so scattered dots aren't cut off
  // One round dot of each colour, drawn once and stamped thousands of times
  const [ivory, gold] = ['#ece8df', '#cfae74'].map(colour => {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = 16;
    g.fillStyle = colour; g.arc(8, 8, 8, 0, Math.PI * 2); g.fill();
    return c;
  });
  let dots = [], W = 0, H = 0, visible = false, running = false, began = 0, pointer = null, ring = null;

  function build() {
    W = img.clientWidth; H = img.clientHeight;
    if (!W || !img.naturalWidth) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = (W + PAD * 2) * dpr; canvas.height = (H + PAD * 2) * dpr;
    canvas.style.width = `${W + PAD * 2}px`; canvas.style.height = `${H + PAD * 2}px`;
    ctx.setTransform(dpr, 0, 0, dpr, PAD * dpr, PAD * dpr);

    // Read the logo's shape and put a dot everywhere there's ink
    const shape = document.createElement('canvas');
    shape.width = Math.round(W); shape.height = Math.round(H);
    const s = shape.getContext('2d', { willReadFrequently: true });
    s.drawImage(img, 0, 0, shape.width, shape.height);
    let ink;
    try { ink = s.getImageData(0, 0, shape.width, shape.height).data; } catch { return; } // opened as a file
    const step = Math.max(2.2, W / 200), fine = step / 2;
    dots = [];
    for (let j = 0, y = fine / 2; y < shape.height; j++, y += fine) {
      for (let i = 0, x = fine / 2; x < shape.width; i++, x += fine) {
        // The small "by Jacob" lettering, bottom right, gets finer dots so it stays readable
        const small = (y > H * .84 && x > W * .66) || (y > H * .65 && x > W * .88);
        if (!small && (i % 2 || j % 2)) continue;
        if (ink[(Math.floor(y) * shape.width + Math.floor(x)) * 4 + 3] < 128) continue;
        const s = small ? fine * 1.15 : step;
        const turn = Math.random() * Math.PI * 2, far = W * (.3 + Math.random() * .4);
        dots.push({
          // Nudged off the grid and varied in size, so it looks grainy rather than tiled
          x: x + (Math.random() - .5) * s * .5, y: y + (Math.random() - .5) * s * .5,
          size: s * (.75 + Math.random() * .5), dot: Math.random() < .3 ? gold : ivory,
          turn, far, wait: Math.random() * .6, ox: 0, oy: 0
        });
      }
    }
    box.classList.add('dotted');
  }

  function draw(now) {
    if (!visible) { running = false; return; }
    const t = (now - began) / 1000;
    // Every few seconds a wave crosses the letters from left to right, like someone talking
    const voice = ((t - 1.6) % 4.5) / 2.2, at = voice * (W * 1.5) - W * .25;
    const talking = t > 1.6 && voice < 1;
    const spread = ring ? (now - ring.start) * .45 : 0;
    if (spread > W * 1.5) ring = null;

    ctx.clearRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2);
    for (const d of dots) {
      const p = Math.max(0, Math.min(1, (t - d.wait) / 1.5)), e = 1 - (1 - p) ** 3;
      // While gathering, each dot spirals in from its own place around the middle
      const a = d.turn + (1 - e) * 2.5;
      let x = d.x * e + (W / 2 + Math.cos(a) * d.far) * (1 - e);
      let y = d.y * e + (H / 2 + Math.sin(a) * d.far * .55) * (1 - e);
      if (talking) {
        const near = Math.exp(-(((d.x - at) / (W * .09)) ** 2));
        y += Math.sin(d.x * .11 - t * 14) * 6 * near;
      }
      let tx = 0, ty = 0;
      if (pointer) {
        const dx = d.x - pointer.x, dy = d.y - pointer.y, far = Math.hypot(dx, dy) || 1;
        if (far < 70) { const f = (1 - far / 70) ** 2 * 34; tx = dx / far * f; ty = dy / far * f; }
      }
      if (ring) {
        const dx = d.x - ring.x, dy = d.y - ring.y, far = Math.hypot(dx, dy) || 1;
        const f = Math.max(0, 1 - Math.abs(far - spread) / 36) * 16 * Math.max(0, 1 - spread / (W * 1.3));
        tx += dx / far * f; ty += dy / far * f;
      }
      d.ox += (tx - d.ox) * .18; d.oy += (ty - d.oy) * .18;
      ctx.globalAlpha = p;
      ctx.drawImage(d.dot, x + d.ox - d.size / 2, y + d.oy - d.size / 2, d.size, d.size);
    }
    requestAnimationFrame(draw);
  }
  const play = () => { if (!running && visible && dots.length) { running = true; requestAnimationFrame(draw); } };

  const local = e => { const r = img.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  box.addEventListener('pointermove', e => { pointer = local(e); });
  ['pointerleave', 'pointerup', 'pointercancel'].forEach(n => box.addEventListener(n, () => { pointer = null; }));
  box.addEventListener('pointerdown', e => { ring = { ...local(e), start: performance.now() }; });

  // The dots gather afresh each time you come back to this section
  new IntersectionObserver(([e]) => {
    if (e.intersectionRatio >= .35 && !visible) { visible = true; began = performance.now(); play(); }
    else if (!e.isIntersecting) { visible = false; ctx.clearRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2); }
  }, { threshold: [0, .35] }).observe(box);

  img.decode().then(() => {
    new ResizeObserver(() => { build(); play(); }).observe(img);
  }).catch(() => { /* the plain logo stays */ });
})();
