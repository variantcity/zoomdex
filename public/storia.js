// Storia per Instagram, 1080 x 1920. Le parti che contano stanno fra 230 e 1590: sopra e sotto l'app mette i suoi comandi.
window.STORIA = async G => {
  const W = 1080, H = 1920, IK = '#23241f', GI = '#ffcc18', CH = '#f6f8f1', SO = '#575a4e', HF = '"Sofia Sans Extra Condensed","Arial Narrow",Impact,sans-serif', BF = '"Sofia Sans",Arial,sans-serif';
  const { pn, col, prof, total, best, sp, all, counts, pts, fmt, src } = G, P = ['a', 'b'], A = { a: best('a'), b: best('b') }, S = { a: total('a'), b: total('b') }, C = { a: col('a'), b: col('b') }, foto = G.live();
  await Promise.all([document.fonts.load('800 60px "Sofia Sans Extra Condensed"'), document.fonts.load('800 20px "Sofia Sans"')]).catch(() => {});
  const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = H;
  const carica = u => new Promise(ok => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => ok(null); m.src = u; });
  const svg = async (s, w, h) => { const u = URL.createObjectURL(new Blob([s.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `)], { type: 'image/svg+xml' })), m = await carica(u); setTimeout(() => URL.revokeObjectURL(u), 5000); return m; };
  // Scrive e, se non ci sta, rimpicciolisce fino a farci stare tutto
  const T = (t, X, Y, s, o = {}) => { const f = () => { x.font = `800 ${s}px ${o.h ? HF : BF}`; }; f(); while (o.max && s > 18 && x.measureText(t).width > o.max) { s--; f(); } x.fillStyle = o.c || IK; x.textAlign = o.al || 'left'; x.fillText(t, X, Y); return x.measureText(t).width; };
  const R = (X, Y, w, h, c) => { x.fillStyle = c; x.fillRect(X, Y, w, h); }, schermo = (X, Y, w, h) => { x.beginPath(); x.roundRect ? x.roundRect(X, Y, w, h, [18, 18, 18, 64]) : x.rect(X, Y, w, h); };
  const riempi = (m, X, Y, w, h, j) => { if (!m) return R(X, Y, w, h, '#d5d9c9'); const k = Math.max(w / m.width, h / m.height), a = w / k, b = h / k; const dove = (v, l, t) => Math.max(0, Math.min(l - t, l * (.5 + (v || 0) * .28) - t / 2)); x.drawImage(m, dove(j?.cx, m.width, a), dove(j?.cy, m.height, b), a, b, X, Y, w, h); };
  R(0, 0, W, H, GI);
  const d = new Date(foto[0].at); T('ZoomDex', 56, 334, 176, { h: 1 }); T(d.toLocaleDateString('it-IT', { weekday: 'long' }), 1020, 262, 44, { h: 1, al: 'right' }); T(d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }), 1020, 326, 64, { h: 1, al: 'right', max: 440 });

  // Podio: le tre foto con più punti. Il gradino ha il colore di chi ha scattato
  const top = P.flatMap(k => [...A[k].values()]).filter(c => c.j).sort((a, b) => pts(b) - pts(a)).slice(0, 3);
  for (const [i, X, Y, g] of [[1, 60, 456, 184], [2, 708, 506, 134], [0, 384, 376, 264]]) { const c = top[i], w = 312, f = 902 - g; if (!c) continue;
    R(X, Y, w, f - Y, IK); riempi(await carica(src(c)), X + 6, Y + 6, w - 12, f - Y - 6, c.j); R(X, f, w, g, C[c.by || 'a'][1]); T(i + 1, X + 18, f + 78, 92, { h: 1, c: '#fff' }); T(fmt(pts(c)), X + w - 18, f + 74, 66, { h: 1, c: '#fff', al: 'right', max: 210 }); T(c.name ? c.name + ', ' + sp(c.sp).n.toLowerCase() : sp(c.sp).n, X + 18, f + 120, 40, { h: 1, c: '#fff', max: w - 36 }); if (i < 2) T('di ' + pn(c.by || 'a'), X + 18, f + (i ? 166 : 178), i ? 40 : 52, { h: 1, c: '#fff', max: w - 36 }); }
  R(60, 902, 960, 10, IK); x.strokeStyle = IK; x.lineWidth = 10;

  // Tabellone: nomi, punti e corna
  schermo(60, 936, 960, 352); x.fillStyle = CH; x.fill(); x.stroke();
  const ox = await svg(G.ox(S), 400, 247); if (ox) x.drawImage(ox, 344, 1041, 392, 242);
  let gr = 118; for (const k of P) { x.font = `800 ${gr}px ${HF}`; while (x.measureText(fmt(S[k])).width > 262) x.font = `800 ${--gr}px ${HF}`; }
  for (const [i, k] of P.entries()) { const X = i ? 984 : 96, al = i ? 'right' : 'left', m = await svg(AVATAR.svg(prof(k).v, C[k][3]), 108, 108); if (m) x.drawImage(m, i ? X - 108 : X, 956, 108, 108); T(pn(k), i ? X - 126 : X + 126, 1030, 60, { h: 1, al, max: 300 }); T(fmt(S[k]), X, 1176, gr, { h: 1, al, c: C[k][1], max: 262 }); T(A[k].size + ' specie', X, 1222, 32, { al, c: SO }); }

  T(S.a === S.b ? 'Parità perfetta' : `${pn(S.a > S.b ? 'a' : 'b')} vince di ${fmt(Math.abs(S.a - S.b))} punti`, W / 2, 1396, 112, { h: 1, al: 'center', max: 960 });
  const conta = all().filter(counts), trov = conta.filter(s => A.a.has(s.id) || A.b.has(s.id)), due = [...A.a.keys()].filter(i => A.b.has(i)), v = f => due.filter(i => f(pts(A.a.get(i)) - pts(A.b.get(i)))).length;
  R(60, 1424, 960, 5, IK); [[Math.round(trov.length / (conta.length || 1) * 100) + '%', 'del parco'], [trov.length, 'specie'], [foto.length, 'foto'], [`${v(d => d > 0)} a ${v(d => d < 0)}`, 'nei duelli']].forEach(([n, t], i) => { T(String(n), 60 + i * 246, 1524, 100, { h: 1, max: 222 }); T(t, 60 + i * 246, 1566, 32); });

  // Le orme degli animali trovati attraversano la storia
  const orme = [...new Set(trov.map(s => s.t))].slice(0, 9), n = Math.max(1, orme.length);
  for (let i = 0; i < 9; i++) { const t = orme[i % n] || 'paw', m = await svg(`<svg viewBox="0 0 40 40" fill="#d9a300" color="#d9a300">${document.getElementById('t-' + t).innerHTML}</svg>`, 92, 92); if (!m) continue; x.save(); x.translate(70 + i * 118, i % 2 ? 1782 : 1690); x.rotate(1.35); x.drawImage(m, -46, -46); x.restore(); }
  return new Promise(ok => cv.toBlob(ok, 'image/jpeg', .93));
};
