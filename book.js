/* The book: a CSS 3D journal that opens right-to-left, pages that bend as
   they turn, an orbit/zoom camera, and scraps you drag onto the pages. */
{
  const { types: TYPES, layout: DEFAULT, cats: CATS, AR } = window.SCRAPS;
  const $ = s => document.querySelector(s);
  const stage = $('#stage'), cam = $('#cam'), orbitEl = $('#orbit'), shiftEl = $('#shift'), book = $('#book');
  const hint = $('#hint'), acts = $('#acts'), tray = $('#tray'), catsEl = $('#cats'), thumbsEl = $('#thumbs'), bar = $('#bar');

  const W = 420, H = 580, CX = 10, CY = 10, GAP = 1.6, CURL = 48, STRIPS = 10;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  const RAD = Math.PI / 180;

  /* ---------- saved layout ---------- */
  const KEY = 'ai-book-layout-v4', OLD = 'ai-book-layout-v3';
  const PREVIEW = location.hash === '#preview'; // the admin preview shows the words alone
  let saved = {};
  try {
    const now = PREVIEW ? '{}' : localStorage.getItem(KEY);
    if (now) saved = JSON.parse(now) || {};
    else // the lesson notes were redesigned: take them fresh, keep the reader's own stickers
      for (const [f, list] of Object.entries(JSON.parse(localStorage.getItem(OLD) || '{}') || {}))
        if (Array.isArray(list)) saved[f] = [...(DEFAULT[f] || []), ...list.filter(o => o && o.t !== 'lesson')];
  } catch { saved = {}; }
  const persist = () => { if (PREVIEW) return; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } };
  const clone = v => JSON.parse(JSON.stringify(v));
  const state = {};
  const undoStack = [];

  /* ---------- build the leaves ---------- */
  const secs = [...document.querySelectorAll('#faces > section')];
  const N = secs.length / 2;
  const faceById = {};
  const leaves = [];

  function makeFace(sec, side, li) {
    const d = document.createElement('div');
    const id = sec.dataset.face;
    d.className = `face ${side} ${sec.dataset.kind}`;
    Object.assign(d.dataset, { face: id, leaf: li, side });
    d.append(...sec.childNodes);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const m = document.createElement('i');
      m.className = 'mk';
      m.style.cssText = `left:calc(${x * 100}% - 1px);top:calc(${y * 100}% - 1px)`;
      d.append(m);
    }
    const sc = document.createElement('div');
    sc.className = 'sc';
    d.append(sc);
    const num = /^p(\d+)$/.exec(id);
    if (num) {
      const p = document.createElement('span');
      p.className = 'pn';
      p.textContent = AR(num[1]);
      d.append(p);
    }
    faceById[id] = d;
    return d;
  }

  const gs = document.createElement('div');
  gs.className = 'gs';
  gs.style.cssText = `left:${-(W + CX) - 60}px;width:${2 * (W + CX) + 120}px;top:${-H / 2 - CY - 20}px;height:${H + 2 * CY + 70}px`;
  book.append(gs);
  // soft shadows a lifted page throws on the pages beneath it
  const castL = document.createElement('div'), castR = document.createElement('div');
  castL.className = castR.className = 'cast';
  castL.style.cssText = `left:${-W}px;top:${-H / 2}px;width:${W}px;height:${H}px;background:linear-gradient(to left,rgba(40,20,20,.34),rgba(40,20,20,.1) 30%,transparent 70%)`;
  castR.style.cssText = `left:0;top:${-H / 2}px;width:${W}px;height:${H}px;background:linear-gradient(to right,rgba(40,20,20,.34),rgba(40,20,20,.1) 30%,transparent 70%)`;
  book.append(castL, castR);

  for (let i = 0; i < N; i++) {
    const hard = i === 0 || i === N - 1;
    const w = hard ? W + CX : W, h = hard ? H + 2 * CY : H;
    const el = document.createElement('div');
    el.className = 'leaf';
    el.style.cssText = `width:${w}px;height:${h}px;left:${-w}px;top:${-h / 2}px`;
    const f = makeFace(secs[2 * i], 'front', i), b = makeFace(secs[2 * i + 1], 'back', i);
    el.append(f, b);
    book.append(el);
    leaves.push({ el, f, b, hard, w, h, i });
  }
  $('#faces').remove();

  /* ---------- scraps ---------- */
  function pose(el, o) {
    el.style.left = o.x + 'px';
    el.style.top = o.y + 'px';
    el.style.zIndex = o.z;
    el.style.transform = `translate(-50%,-50%) rotate(${o.r}deg) scale(${o.s})`;
  }
  function scrapEl(o) {
    const d = TYPES[o.t];
    if (!d) return null;
    const el = document.createElement('div');
    el.className = 'scrap';
    el.dataset.id = o.id;
    el.dataset.t = o.t;
    el.style.width = d.w + 'px';
    if (o.h || d.h) el.style.height = (o.h || d.h) + 'px';
    el.innerHTML = d.html(o);
    const ed = el.querySelector('.ed');
    if (ed && o.tx) ed.textContent = o.tx;
    const kick = el.querySelector('.kick');
    if (kick && o.k) kick.textContent = o.k;
    el.querySelectorAll('img').forEach(im => {
      im.draggable = false;
      im.addEventListener('error', () => { im.style.visibility = 'hidden'; });
    });
    pose(el, o);
    return el;
  }
  function renderFace(f) {
    const sc = faceById[f].querySelector(':scope > .sc');
    sc.replaceChildren(...state[f].map(scrapEl).filter(Boolean));
  }
  function staleCopy(f) {
    const i = +faceById[f].dataset.leaf;
    pool.get(i)?.root.remove();
    pool.delete(i);
    copySoon(500);
  }
  let cleaned = false;
  for (const f of Object.keys(faceById)) {
    const base = DEFAULT[f] || [];
    const list = Array.isArray(saved[f]) ? saved[f] : base;
    state[f] = clone(list).filter(o => TYPES[o.t]);
    // lesson cards always show the titles from content.js, even on a saved layout
    for (const o of state[f]) {
      const d = base.find(b => b.id === o.id);
      if (d && d.t === 'lesson') Object.assign(o, { k: d.k, tx: d.tx, h: d.h, v: d.v });
    }
    // stickers live on the pages only: none on the printed covers, none left floating off a page
    const fc = faceById[f], L = leaves[+fc.dataset.leaf], n = state[f].length;
    state[f] = fc.classList.contains('cover') ? [] : state[f].filter(o => o.x > -30 && o.x < L.w + 30 && o.y > -30 && o.y < L.h + 30);
    if (state[f].length !== n && Array.isArray(saved[f])) { saved[f] = state[f]; cleaned = true; }
    renderFace(f);
  }
  if (cleaned) persist();
  const maxZ = list => list.reduce((m, o) => Math.max(m, o.z), 0);
  function snapshot(f, list = state[f]) {
    undoStack.push({ f, list: clone(list) });
    if (undoStack.length > 40) undoStack.shift();
  }
  function commit(f) {
    saved[f] = state[f];
    persist();
    renderFace(f);
    staleCopy(f);
    markSel();
  }
  function undo() {
    const u = undoStack.pop();
    if (!u) return;
    state[u.f] = u.list;
    commit(u.f);
  }

  /* ---------- camera ---------- */
  const C = { px: 0, py: 0, z: 1, rx: 0, rz: 0 };
  let fit = 1, cy = 0;
  // Browsers draw anything under a perspective at a rounded scale, which blurs text. So resting pages
  // get none: only a tilted book does, and the page being turned carries its own.
  const tilted = () => Math.abs(C.rx) > .05;
  let deep = false;
  function applyCam() {
    cam.style.transform = `translate(${C.px}px,${C.py}px) scale(${fit * C.z})`;
    orbitEl.style.transform = `rotateX(${C.rx}deg) rotateZ(${C.rz}deg)`;
    if (tilted() !== deep) {
      deep = tilted();
      stage.classList.toggle('deep', deep);
      showNear();
      dropCopies();
      copySoon(400);
    } else if (pool.size && Math.abs(Math.log(fit * C.z / copyScale)) > .25) {
      dropCopies();
      copySoon(400);
    }
  }
  function fitView() {
    const top = 92, bottom = 150;
    const aw = innerWidth - 24, ah = Math.max(200, innerHeight - top - bottom);
    fit = Math.min(aw / (2 * (W + CX) + clamp((aw - 360) * .4, 24, 150)), ah / (H + 2 * CY + 90));
    cy = top + ah / 2;
    stage.style.setProperty('--cy', cy + 'px');
    applyCam();
  }
  function tweenCam(to, ms = 700) {
    const from = { ...C }, t0 = performance.now();
    const step = now => {
      const k = reduce ? 1 : clamp((now - t0) / ms, 0, 1), e = ease(k);
      for (const key in to) C[key] = from[key] + (to[key] - from[key]) * e;
      applyCam();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function zoomAt(x, y, k) {
    const nz = clamp(C.z * k, .4, 6);
    k = nz / C.z;
    const ox = x - innerWidth / 2, oy = y - cy;
    C.px = ox - (ox - C.px) * k;
    C.py = oy - (oy - C.py) * k;
    C.z = nz;
    applyCam();
  }
  function zoomBtn(k) {
    const nz = clamp(C.z * k, .4, 6), kk = nz / C.z;
    tweenCam({ z: nz, px: C.px * kk, py: C.py * kk }, 300);
  }
  function front() {
    C.rz = ((C.rz + 180) % 360 + 360) % 360 - 180;
    tweenCam({ px: 0, py: 0, z: 1, rx: 0, rz: 0 });
  }

  /* ---------- page state ---------- */
  let cur = 0, turning = null;
  const zOf = (i, c) => i < c ? (i + 1) * GAP : (N - i) * GAP;
  const isTop = face => face.dataset.side === 'front' ? +face.dataset.leaf === cur : +face.dataset.leaf === cur - 1;
  const canStick = face => isTop(face) && !face.classList.contains('cover');

  // only the pages that can be seen are drawn: the two on top, the two under them, and the covers
  function showNear() {
    for (const L of leaves) {
      const seen = deep || L.i === 0 || L.i === N - 1 || (L.i >= cur - 2 && L.i <= cur + 1);
      L.el.style.visibility = seen && !(turning && turning.L === L) ? '' : 'hidden';
    }
  }
  function placeLeaves() {
    for (const L of leaves) {
      const read = L.i < cur;
      L.el.style.transform = `translateZ(${zOf(L.i, cur)}px) rotateY(${read ? 180 : 0}deg)`;
      // the side turned away from the reader must not catch the mouse
      L.f.style.pointerEvents = read ? 'none' : '';
      L.b.style.pointerEvents = read ? '' : 'none';
    }
    showNear();
    const half = (W + CX) / 2, side = cur === 0 ? -1 : cur === N ? 1 : 0;
    shiftEl.style.transform = `translateX(${-side * half}px)`;
    gs.style.transform = `translateZ(-2px) translateX(${side * half}px) scaleX(${side ? (half * 2 + 120) / (half * 4 + 120) : 1})`;
    updateHint();
  }

  /* ---------- turning ----------
     A turning page is a copy of the leaf cut into narrow strips, so it can bend. Copies are made ahead
     of time, while nothing moves, and wait right under the page they copy: a turn starts at once, and
     then runs on the compositor (Web Animations), so a busy processor cannot make it stutter. */
  const EDGE = 90;             // how far stickers may hang over a page while it turns
  const pool = new Map();      // leaf index -> its waiting copy
  let copyScale = 1, copyTimer = 0, copying = null;

  function piece(face, L, k, w, last, back) {
    const el = document.createElement('div');
    el.className = 'pc' + (back ? ' bk' : '');
    const out = last ? EDGE : 0; // the outer strip keeps what hangs over the page's edge
    // each piece reaches 1px toward the spine so neighbouring strips overlap (no seams)
    const left = back ? -1 : -out;
    el.style.cssText = `left:${left}px;top:${-EDGE}px;width:${w + 1 + out}px;height:${L.h + 2 * EDGE}px;transform-origin:${w / 2 - left}px 50%`;
    const c = face.cloneNode(true);
    c.classList.add('clone');
    c.style.cssText = `left:${(back ? -k * w : (k + 1) * w - L.w) - left}px;top:${EDGE}px;width:${L.w}px;height:${L.h}px;box-shadow:none`;
    c.querySelectorAll('.mk').forEach(e => e.remove());
    c.querySelectorAll('.sel').forEach(e => e.classList.remove('sel'));
    c.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable'));
    const sh = document.createElement('i');
    sh.className = 'shd';
    sh.style.cssText = `left:${back ? 0 : out}px;top:${EDGE}px;width:${w + 1}px;height:${L.h}px`;
    el.append(c, sh);
    return { el, sh };
  }
  // built in small steps so that it never holds up a frame
  function* copySteps(L) {
    const K = L.hard ? 1 : STRIPS, w = L.w / K;
    const root = document.createElement('div');
    root.className = 'flex idle';
    root.style.cssText = `left:0;top:${-L.h / 2}px;width:0;height:${L.h}px`;
    const fx = { L, root, strips: [], K };
    let parent = root;
    for (let k = 0; k < K; k++) {
      const s = document.createElement('div');
      s.className = 'strip';
      s.style.cssText = `width:${w}px;height:${L.h}px;${k ? 'right:100%' : 'right:0'}`;
      const fp = piece(L.f, L, k, w, k === K - 1, false), bp = piece(L.b, L, k, w, k === K - 1, true);
      s.append(fp.el, bp.el);
      parent.append(s);
      parent = s;
      fx.strips.push({ s, fs: fp.sh, bs: bp.sh });
      if (k === 0) { park(fx); book.append(root); }
      yield fx;
    }
    return fx;
  }
  // a waiting copy lies flat, just under its page
  function park(fx) {
    const { i } = fx.L;
    fx.root.className = 'flex idle';
    fx.root.style.transform = `translateZ(${(zOf(i, cur) - .5).toFixed(2)}px)`;
    fx.strips.forEach((st, k) => {
      st.s.style.transform = k === 0 && i < cur ? 'rotateY(180deg)' : 'rotateY(0deg)';
      st.fs.style.opacity = st.bs.style.opacity = 0;
    });
  }
  function dropCopies() {
    if (copying) { copying.root?.remove(); copying = null; }
    for (const fx of pool.values()) if (!turning || turning.fx !== fx) fx.root.remove();
    pool.clear();
  }
  const whenIdle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 300 }) : f => setTimeout(f, 24);
  const roomy = matchMedia('(pointer:fine)').matches && devicePixelRatio < 2;
  function copySoon(delay = 160) {
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      if (turning || jumping || deep || copying) return;
      const want = [cur, cur - 1, ...(roomy ? [cur + 1] : [])].filter(i => i >= 0 && i < N);
      for (const [i, fx] of pool) if (!want.includes(i)) { fx.root.remove(); pool.delete(i); }
      const i = want.find(j => !pool.has(j));
      if (i === undefined) return;
      const job = copying = { root: null }, steps = copySteps(leaves[i]);
      const step = () => {
        if (copying !== job) return;
        const r = steps.next();
        job.root = r.value.root;
        if (!r.done) return whenIdle(step);
        copying = null;
        copyScale = fit * C.z;
        pool.set(i, r.value);
        copySoon(30);
      };
      whenIdle(step);
    }, delay);
  }
  function takeCopy(i) {
    if (copying) { copying.root?.remove(); copying = null; }
    let fx = pool.get(i);
    if (!fx) { const steps = copySteps(leaves[i]); let r; do r = steps.next(); while (!r.done); fx = r.value; }
    pool.delete(i);
    fx.root.className = 'flex live';
    return fx;
  }
  function startTurn(i, dir) {
    clearTimeout(copyTimer);
    const L = leaves[i];
    if (sel) select(null);
    turning = { L, fx: takeCopy(i), dir, th: dir > 0 ? 0 : 180 };
    castL.style.transform = `translateZ(${((N - i - 1) * GAP + .4).toFixed(2)}px)`;
    castR.style.transform = `translateZ(${(i * GAP + .4).toFixed(2)}px)`;
    setTheta(turning.th);
    L.el.style.visibility = 'hidden';
  }
  // everything that moves, for a page lifted th degrees
  function bend(th) {
    const { L, fx, dir } = turning, sn = Math.sin(th * RAD), c = L.hard ? 0 : CURL * sn * dir;
    let prev = 0;
    const strips = fx.strips.map((_, k) => {
      const A = clamp(th - c / 2 + c * (fx.K > 1 ? k / (fx.K - 1) : 0), 0, 180), cs = Math.cos(A * RAD);
      const o = { t: `rotateY(${(A - prev).toFixed(3)}deg)`, f: +((1 - cs) * .28).toFixed(3), b: +((1 + cs) * .28).toFixed(3) };
      prev = A;
      return o;
    });
    const zL = (N - L.i) * GAP, zR = (L.i + 1) * GAP;
    return {
      strips,
      root: `${deep ? '' : 'perspective(3200px) '}translateZ(${(zL + (zR - zL) * th / 180 + .8).toFixed(2)}px)`,
      castL: L.i === N - 1 ? 0 : +(sn * (th < 90 ? 1 : .45)).toFixed(3),
      castR: L.i === 0 ? 0 : +(sn * (th > 90 ? 1 : .45)).toFixed(3),
    };
  }
  function setTheta(t) {
    const th = turning.th = clamp(t, 0, 180), p = bend(th);
    turning.fx.strips.forEach((st, k) => {
      const o = p.strips[k];
      st.s.style.transform = o.t;
      st.fs.style.opacity = o.f;
      st.bs.style.opacity = o.b;
    });
    turning.fx.root.style.transform = p.root;
    castL.style.opacity = p.castL;
    castR.style.opacity = p.castR;
  }
  // hand a list of poses to the compositor, one animation for each moving part
  function play(ps, o) {
    const { fx } = turning, run = [];
    const add = (el, key, get) => run.push(el.animate({ [key]: ps.map(get) }, o));
    add(fx.root, 'transform', p => p.root);
    fx.strips.forEach((st, k) => {
      add(st.s, 'transform', p => p.strips[k].t);
      add(st.fs, 'opacity', p => p.strips[k].f);
      add(st.bs, 'opacity', p => p.strips[k].b);
    });
    add(castL, 'opacity', p => p.castL);
    add(castR, 'opacity', p => p.castR);
    return run;
  }
  /* A dragged page follows the hand through one long animation of the whole turn, which is sped up,
     slowed or reversed toward the pointer some twenty times a second; the compositor draws every frame
     in between. (Setting 3D rotations from script makes Chrome re-sort all layers on every frame.) */
  const PER = 10, SLACK = 40;  // ms of animation per degree; degrees to spare at both ends
  let want = 0;
  function follow() {
    const { hand } = turning, gap = (clamp(want, 0, 180) + SLACK) * PER - hand.run[0].currentTime;
    const rate = Math.abs(gap) < 3 ? 1e-4 : gap / 95;
    if (Math.abs(rate - hand.rate) < .01) return;
    hand.rate = rate;
    for (const a of hand.run) a.updatePlaybackRate(rate);
  }
  function grab() {
    const ps = [];
    for (let d = -SLACK; d <= 180 + SLACK; d += 5) ps.push(bend(clamp(d, 0, 180)));
    const run = play(ps, { duration: (180 + 2 * SLACK) * PER, easing: 'linear', fill: 'both' });
    for (const a of run) { a.currentTime = (turning.th + SLACK) * PER; a.playbackRate = 1e-4; }
    turning.hand = { run, rate: 1e-4, beat: setInterval(follow, 45) };
    follow();
  }
  async function animateTo(target, ms) {
    const { hand } = turning;
    if (hand) {
      clearInterval(hand.beat);
      turning.hand = null;
      turning.th = clamp(hand.run[0].currentTime / PER - SLACK, 0, 180);
    }
    const from = turning.th, dur = reduce ? 1 : Math.max(180, ms * Math.abs(target - from) / 180);
    // a page let go keeps moving and settles; a page turned by a key starts from rest
    const way = hand ? t => 1 - (1 - t) ** 2.6 : ease;
    let run = [];
    if (dur > 1) {
      const n = Math.max(10, Math.ceil(dur / 25)), ps = [];
      for (let j = 0; j <= n; j++) ps.push(bend(from + (target - from) * way(j / n)));
      run = play(ps, { duration: dur, easing: 'linear', fill: 'forwards' });
    }
    hand?.run.forEach(a => a.cancel());
    await Promise.all(run.map(a => a.finished));
    setTheta(target);
    run.forEach(a => a.cancel());
  }
  function finishTurn(done) {
    const { L, fx, dir } = turning;
    if (done) cur += dir;
    turning = null;
    castL.style.opacity = castR.style.opacity = 0;
    placeLeaves();
    // the same copy now waits to turn the page back
    if (deep) fx.root.remove(); else pool.set(L.i, fx);
    for (const f of pool.values()) park(f);
    if (queued) {
      const q = queued;
      queued = 0;
      requestAnimationFrame(() => turn(q, 700));
    } else copySoon();
  }
  let queued = 0, jumping = false;
  async function turn(dir, ms = 1000) {
    if (turning) { queued = dir; return; }
    const i = dir > 0 ? cur : cur - 1;
    if (jumping || i < 0 || i >= N) return;
    startTurn(i, dir);
    await animateTo(dir > 0 ? 180 : 0, ms);
    finishTurn(true);
  }
  // closing swings the whole read half over at once, as a hand closes a book
  async function closeBook() {
    if (turning || jumping || !cur) return;
    if (cur === 1) return turn(-1);
    jumping = true;
    select(null);
    dropCopies();
    const read = leaves.slice(0, cur), was = cur;
    cur = 0;
    placeLeaves();
    const eye = deep ? '' : 'perspective(3200px) ';
    const run = read.filter(L => deep || L.i === 0 || L.i >= was - 2).map(L => {
      L.el.style.visibility = '';
      const at = k => `${eye}translateZ(${((L.i + 1) * GAP * (1 - k) + (N - L.i) * GAP * k).toFixed(2)}px) rotateY(${(180 * (1 - k)).toFixed(2)}deg)`;
      return L.el.animate({ transform: Array.from({ length: 41 }, (_, j) => at(ease(j / 40))) }, { duration: reduce ? 1 : 950 });
    });
    await Promise.all(run.map(a => a.finished));
    jumping = false;
    showNear();
    copySoon();
  }

  /* ---------- modes, hints, tray ---------- */
  let mode = 'turn', cat = 'all', sel = null;
  function updateHint() {
    const S = (window.BOOK && window.BOOK.site) || {};
    const t = mode === 'stick' ? S.hintStick || ''
      : mode === 'orbit' ? S.hintOrbit || ''
      : cur === 0 ? S.hintCover || ''
      : cur === N ? S.hintBack || ''
      : S.hintPage || '';
    if (hint.textContent !== t) hint.textContent = t;
  }
  function setMode(m) {
    mode = m;
    document.body.dataset.m = m;
    bar.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    tray.hidden = m !== 'stick';
    if (m === 'stick' && !thumbsEl.childElementCount) renderThumbs();
    if (m !== 'stick') select(null);
    updateHint();
  }
  function renderCats() {
    catsEl.innerHTML = CATS.map(([k, n]) => `<button type="button" data-c="${k}"${k === cat ? ' class="on"' : ''}>${n}</button>`).join('');
  }
  function renderThumbs() {
    thumbsEl.replaceChildren(...Object.values(TYPES)
      .filter(d => d.tray !== false && (cat === 'all' || d.c === cat))
      .map(d => {
        const th = document.createElement('div');
        th.className = 'th';
        th.dataset.t = d.id;
        const tw = document.createElement('div');
        tw.className = 'tw';
        const el = scrapEl({ id: 'th', t: d.id, x: 0, y: 0, r: 0, s: 1, z: 1, tx: '' });
        el.style.transform = 'none';
        tw.append(el);
        const k = Math.min(52 / d.w, 52 / (d.h || d.w));
        tw.style.transform = `translate(-50%,-50%) scale(${k})`;
        th.append(tw);
        return th;
      }));
    thumbsEl.scrollLeft = 0;
  }
  catsEl.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    cat = b.dataset.c;
    renderCats();
    renderThumbs();
  });

  /* ---------- selection & actions ---------- */
  const scrapNode = (f, id) => faceById[f]?.querySelector(`:scope > .sc > .scrap[data-id="${id}"]`);
  const selObj = () => sel && state[sel.f].find(o => o.id === sel.id);
  function select(f, id) {
    sel = f ? { f, id } : null;
    markSel();
  }
  function markSel() {
    document.querySelectorAll('.scrap.sel').forEach(e => e.classList.remove('sel'));
    const el = sel && scrapNode(sel.f, sel.id);
    if (!el) { sel = null; acts.hidden = true; return; }
    el.classList.add('sel');
    acts.hidden = false;
    $('#act-edit').hidden = !TYPES[el.dataset.t].edit;
  }
  function editScrap() {
    if (!sel) return;
    const { f, id } = sel;
    const ed = scrapNode(f, id)?.querySelector('.ed');
    if (!ed) return;
    ed.contentEditable = 'true';
    ed.focus({ preventScroll: true });
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    ed.addEventListener('blur', () => {
      ed.contentEditable = 'false';
      staleCopy(f);
      const o = state[f].find(q => q.id === id);
      const tx = ed.innerText.trim();
      if (o && o.tx !== tx) {
        snapshot(f);
        o.tx = tx;
        saved[f] = state[f];
        persist();
      }
    }, { once: true });
  }
  function removeSel() {
    const o = selObj();
    if (!o) return;
    const f = sel.f;
    snapshot(f);
    state[f] = state[f].filter(q => q !== o);
    sel = null;
    commit(f);
  }
  acts.addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a, o = selObj();
    if (!a || !o) return;
    if (a === 'edit') return editScrap();
    if (a === 'remove') return removeSel();
    const list = state[sel.f];
    snapshot(sel.f);
    if (a === 'ccw') o.r -= 15;
    else if (a === 'cw') o.r += 15;
    else if (a === 'smaller') o.s = Math.max(.3, +(o.s / 1.12).toFixed(3));
    else if (a === 'larger') o.s = Math.min(3, +(o.s * 1.12).toFixed(3));
    else if (a === 'fwd') o.z = maxZ(list) + 1;
    else if (a === 'back') o.z = Math.min(...list.map(q => q.z)) - 1;
    commit(sel.f);
  });

  /* ---------- dragging scraps out of the tray ---------- */
  const ghost = document.createElement('div');
  ghost.id = 'ghost';
  ghost.hidden = true;
  document.body.append(ghost);
  let td = null;
  function faceMap(face) {
    const p = [...face.querySelectorAll(':scope > .mk')].map(m => {
      const r = m.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    });
    const w = face.offsetWidth, h = face.offsetHeight;
    const q = [[0, 0], [w, 0], [0, h], [w, h]];
    const A = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = p[i], [u, v] = q[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) {
      let m = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      [A[c], A[m]] = [A[m], A[c]];
      for (let r = 0; r < 8; r++) {
        if (r === c || !A[c][c]) continue;
        const k = A[r][c] / A[c][c];
        for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j];
      }
    }
    const g = A.map((row, i) => row[8] / row[i]);
    return (x, y) => {
      const d = g[6] * x + g[7] * y + 1;
      return [(g[0] * x + g[1] * y + g[2]) / d, (g[3] * x + g[4] * y + g[5]) / d];
    };
  }
  function moveGhost(x, y) {
    ghost.style.transform = `translate(${x}px,${y}px) scale(${fit * C.z}) rotate(${td.r}deg) translate(-50%,-50%)`;
  }
  thumbsEl.addEventListener('pointerdown', e => {
    const th = e.target.closest('.th');
    if (!th || e.button > 0) return;
    td = { t: th.dataset.t, x0: e.clientX, y0: e.clientY, id: e.pointerId, on: false, touch: e.pointerType === 'touch', r: Math.round(Math.random() * 14 - 7) };
    if (!td.touch) e.preventDefault();
  });
  addEventListener('pointermove', e => {
    if (!td || e.pointerId !== td.id) return;
    const dx = e.clientX - td.x0, dy = e.clientY - td.y0;
    if (!td.on && (td.touch ? dy < -10 && Math.abs(dy) > Math.abs(dx) : Math.hypot(dx, dy) > 5)) {
      td.on = true;
      hold(true);
      const el = scrapEl({ id: 'ghost', t: td.t, x: 0, y: 0, r: 0, s: 1, z: 1, tx: '' });
      el.style.transform = 'none';
      ghost.replaceChildren(el);
      ghost.hidden = false;
    }
    if (td.on) moveGhost(e.clientX, e.clientY);
  });
  const dropTray = e => {
    if (!td || e.pointerId !== td.id) return;
    const t = td;
    td = null;
    hold(false);
    ghost.hidden = true;
    if (!t.on || e.type === 'pointercancel') return;
    const face = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.face');
    if (!face || !canStick(face) || turning) return;
    const f = face.dataset.face;
    const [x, y] = faceMap(face)(e.clientX, e.clientY);
    snapshot(f);
    const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    state[f].push({ id, t: t.t, x: Math.round(clamp(x, 0, face.offsetWidth)), y: Math.round(clamp(y, 0, face.offsetHeight)), r: t.r, s: 1, z: maxZ(state[f]) + 1, tx: '' });
    commit(f);
    select(f, id);
  };
  addEventListener('pointerup', dropTray);
  addEventListener('pointercancel', dropTray);

  /* ---------- pointer on the stage ---------- */
  const ptrs = new Map();
  // the glove closes while something is held: a clear sheet over the page carries that cursor, which
  // costs nothing (a class on <html> would restyle every element just as the drag begins)
  const grip = document.createElement('div');
  grip.id = 'grip';
  grip.hidden = true;
  document.body.append(grip);
  function hold(on) { if (grip.hidden === on) grip.hidden = !on; }
  let drag = null, pinch = null;
  function startPinch() {
    if (drag?.k === 'page' && drag.started && turning) {
      animateTo(drag.dir > 0 ? 0 : 180, 300).then(() => finishTurn(false));
    }
    drag = null;
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: C.z, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, px: C.px, py: C.py };
  }
  function movePinch() {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const nz = clamp(pinch.z * d / pinch.d, .4, 6), k = nz / pinch.z;
    const ox = pinch.mx - innerWidth / 2, oy = pinch.my - cy;
    C.z = nz;
    C.px = ox - (ox - pinch.px) * k + (mx - pinch.mx);
    C.py = oy - (oy - pinch.py) * k + (my - pinch.my);
    applyCam();
  }
  stage.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const editing = document.activeElement?.isContentEditable;
    if (e.target.closest('[contenteditable=true]')) return;
    if (e.target.closest('a[href]')) return; // let links on the pages open
    if (editing) document.activeElement.blur();
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    try { stage.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (ptrs.size === 2) return startPinch();
    if (ptrs.size > 2) return;
    const x = e.clientX, y = e.clientY;
    if (mode === 'orbit') {
      drag = { k: 'orbit', x, y };
      return;
    }
    const face = e.target.closest('.face');
    if (mode === 'stick') {
      const sc = e.target.closest('.scrap');
      if (sc && face && canStick(face) && !turning) {
        const f = face.dataset.face;
        select(f, sc.dataset.id);
        const o = selObj();
        if (o) {
          const map = faceMap(face), [fx, fy] = map(x, y);
          drag = { k: 'scrap', f, o, el: sc, map, fw: face.offsetWidth, fh: face.offsetHeight, x, y, dx: o.x - fx, dy: o.y - fy, before: clone(state[f]), moved: false };
          return;
        }
      }
      select(null);
    } else if (face && !turning && !jumping) {
      const li = +face.dataset.leaf, side = face.dataset.side;
      const dir = side === 'front' && li === cur && cur < N ? 1 : side === 'back' && li === cur - 1 ? -1 : 0;
      if (dir) {
        const m = [...face.querySelectorAll(':scope > .mk')].map(r => { const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
        const vx = m[1][0] - m[0][0], vy = m[1][1] - m[0][1], pw = Math.hypot(vx, vy) || 1;
        drag = { k: 'page', dir, x, y, ax: vx / pw, ay: vy / pw, pw, hist: [], started: false };
        return;
      }
    }
    drag = { k: 'pan', x, y, px: C.px, py: C.py };
  });
  stage.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch) return movePinch();
    if (!drag) return;
    const x = e.clientX, y = e.clientY, dx = x - drag.x, dy = y - drag.y;
    if (drag.k !== 'page' && drag.k !== 'scrap') hold(true);
    if (drag.k === 'orbit') {
      C.rz += dx * .3;
      C.rx = clamp(C.rx - dy * .3, -25, 82);
      drag.x = x;
      drag.y = y;
      applyCam();
    } else if (drag.k === 'pan') {
      C.px = drag.px + dx;
      C.py = drag.py + dy;
      applyCam();
    } else if (drag.k === 'scrap') {
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      if (!drag.moved) { drag.moved = true; hold(true); snapshot(drag.f, drag.before); }
      const [fx, fy] = drag.map(x, y);
      drag.o.x = Math.round(clamp(fx + drag.dx, 0, drag.fw));
      drag.o.y = Math.round(clamp(fy + drag.dy, 0, drag.fh));
      pose(drag.el, drag.o);
    } else if (drag.k === 'page') {
      const d = dx * drag.ax + dy * drag.ay;
      if (!drag.started) {
        if (Math.abs(d) < 6 || turning) return;
        drag.started = true;
        hold(true);
        startTurn(drag.dir > 0 ? cur : cur - 1, drag.dir);
        want = turning.th;
        grab();
      }
      want = drag.dir > 0 ? d / drag.pw * 105 : 180 + d / drag.pw * 105;
      drag.hist.push([performance.now(), d]);
      if (drag.hist.length > 6) drag.hist.shift();
    }
  });
  async function releasePage(d, e) {
    if (!d.started) {
      if (e.type !== 'pointercancel') turn(d.dir);
      return;
    }
    if (!turning) return;
    const h = d.hist;
    let v = 0;
    if (h.length > 1) v = (h[h.length - 1][1] - h[0][1]) / Math.max(1, h[h.length - 1][0] - h[0][0]);
    const th = clamp(want, 0, 180);
    const done = d.dir > 0 ? th > 90 || (v > .35 && th > 8) : th < 90 || (v < -.35 && th < 172);
    await animateTo(done === d.dir > 0 ? 180 : 0, 800);
    finishTurn(done);
  }
  const endPtr = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    hold(false);
    if (pinch) {
      if (ptrs.size < 2) pinch = null;
      return;
    }
    const d = drag;
    drag = null;
    if (!d) return;
    if (d.k === 'scrap' && d.moved) commit(d.f);
    if (d.k === 'page') releasePage(d, e);
  };
  stage.addEventListener('pointerup', endPtr);
  stage.addEventListener('pointercancel', endPtr);
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)));
  }, { passive: false });
  stage.addEventListener('dblclick', e => {
    if (mode !== 'stick') return;
    const at = document.elementFromPoint(e.clientX, e.clientY); // the stage holds the pointer, so ask what is under it
    const sc = at?.closest('.scrap'), face = at?.closest('.face');
    if (!sc || !face || !canStick(face) || !TYPES[sc.dataset.t].edit) return;
    select(face.dataset.face, sc.dataset.id);
    editScrap();
  });

  /* ---------- buttons & keys ---------- */
  bar.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.m) setMode(b.dataset.m);
    else if (b.id === 'zin') zoomBtn(1.3);
    else if (b.id === 'zout') zoomBtn(1 / 1.3);
    else if (b.id === 'front') front();
    else if (b.id === 'close') closeBook();
  });
  addEventListener('keydown', e => {
    const a = document.activeElement;
    if (a?.isContentEditable) {
      if (e.key === 'Escape') a.blur();
      return;
    }
    if (e.key === 'ArrowLeft') turn(1);
    else if (e.key === 'ArrowRight') turn(-1);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) removeSel();
    else if (e.key === 'Escape') select(null);
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    else if (e.key === '+' || e.key === '=') zoomBtn(1.3);
    else if (e.key === '-') zoomBtn(1 / 1.3);
  });
  const ro = new ResizeObserver(fitView);
  ro.observe(document.documentElement);

  /* ---------- start ---------- */
  window.claude?.hot?.snapshot?.(() => ({ cur, mode, C: { ...C } }));
  const boot = data => {
    cur = clamp((data && data.cur) | 0, 0, N);
    if (data && data.C) Object.assign(C, data.C);
    shiftEl.style.transition = gs.style.transition = 'none';
    placeLeaves();
    renderCats();
    setMode(data && data.mode || 'turn');
    fitView();
    requestAnimationFrame(() => requestAnimationFrame(() => { shiftEl.style.transition = gs.style.transition = ''; }));
    copySoon(500);
  };
  window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
}
