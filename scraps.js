/* Scrap catalog (everything you can stick on a page) and the starting
   layout of each page. Positions are in page pixels (a page is 420 x 580;
   covers and endpapers are 430 x 600), x from the page's left edge. */
window.SCRAPS = (() => {
  const AR = s => String(s);

  // deterministic barcode stripes
  const bars = seed => {
    let s = 0;
    for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const st = [];
    let x = 0;
    while (x < 100) {
      const w = 0.7 + rnd() * 2.4, g = 0.7 + rnd() * 2;
      st.push(`#151515 ${x.toFixed(2)}% ${(x + w).toFixed(2)}%`, `transparent ${(x + w).toFixed(2)}% ${(x + w + g).toFixed(2)}%`);
      x += w + g;
    }
    return `linear-gradient(90deg,${st.join(',')})`;
  };

  // pinking-shear edge for fabric
  const pinked = (w, h, t = 8) => {
    const p = [], a = t / 2, z = v => Math.round(v / t) % 2 ? a : 0;
    for (let x = 0; x <= w; x += t) p.push([x, z(x)]);
    for (let y = t; y <= h; y += t) p.push([w - z(y), y]);
    for (let x = w - t; x >= 0; x -= t) p.push([x, h - z(x)]);
    for (let y = h - t; y > 0; y -= t) p.push([z(y), y]);
    return `polygon(${p.map(([x, y]) => `${x}px ${y}px`).join(',')})`;
  };

  const T = {};
  const add = (id, c, w, h, html, o = {}) => { T[id] = { id, c, w, h, html, ...o }; };
  const img = (id, c, w) => add(id, c, w, 0, () => `<img src="assets/${id}.webp" alt="">`, { img: true });

  // ---- tapes
  [['tape-green', 't-green', 170, 38], ['tape-pink', 't-pink', 150, 34], ['tape-gg', 't-gg', 180, 40],
   ['tape-gr', 't-gr', 160, 36], ['tape-dots', 't-dots', 150, 34], ['tape-stripe', 't-stripe', 150, 32]]
    .forEach(([id, cl, w, h]) => add(id, 'tapes', w, h, () => `<i class="tape ${cl}"></i>`));
  add('tape-kraft', 'tapes', 180, 38, () => `<i class="tape t-kraft">خطوة بخطوة</i>`);

  // ---- labels & notes
  [['note-y', '#ffe97c'], ['note-p', '#ffc6da'], ['note-m', '#c4f0d2'], ['note-b', '#c6e4ff']]
    .forEach(([id, c]) => add(id, 'notes', 170, 170, () => `<div class="note" style="--c:${c}"><div class="ed" data-ph="اكتب هنا…"></div></div>`, { edit: true }));
  add('lesson', 'notes', 340, 131, o => `<div class="lc v${(o.v | 0) % 3}"><b class="kick">الدرس</b><div class="ed" data-ph="عنوان الدرس"></div></div>`, { edit: true });
  add('lined', 'notes', 250, 160, () => `<div class="ln"><div class="ed" data-ph="اكتب هنا…"></div></div>`, { edit: true });
  add('grid', 'notes', 180, 200, () => `<div class="gp"><div class="ed" data-ph="فكرة…"></div></div>`, { edit: true });
  add('label', 'notes', 170, 58, () => `<div class="lb"><div class="ed" data-ph="ملاحظة"></div></div>`, { edit: true });
  add('plate', 'notes', 240, 150, () => `<div class="pl"><div><small>هذا الدفتر ملك</small><div class="ed" data-ph="اسمك هنا"></div></div></div>`, { edit: true });
  add('tag', 'notes', 120, 190, () => `<div class="htw"><svg viewBox="0 0 60 96"><path d="M30 92C8 64 54 42 24 2" fill="none" stroke="#d63a3a" stroke-width="1.6"/></svg><div class="ht"><b>مهم</b><small>اقرأ هذا أولًا</small><i class="bars" style="background:${bars('tag')}"></i></div><i class="ring"></i></div>`);

  // ---- tickets & receipts
  const plane = `<svg viewBox="0 0 24 24"><path transform="rotate(-90 12 12)" fill="#e2457f" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>`;
  add('pass', 'tickets', 310, 126, () => `<div class="pass"><div class="pm"><div class="hd">بطاقة صعود</div><div class="rt"><span><i>من</i>الصفر</span>${plane}<span><i>إلى</i>الاحتراف</span></div><div class="mt"><span><i>الرحلة</i>AI-101</span><span><i>البوابة</i>${AR(1)}</span><span><i>المقعد</i>أنت</span></div></div><div class="stub"><i>قسيمة</i><b>AI</b><i class="bars" style="background:${bars('pass')}"></i></div></div>`);
  add('ticket-red', 'tickets', 230, 92, () => `<div class="tk" style="--c:#e8412c;--f:#fff6ec"><div><b>تذكرة دخول</b><small>رحلة التعلّم · لشخص واحد</small><span class="no">№ ${AR('0001')}</span></div></div>`);
  add('ticket-neon', 'tickets', 230, 92, () => `<div class="tk" style="--c:#62f056;--f:#0c0c0c"><div><b>تذكرة</b><small>الدرس الأول · الصف الأمامي</small><span class="no">№ ${AR('0042')}</span></div></div>`);
  add('receipt', 'tickets', 170, 330, () => `<div class="rc"><b>متجر الأفكار</b><small>فاتورة رقم ${AR('0017')}</small><hr>${
    [['فضول', 1], ['أسئلة كثيرة', 7], ['تجربة', 3], ['خطأ مفيد', 5], ['صبر', 1]]
      .map(([a, b]) => `<p><span>${a}</span><span>×${AR(b)}</span></p>`).join('')
  }<hr><p class="tot"><span>المجموع</span><span>مهارة جديدة</span></p><i class="bars" style="background:${bars('rc')}"></i></div>`);
  add('barcode', 'tickets', 170, 90, () => `<div class="bc"><i class="bars" style="background:${bars('bc')}"></i><span>${AR(0)} ← ${AR(100)}</span></div>`);

  // ---- envelopes
  add('env-pink', 'env', 230, 150, () => `<div class="env pink"></div>`);
  add('env-air', 'env', 250, 160, () => `<div class="env air"><span class="air">بريد جوي</span><div class="to ed" data-ph="إلى: …"></div></div>`, { edit: true });
  add('env-kraft', 'env', 220, 140, () => `<div class="env kraft"></div>`);

  // ---- stamps
  img('sp-robot', 'stamps', 112); img('sp-bulb', 'stamps', 108); img('sp-rose', 'stamps', 108);
  let ring = 0;
  add('ink-made', 'stamps', 150, 150, () => `<div class="ink"><svg viewBox="0 0 200 200"><defs><path id="ring-${++ring}" d="M100 100m-80 0a80 80 0 1 1 160 0a80 80 0 1 1-160 0"/></defs><g fill="none" stroke="#d8352c"><circle cx="100" cy="100" r="95" stroke-width="5"/><circle cx="100" cy="100" r="66" stroke-width="2"/></g><text font-family="KO Media" font-weight="700" font-size="17" fill="#d8352c"><textPath href="#ring-${ring}" startOffset="50%" text-anchor="middle">صُنع بعناية · خطوة بخطوة · من الصفر إلى الاحتراف ·</textPath></text><text x="100" y="114" text-anchor="middle" font-family="KO Media" font-weight="500" font-size="42" fill="#d8352c">AI</text></svg></div>`);
  add('ink-done', 'stamps', 170, 84, () => `<div class="ink"><svg viewBox="0 0 170 84"><rect x="3" y="3" width="164" height="78" rx="8" fill="none" stroke="#2457c5" stroke-width="4"/><rect x="10" y="10" width="150" height="64" rx="4" fill="none" stroke="#2457c5" stroke-width="1.5"/><text x="102" y="55" text-anchor="middle" font-family="KO Media" font-weight="700" font-size="32" fill="#2457c5">أُنجِز</text><path d="M28 42l10 11 20-24" fill="none" stroke="#2457c5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`);
  add('ink-level', 'stamps', 180, 100, () => `<div class="ink"><svg viewBox="0 0 180 100"><ellipse cx="90" cy="50" rx="86" ry="46" fill="none" stroke="#c2185b" stroke-width="4"/><text x="90" y="40" text-anchor="middle" font-family="KO Media" font-size="17" fill="#c2185b">المستوى</text><text x="90" y="74" text-anchor="middle" font-family="KO Media" font-weight="700" font-size="28" fill="#c2185b">${AR(0)} ← ${AR(100)}</text></svg></div>`);

  // ---- stickers (die-cut, generated)
  [['st-strawberry', 104], ['st-heart', 100], ['st-star', 100], ['st-robot', 112], ['st-bulb', 96],
   ['st-chat', 104], ['st-apple', 96], ['st-cherry', 96], ['st-brain', 112], ['st-computer', 116]]
    .forEach(([id, w]) => img(id, 'stickers', w));

  // ---- fabric
  add('gh-blue', 'fabric', 180, 220, () => `<div class="gh blue" style="clip-path:${pinked(180, 220)}"></div>`);
  add('gh-pink', 'fabric', 160, 190, () => `<div class="gh pink" style="clip-path:${pinked(160, 190)}"></div>`);
  add('fur-heart', 'fabric', 150, 134, () => `<div class="furh"></div>`);
  [['fb-lace', 150], ['pt-robot', 128], ['pt-heart', 118], ['pt-bolt', 100], ['pt-tree', 132]]
    .forEach(([id, w]) => img(id, 'fabric', w));

  // ---- photos (placeholders until the book's own pictures arrive)
  for (let n = 1; n <= 8; n++) {
    add('pola' + n, 'photos', 190, 236, () => `<div class="pola"><img src="assets/ph${n}.webp" alt=""><div class="ed" data-ph="تعليق"></div></div>`, { edit: true });
    add('print' + n, 'photos', 170, 212, () => `<div class="print"><img src="assets/ph${n}.webp" alt=""></div>`);
  }

  // ---- one-off cards placed in the book (not in the tray)
  const net = (() => {
    const L = [[40, [64, 108, 152]], [89, [52, 88, 124, 160]], [138, [80, 132]]];
    let s = '';
    for (let a = 0; a < 2; a++)
      for (const y1 of L[a][1]) for (const y2 of L[a + 1][1])
        s += `<line x1="${L[a][0]}" y1="${y1}" x2="${L[a + 1][0]}" y2="${y2}" stroke="#1a1a1a" stroke-width=".7"/>`;
    let k = 0;
    for (const [x, ys] of L) for (const y of ys)
      s += `<circle cx="${x}" cy="${y}" r="${k % 3 ? 8 : 10}" fill="${k++ % 2 ? '#f3cd2a' : '#f07fd0'}"/>`;
    return `<svg viewBox="0 0 178 230"><rect x="8" y="30" width="162" height="150" fill="#cfdcec"/>${s}<path d="M150 40l3.5 7.6 8.3.9-6.2 5.6 1.8 8.2-7.4-4.3-7.3 4.3 1.8-8.2-6.2-5.6 8.3-.9z" fill="#111"/><text x="170" y="212" text-anchor="end" font-family="KO Media" font-weight="700" font-size="15" fill="#151515">شبكة عصبية</text></svg>`;
  })();
  add('index', 'cards', 200, 540, () => `<div class="ix"><ol>${
    [['الصفر', 1], ['الأساسيات', 2], ['تعلّم الآلة', 3], ['التطبيق', 4], ['الاحتراف', 5]]
      .map(([a, b]) => `<li>${a} <em>/ ${AR('0' + b)}</em></li>`).join('')
  }</ol><small>رحلة في خمس محطات</small></div>`, { tray: false });
  add('vcard', 'cards', 150, 330, () => `<div class="vc"><div>من الصفر<br>إلى الاحتراف<span>دفتر الرحلة</span></div></div>`, { tray: false });
  add('net', 'cards', 210, 262, () => `<div class="net">${net}</div>`, { tray: false });

  // starting layout: filled by content.js (one card per lesson)
  const layout = {};

  const cats = [['all', 'الكل'], ['photos', 'صور'], ['stamps', 'طوابع'], ['tapes', 'أشرطة'], ['tickets', 'تذاكر وإيصالات'],
    ['notes', 'ملصقات وملاحظات'], ['env', 'أظرف'], ['stickers', 'ستيكرز'], ['fabric', 'قماش']];

  return { types: T, layout, cats, AR };
})();
