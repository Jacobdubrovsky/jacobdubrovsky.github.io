// The planet: about 90,000 dots, drawn on the graphics card.
//  - The opening gathers them out of dust, flies past the rings and settles beside your name.
//  - After that the storms drift, the rings orbit and cast their shadow, a moon passes by,
//    and visitors can drag to spin it or tap to scatter it.
(() => {
  const root = document.documentElement;
  const canvas = document.getElementById('planet');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) { root.classList.remove('intro'); return; }

  /* EDIT: planet settings */
  const TURN_SECONDS = 100;      // one full turn of the planet
  const MOON_SECONDS = 70;       // one orbit of the moon
  const QUICK_START = 4.7;       // return visits join the 7.4 second opening here, at the final swoop
  // To watch the full opening again, add ?intro to the page address

  const VERT = `
    precision highp float;
    attribute vec4 a;      // angle, height or radius, kind (0 globe, 1 ring, 2 moon, 3 star), random
    attribute vec4 dust;   // where the dot starts in the opening, and a second random
    uniform vec2 view, centre, mouse;
    uniform float R, D, tilt, roll, spin, time, gather, dpr;
    uniform vec3 moon;
    varying vec4 tint;
    varying float width;   // the dot's visible width in screen pixels
    const vec3 L = vec3(-.622, .501, .602);

    vec3 pose(vec3 p){
      float c = cos(tilt), s = sin(tilt);
      p = vec3(p.x, p.y*c - p.z*s, p.y*s + p.z*c);
      c = cos(roll); s = sin(roll);
      return vec3(p.x*c - p.y*s, p.x*s + p.y*c, p.z);
    }
    float weather(float lon, float y){
      float w = y + .03*sin(lon*5. + y*9. + time*.16) + .014*sin(lon*11. - y*21. - time*.23) + .008*sin(lon*23. + time*.3);
      float tone = .5 + .5*sin(w*15.)*cos(w*6.5);
      vec2 q = vec2(mod(lon - 2.2 + 3.14159, 6.28318) - 3.14159, y + .36) / vec2(.36, .12);
      float d = length(q);
      float eye = .68 + .32*sin(atan(q.y, q.x)*2. + d*10. - time*.7);
      return mix(eye, mix(.06, tone, smoothstep(1.2, 1.6, d)), smoothstep(.95, 1.1, d));
    }
    float band(float r, float from, float to){ return smoothstep(from - .015, from + .015, r) - smoothstep(to - .015, to + .015, r); }
    void dot_(float d){ width = max(d, 1.6); gl_PointSize = width + 2.; }
    void main(){
      float kind = a.z, rnd = a.w, size = 1., alpha = 1.;
      vec3 p, n, colour;

      if (kind > 2.5) {
        // Distant stars sit behind everything and shift slightly with the camera
        vec2 s = a.xy * (1. + (5. / D - 1.) * .22 * rnd) + mouse * .012 * rnd;
        gl_Position = vec4(s, 0., 1.);
        dot_((1. + 1.1 * rnd * rnd) * dpr * .86);
        tint = vec4(vec3(1.), .18 + .5 * rnd * rnd);
        return;
      }
      if (kind < .5) {
        float flat_ = sqrt(max(0., 1. - a.y*a.y));
        p = pose(vec3(cos(a.x + spin)*flat_, a.y, sin(a.x + spin)*flat_));
        float tone = weather(a.x, a.y);
        float light = max(0., dot(p, L) + .04);
        // The rings cast their shadow on the planet: follow a line from this dot toward the sun
        vec3 up = pose(vec3(0., 1., 0.));
        float facing = dot(L, up);
        if (abs(facing) > .001) {
          float k = -dot(p, up) / facing;
          if (k > 0.) {
            float r = length(p + L*k);
            light *= 1. - .74 * (.3*band(r, 1.3, 1.5) + .95*band(r, 1.5, 1.84) + .6*band(r, 1.92, 2.15));
          }
        }
        size = (.45 + 2.3*light) * smoothstep(rnd - .12, rnd + .12, tone) * step(.001, light);
        // Bronze in the dark belts, gold between, cream in the brightest cloud
        float warm = clamp(tone*.8 + dust.w*.45 - .2, 0., 1.);
        colour = mix(vec3(.47,.34,.20), vec3(.80,.65,.42), smoothstep(0., .55, warm));
        colour = mix(colour, vec3(.97,.91,.76), smoothstep(.55, 1., warm));
      } else if (kind < 1.5) {
        // Inner ring dots orbit faster than outer ones, as they do around Saturn
        float t = a.x + spin * 2.2 * pow(a.y, -1.5);
        p = pose(vec3(cos(t)*a.y, 0., sin(t)*a.y));
        float along = dot(p, L);
        float shade = (along < 0.) ? smoothstep(.97, 1.03, sqrt(max(0., dot(p,p) - along*along))) : 1.;
        size = (.7 + .65*rnd) * shade;
        colour = mix(vec3(.55,.53,.50), vec3(.97,.95,.89), dust.w);
      } else {
        float flat_ = sqrt(max(0., 1. - a.y*a.y));
        n = vec3(cos(a.x)*flat_, a.y, sin(a.x)*flat_);
        p = pose(moon) + n * .1;
        size = 1.5 * max(0., dot(n, L)) * step(0., dot(n, vec3(0.,0.,D) - p));
        colour = vec3(.88,.87,.84);
      }

      // Hide anything the globe is in front of
      vec3 C = vec3(0., 0., D), d = p - C;
      float A = dot(d, d), B = dot(C, d), disc = B*B - A*(D*D - 1.);
      float seen = 1.;
      if (disc > 0. && (-B - sqrt(disc)) / A < .996) seen = 0.;

      // The opening: each dot leaves the dust at its own moment and spirals in
      float e = clamp(gather*1.6 - dust.w*.6, 0., 1.);
      e = e*e*e*(e*(e*6. - 15.) + 10.);
      if (e < 1.) {
        float turn = (1. - e)*2.4 + time*.22, c = cos(turn), s = sin(turn);
        vec3 from = vec3(dust.x*c - dust.z*s, dust.y, dust.x*s + dust.z*c);
        p = mix(pose(from), p, e);
        float formed = smoothstep(.55, 1., e);
        size = mix(1.05, size, formed); seen = mix(1., seen, formed);
        alpha = smoothstep(0., .2, gather) * mix(.8, 1., e);
      }

      float depth = D - p.z;
      if (seen < .02 || size < .02 || depth < .12) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; tint = vec4(0.); return; }
      float near = D / depth;
      vec2 px = centre + p.xy * near * R;
      gl_Position = vec4(px / view * 2., 0., 1.);
      float d_ = size * max(R / 290., .5) * near * 1.5 * dpr;
      dot_(min(d_, 14. * dpr));
      // Dots too small to draw are faded instead
      tint = vec4(colour, alpha * seen * min(1., d_ * d_ / 2.56));
    }`;
  const FRAG = `
    precision mediump float;
    varying vec4 tint;
    varying float width;
    void main(){
      float from = length(gl_PointCoord - .5) * (width + 2.);   // pixels from the dot's centre
      float edge = 1. - smoothstep(width*.5 - .8, width*.5 + .8, from);
      gl_FragColor = vec4(tint.rgb, tint.a * edge);
    }`;

  const prog = gl.createProgram();
  [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(([type, src]) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  });
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.classList.remove('intro'); return; }
  gl.useProgram(prog);

  /* ---------- Make the dots ---------- */
  let seed = 7; // seeded, so the planet is the same on every visit
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const small = innerWidth < 760, TAU = Math.PI * 2;
  const data = [];
  const add = (x, y, kind) => {
    // A loose two-armed spiral, brightest in the middle
    const r = 0.12 + 4.6 * rand() ** 1.7, t = Math.round(rand()) * Math.PI + r * 1.25 + (rand() + rand() + rand() - 1.5) * 1.5;
    data.push(x, y, kind, rand(), Math.cos(t) * r, (rand() + rand() - 1) * (0.12 + 0.5 / (1 + r)), Math.sin(t) * r, rand());
  };
  for (let i = 0; i < 260; i++) add(rand() * 2 - 1, rand() * 2 - 1, 3);
  for (let i = 0; i < (small ? 26000 : 56000); i++) add(rand() * TAU, rand() * 2 - 1, 0);
  for (let i = 0; i < 1600; i++) add(rand() * TAU, rand() * 2 - 1, 2);
  for (let kept = 0; kept < (small ? 15000 : 32000);) {
    const r = Math.sqrt(1.3 ** 2 + rand() * (2.15 ** 2 - 1.3 ** 2));
    const density = r < 1.5 ? 0.28 : r < 1.84 ? 0.95 : r < 1.92 ? 0 : r > 2.06 && r < 2.085 ? 0 : 0.55;
    if (rand() < density * (0.7 + 0.3 * Math.sin(r * 90))) { add(rand() * TAU, r, 1); kept++; }
  }
  const count = data.length / 8;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  ['a', 'dust'].forEach((n, i) => {
    const l = gl.getAttribLocation(prog, n);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, i * 16);
  });
  const u = {};
  ['view', 'centre', 'mouse', 'R', 'D', 'tilt', 'roll', 'spin', 'time', 'gather', 'dpr', 'moon'].forEach(n => { u[n] = gl.getUniformLocation(prog, n); });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 1);

  /* ---------- Camera path for the opening ---------- */
  let W, H, dpr, shots, path, slopes, sharpness = 2;
  // The edges of the resting planet (rim of the rings, edge of the globe), measured in planet radii.
  // Uses the same tilt, roll and distance as the last camera shot.
  const outline = [];
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * TAU, x = Math.cos(a) * 2.15, z = Math.sin(a) * 2.15;
    const y = -z * Math.sin(0.33), depth = z * Math.cos(0.33), near = 6.2 / (6.2 - depth);
    outline.push([(x * Math.cos(-0.36) - y * Math.sin(-0.36)) * near, -(x * Math.sin(-0.36) + y * Math.cos(-0.36)) * near]);
    outline.push([Math.cos(a), Math.sin(a)]);
  }
  // The largest radius that stays clear, and the height nearest the preferred one that allows it
  function fit(cx, preferred, biggest) {
    const sky = canvas.getBoundingClientRect(), box = s => document.querySelector(s).getBoundingClientRect();
    const photo = box('.portrait'), name = box('.hero h1');
    const px = photo.left - sky.left + photo.width / 2, py = photo.top - sky.top + photo.height / 2, pr = photo.width / 2 + 24;
    const nameRight = name.right - sky.left + 16, nameTop = name.top - sky.top;
    const clear = (R, cy) => outline.every(([dx, dy]) => {
      const x = cx + dx * R, y = cy + dy * R;
      return (x - px) ** 2 + (y - py) ** 2 > pr * pr && (x > nameRight || y < nameTop);
    });
    for (let R = biggest; R > 40; R -= 4) {
      for (let away = 0; away <= 160; away += 8) {
        for (const cy of [preferred - away, preferred + away]) {
          if (cy - R > 62 && clear(R, cy)) return [R, cy]; // 62 keeps the globe below the menu
        }
      }
    }
    return [40, preferred];
  }
  function planShots() {
    const wide = W > 760;
    const R = wide ? Math.min(W * 0.185, H * 0.33) : W * 0.27;
    // Where the planet comes to rest: as big as fits without covering the photo or the name
    const beside = W >= 600, x = wide ? 0.82 : beside ? 0.86 : 0.64;
    const [rest, centreY] = fit(x * W, H * (wide ? 0.47 : beside ? 0.36 : 0.25),
      beside ? Math.min(W * (wide ? 0.23 : 0.3), H * 0.38) : W * 0.36);
    const y = centreY / H;
    //      time   x     y     size     distance tilt  roll
    shots = [
      [0.0, 0.50, 0.50, R * 0.72, 6.6, 1.20, 0.50],
      [2.9, 0.50, 0.51, R * 1.05, 5.2, 0.72, 0.18],
      [4.7, 0.50, 0.53, R * 1.50, 2.7, 0.15, -0.14],
      [7.4, x, y, rest, 6.2, 0.33, -0.36]
    ];
    // Size and distance are blended as ratios, which is how zooming looks even to the eye
    path = shots.map(s => s.map((v, j) => j === 3 || j === 4 ? Math.log(v) : v));
    // One curve through all four shots with no sudden change in speed or acceleration
    const h = [0, 1, 2].map(i => path[i + 1][0] - path[i][0]);
    slopes = [path[0].map(() => 0), [], [], path[0].map(() => 0)];
    for (let j = 1; j < 7; j++) {
      const s = [0, 1, 2].map(i => (path[i + 1][j] - path[i][j]) / h[i]);
      const a1 = 2 * (h[0] + h[1]), b1 = h[0], r1 = 3 * (h[1] * s[0] + h[0] * s[1]);
      const a2 = h[2], b2 = 2 * (h[1] + h[2]), r2 = 3 * (h[2] * s[1] + h[1] * s[2]);
      const det = a1 * b2 - b1 * a2;
      slopes[1][j] = (r1 * b2 - b1 * r2) / det;
      slopes[2][j] = (a1 * r2 - r1 * a2) / det;
    }
  }
  const END = 7.4, WORDS_AT = 5.9;
  function shotAt(t) {
    t = Math.min(t, END);
    let i = 0;
    while (i < 2 && t > path[i + 1][0]) i++;
    const p = path[i], q = path[i + 1], h = q[0] - p[0], x = (t - p[0]) / h, x2 = x * x, x3 = x2 * x;
    const out = [t];
    for (let j = 1; j < 7; j++) {
      const v = (2 * x3 - 3 * x2 + 1) * p[j] + (x3 - 2 * x2 + x) * h * slopes[i][j] + (3 * x2 - 2 * x3) * q[j] + (x3 - x2) * h * slopes[i + 1][j];
      out[j] = j === 3 || j === 4 ? Math.exp(v) : v;
    }
    return out;
  }

  /* ---------- State ---------- */
  let intro = root.classList.contains('intro') && scrollY < 80 ? 0 : END, rate = 1, pace = 1;
  if (intro) root.classList.remove('intro');
  // Remembered in this browser only. If storage is blocked, the full opening simply plays.
  const memory = {
    seen() { try { return localStorage.getItem('seen-opening') === 'yes'; } catch { return false; } },
    save() { try { localStorage.setItem('seen-opening', 'yes'); } catch { /* nothing to do */ } }
  };
  const quick = !intro && memory.seen() && !new URLSearchParams(location.search).has('intro');
  if (quick) {
    intro = QUICK_START;
    rate = pace = 1.3;
    root.classList.add('quick');
    canvas.style.opacity = 0;
  }
  let time = 0, spin = 2.4, push = 0, lean = 0, dragging = null;
  const aim = { x: 0, y: 0 }, mouse = { x: 0, y: 0 };
  let depart = 0;                       // how far you've scrolled away from the planet, 0 to 1

  // A tap scatters the planet into dust, then it pulls itself back together
  const SCATTER_SECONDS = 2.8;
  let scattered = -1;              // seconds since the tap, or -1
  function whole() {
    if (scattered < 0) return 1;
    const k = scattered / SCATTER_SECONDS;
    if (k < 0.3) return 1 - 0.75 * (1 - (1 - k / 0.3) ** 3);
    const p = (k - 0.3) / 0.7;
    return 0.25 + 0.75 * p * p * (3 - 2 * p);
  }

  function draw() {
    const [, x, y, R, D, tilt, roll] = shotAt(intro);
    const landed = (intro / END) ** 4; // the mouse has no say until the planet arrives
    const m = time / MOON_SECONDS * TAU + 2.75;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.view, W, H);
    gl.uniform2f(u.centre, (x - 0.5) * W, (0.5 - y - depart * 0.2) * H);
    gl.uniform2f(u.mouse, mouse.x, mouse.y);
    gl.uniform1f(u.R, R);
    gl.uniform1f(u.D, D);
    gl.uniform1f(u.tilt, tilt + lean + mouse.y * 0.07 * landed + depart * 0.34);
    gl.uniform1f(u.roll, roll + mouse.x * 0.04 * landed + depart * 0.12);
    gl.uniform1f(u.spin, spin);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.gather, Math.min(1, intro / 3.6) * whole());
    gl.uniform1f(u.dpr, dpr);
    gl.uniform3f(u.moon, Math.cos(m) * 2.6, Math.sin(m) * 0.45, Math.sin(m) * 2.6);
    gl.drawArrays(gl.POINTS, 0, count);
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, sharpness);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    planShots();
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  document.fonts.ready.then(resize); // the photo moves a little once the fonts arrive
  resize();
  if (still) return;

  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = 'Go ahead, tap Saturn';
  canvas.after(hint);

  /* ---------- Skipping: the button, any key, or starting to scroll ---------- */
  function skip() {
    if (intro >= END || rate === 5) return;
    rate = 5;
  }
  document.querySelector('.skip-intro').addEventListener('click', skip);
  addEventListener('keydown', skip);
  addEventListener('wheel', skip, { passive: true });
  addEventListener('touchmove', skip, { passive: true });

  /* ---------- Drag to spin, move to tilt ---------- */
  let pressed = null;
  canvas.addEventListener('pointerdown', e => {
    if (intro < END) return;
    pressed = { x: e.clientX, y: e.clientY };
    dragging = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const R = shots[3][3];
    push = -(e.clientX - dragging.x) / R * 14;
    spin -= (e.clientX - dragging.x) / R * 0.8;
    if (e.pointerType === 'mouse') lean = Math.max(-0.3, Math.min(0.9, lean + (e.clientY - dragging.y) / R * 0.6));
    dragging = { x: e.clientX, y: e.clientY };
  });
  // A press that didn't move is a tap rather than a drag
  canvas.addEventListener('pointerup', e => {
    if (pressed && scattered < 0 && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 8) scattered = 0;
    pressed = null;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => canvas.addEventListener(n, () => { dragging = null; }));
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { aim.x = e.clientX / innerWidth * 2 - 1; aim.y = e.clientY / innerHeight * 2 - 1; }
  }, { passive: true });

  /* ---------- Loop ---------- */
  let visible = true, last = 0, slow = 0, frames = 0;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  function loop(now) {
    const gap = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const dt = Math.min(0.05, gap);
    if (visible) {
      // If this device can't keep up, draw at a lower resolution rather than stutter
      if (sharpness > 1 && ++frames > 10) {
        if (gap < 0.2) slow = gap > 0.028 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 45) { sharpness = 1; resize(); }
      }
      time += dt;
      if (scattered >= 0 && (scattered += dt) > SCATTER_SECONDS) scattered = -1;
      pace += (rate - pace) * (1 - Math.exp(-dt * 6));
      intro = Math.min(END, intro + dt * pace);
      if (intro >= WORDS_AT && !root.classList.contains('arrived')) { root.classList.add('arrived'); memory.save(); }
      if (!dragging) {
        spin += push * dt;
        push *= Math.exp(-dt * 1.3);
        lean *= Math.exp(-dt * 0.8);
      }
      // Turns quickly while forming, then eases to its resting speed
      spin -= dt * TAU / TURN_SECONDS * (1 + 7 * (1 - intro / END) ** 2);
      const k = 1 - Math.exp(-dt * 3);
      mouse.x += (aim.x - mouse.x) * k; mouse.y += (aim.y - mouse.y) * k;
      // Scrolling away tips the camera, so the planet feels like it has depth
      const away = Math.max(0, Math.min(1, scrollY / H));
      depart += (away - depart) * (1 - Math.exp(-dt * 8));
      draw();
    }
    requestAnimationFrame(loop);
  }
  // Wait for the fonts, so nothing else is loading while the opening plays
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]).then(() => {
    if (quick) {
      canvas.style.opacity = '';
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' });
    }
    requestAnimationFrame(loop);
  });
})();
