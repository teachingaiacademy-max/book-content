/* Builds the book's pages from window.BOOK (content.js): two faces per
   leaf, the front on the left of a spread and the back on the right. */
(() => {
  // the admin page previews its unsaved draft through index.html#preview
  if (location.hash === '#preview') {
    try {
      const d = JSON.parse(localStorage.getItem('ai-book-draft-v2') || 'null')?.data;
      if (d && Array.isArray(d.chapters)) window.BOOK = d;
    } catch { /* no draft */ }
  }
  const B = window.BOOK;
  const S = B.site || {};
  const W = B.words || {};
  const ORD = W.ordinals || [];
  const ord = i => ORD[i] || String(i + 1);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // words around the book
  const setText = (sel, v) => { const el = document.querySelector(sel); if (el && v) el.textContent = v; };
  setText('#top h1', S.title);
  // the book's name in bold, the rest of the line light
  const h1 = document.querySelector('#top h1'), name = `${B.title} `;
  if (h1 && S.title && S.title.startsWith(name)) {
    const b = document.createElement('b');
    b.textContent = B.title;
    h1.replaceChildren(b, ' ' + S.title.slice(name.length));
  }
  for (const k of ['turn', 'stick', 'orbit']) setText(`#bar [data-m="${k}"]`, S[k]);
  setText('#front', S.front);
  setText('#close', S.close);

  const faces = [];          // [id, kind, html]
  const layout = {};
  const face = (id, kind, html = '') => faces.push([id, kind, html]);
  let page = 0;
  const nextPage = () => 'p' + ++page;

  // cover, inside cover, title page
  face('cover', 'cover');
  face('in1', 'end');
  face(nextPage(), 'paper', `<div class="tp"><small>${esc(B.academy)}</small><h2>${esc(B.title).replace(' ', '<br>')}</h2><p>${esc(B.subtitle)}</p></div>`);

  // one spread per chapter: a full green page with its name on the right,
  // then its lessons as sticky notes on the left
  const opener = (kick, title) => `<div class="ch">${kick ? `<b>${esc(kick)}</b>` : ''}<h2>${esc(title)}</h2></div>`;
  const lessons = (count, kicks, titles) => {
    const id = nextPage(), n = titles.length;
    face(id, 'paper', count ? `<h2 class="les">${esc(count)}</h2>` : '');
    const top = 102, room = 442, gap = n > 3 ? 14 : 24;
    const h = Math.min(186, (room - gap * (n - 1)) / Math.max(1, n));
    layout[id] = titles.map((t, j) => ({
      id: `${id}-${j}`, t: 'lesson', v: h < 84 ? 2 : h < 116 ? 1 : 0, h: Math.round(h), k: kicks[j], tx: t,
      x: 210, y: Math.round(top + h / 2 + j * (h + gap)), r: [-.7, .6, -.4][j % 3], s: 1, z: j + 1,
    }));
  };
  (B.chapters || []).forEach((c, i) => {
    face(nextPage(), 'paper green', opener(`${W.chapter || ''} ${ord(i)}`.trim(), c.title));
    const ls = c.lessons || [];
    lessons(c.count, ls.map((_, j) => `${W.lesson || ''} ${j + 1}`.trim()), ls);
  });
  const A = B.appendices;
  if (A && (A.items || []).length) {
    face(nextPage(), 'paper green', opener('', A.title));
    lessons(A.count, A.items.map((_, j) => `${W.appendix || ''} ${ord(j)}`.trim()), A.items);
  }

  // the last page: an empty book-code box, then the practical videos address
  const C = B.code || {};
  const url = String(C.videosUrl || '').trim();
  const link = /^https:\/\//i.test(url)
    ? `<a href="${esc(url)}" target="_blank" rel="noopener" dir="ltr">${esc(url.replace(/^https:\/\//i, '').replace(/\/$/, ''))}</a>`
    : url ? `<span dir="ltr">${esc(url)}</span>` : '<i class="blank"></i>';
  face(nextPage(), 'paper', `<div class="code"><table><tr><th>${esc(C.title)}</th></tr><tr><td></td></tr></table><p class="vid"><b>${esc(C.videosLabel)}</b>${link}</p></div>`);

  // a blank page only if needed so the inside back cover lands on a leaf front
  if (faces.length % 2 === 1) face(nextPage(), 'paper');
  face('in2', 'end');
  face('back', 'cover');

  document.getElementById('faces').innerHTML = faces.map(([id, kind, html]) =>
    `<section data-face="${id}" data-kind="${kind}">${html}</section>`).join('');

  Object.assign(window.SCRAPS.layout, layout);
})();
