// Poster e statistiche della sfida in PDF: pagine disegnate su canvas a 300 dpi (A4) e impacchettate senza librerie.
window.POSTER = async G => {
  const W = 1240, H = 1754, K = 2, IK = '#23241f', GI = '#ffcc18', CH = '#f6f8f1', LI = '#d5d9c9', SO = '#575a4e', HF = '"Sofia Sans Extra Condensed","Arial Narrow",Impact,sans-serif', BF = '"Sofia Sans",Arial,sans-serif';
  const { pn, col, prof, total, best, sp, all, Z, counts, pts, fmt, src } = G, P = ['a', 'b'], A = { a: best('a'), b: best('b') }, S = { a: total('a'), b: total('b') }, foto = G.live(), C = { a: col('a'), b: col('b') };
  await Promise.all([document.fonts.load('800 60px "Sofia Sans Extra Condensed"'), document.fonts.load('400 20px "Sofia Sans"'), document.fonts.load('800 20px "Sofia Sans"')]).catch(() => {});
  const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W * K; cv.height = H * K; const pagine = [];
  const carica = u => new Promise(ok => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => ok(null); m.src = u; });
  const svg = async (s, w, h) => { const u = URL.createObjectURL(new Blob([s.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w * K}" height="${h * K}" `)], { type: 'image/svg+xml' })), m = await carica(u); setTimeout(() => URL.revokeObjectURL(u), 5000); return m; };
  const T = (t, X, Y, s, o = {}) => { x.font = `${o.w || (o.h ? 800 : 400)} ${s}px ${o.h ? HF : BF}`; x.fillStyle = o.c || IK; x.textAlign = o.al || 'left'; t = String(t); if (o.max && x.measureText(t).width > o.max) { while (t.length > 2 && x.measureText(t + '…').width > o.max) t = t.slice(0, -1); t = t.trimEnd() + '…'; } x.fillText(t, X, Y); return x.measureText(t).width; };
  const R = (X, Y, w, h, c) => { x.fillStyle = c; x.fillRect(X, Y, w, h); }, L = (X, Y, X2, Y2, c = LI, w = 2) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(X, Y); x.lineTo(X2, Y2); x.stroke(); };
  const riempi = (m, X, Y, w, h) => { if (!m) return R(X, Y, w, h, LI); const k = Math.max(w / m.width, h / m.height), a = w / k, b = h / k; x.drawImage(m, (m.width - a) / 2, (m.height - b) / 2, a, b, X, Y, w, h); };
  const nuova = c => { x.setTransform(K, 0, 0, K, 0, 0); R(0, 0, W, H, c); }, chiudi = async () => pagine.push(new Uint8Array(await (await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .9))).arrayBuffer()));
  const testa = t => { nuova('#fff'); R(0, 0, W, 116, GI); T(t, 60, 82, 64, { h: 1 }); T('ZoomDex', W - 60, 80, 40, { h: 1, al: 'right' }); };
  const avatar = { a: await svg(AVATAR.svg(prof('a').v, C.a[3]), 150, 150), b: await svg(AVATAR.svg(prof('b').v, C.b[3]), 150, 150) };
  const giorno = new Date(foto[0].at).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), ora = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  // ---- numeri
  const di = k => foto.filter(c => (c.by || 'a') === k), voti = k => di(k).filter(c => c.j && c.sp), media = v => v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  const tutte = all(), conta = tutte.filter(counts), trovate = conta.filter(s => A.a.has(s.id) || A.b.has(s.id)), perc = (n, d) => d ? Math.round(n / d * 100) : 0;
  const corsa = {}; for (const k of P) { const m = new Map(); let v = 0; corsa[k] = []; for (const c of voti(k)) { const p = pts(c), o = m.get(c.sp) || 0; if (p > o) { v += p - o; m.set(c.sp, p); } corsa[k].push([c.at, v]); } }
  let sorpassi = 0, capo = 0; { const e = P.flatMap(k => corsa[k].map(([t, v]) => [t, k, v])).sort((a, b) => a[0] - b[0]), v = { a: 0, b: 0 }; for (const [, k, n] of e) { v[k] = n; const s = Math.sign(v.a - v.b); if (s && capo && s !== capo) sorpassi++; if (s) capo = s; } }
  const duelli = [...A.a.keys()].filter(i => A.b.has(i)).map(i => ({ i, a: pts(A.a.get(i)), b: pts(A.b.get(i)) })), vinti = { a: duelli.filter(d => d.a > d.b).length, b: duelli.filter(d => d.b > d.a).length };
  const metri = k => { const q = di(k).filter(c => c.x != null); let m = 0; for (let i = 1; i < q.length; i++) m += Math.hypot(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y) / 2.519; return m; };
  const peso = trovate.reduce((a, s) => a + (window.CURIOSITA[s.id]?.kg || 0), 0), pesoT = peso >= 1000 ? (peso / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' t' : Math.round(peso) + ' kg';
  const vince = S.a === S.b ? 'Parità perfetta' : `${pn(S.a > S.b ? 'a' : 'b')} vince di ${fmt(Math.abs(S.a - S.b))} punti`;

  // ---- 1. poster
  nuova(GI); T('ZoomDex', 60, 150, 150, { h: 1 }); T(giorno, W - 60, 96, 30, { al: 'right', w: 800 }); T(`Dalle ${ora(foto[0].at)} alle ${ora(foto[foto.length - 1].at)}`, W - 60, 138, 28, { al: 'right' });
  R(60, 190, 1120, 500, IK); R(68, 198, 1104, 484, CH);
  const ox = await svg(G.ox(S), 440, 271); if (ox) x.drawImage(ox, 400, 411, 440, 271);
  P.forEach((k, i) => { const d = i ? 'right' : 'left', X = i ? W - 100 : 100; if (avatar[k]) x.drawImage(avatar[k], i ? X - 130 : X, 224, 130, 130); T(pn(k), i ? X - 146 : X + 146, 300, 44, { h: 1, al: d, max: 300 }); T(fmt(S[k]), X, 462, 100, { h: 1, al: d, c: C[k][1] }); T(A[k].size + ' specie', X, 508, 28, { al: d }); });
  T(vince, W / 2, 790, 84, { h: 1, al: 'center', max: 1120 });
  const top = []; { const q = P.map(k => [...A[k].values()].filter(c => c.j).sort((a, b) => pts(b) - pts(a))), usate = new Set(); while (top.length < 9 && (q[0].length || q[1].length)) for (const v of q) { const c = v.shift(); if (c && !usate.has(c.sp) && top.length < 9) { usate.add(c.sp); top.push(c); } } }
  if (top.length) { const n = top.length, cc = n < 3 ? n : n < 5 ? 2 : 3, rr = Math.ceil(n / cc), cw = (1120 - 20 * (cc - 1)) / cc, ch = (720 - 20 * (rr - 1)) / rr;
    for (let i = 0; i < n; i++) { const c = top[i], X = 60 + (i % cc) * (cw + 20), Y = 830 + Math.floor(i / cc) * (ch + 20); riempi(await carica(src(c)), X, Y, cw, ch - 46); R(X, Y + ch - 46, cw, 46, C[c.by || 'a'][1]); const f = fmt(pts(c)), w = T(f, X + cw - 12, Y + ch - 12, 32, { h: 1, c: '#fff', al: 'right' }); T(c.name ? `${c.name}, ${sp(c.sp).n.toLowerCase()}` : sp(c.sp).n, X + 12, Y + ch - 12, 32, { h: 1, c: '#fff', max: cw - w - 40 }); } }
  R(60, 1590, 1120, 4, IK); [[perc(trovate.length, conta.length) + '%', 'del parco completato'], [trovate.length, 'specie trovate'], [foto.length, 'foto scattate'], [pesoT, 'di animali incontrati']].forEach(([n, t], i) => { T(n, 60 + i * 285, 1668, 72, { h: 1 }); T(t, 60 + i * 285, 1704, 25, { max: 270 }); });
  await chiudi();

  // ---- 2. statistiche
  testa('La sfida in numeri'); T('Punti nel corso della giornata', 60, 176, 38, { h: 1 });
  { const X = 130, Y = 200, w = 1010, h = 320, t0 = foto[0].at, t1 = Math.max(foto[foto.length - 1].at, t0 + 6e4), mx = Math.max(S.a, S.b, 1000), pa = 10 ** Math.floor(Math.log10(mx)), st = [1, 2, 5, 10].map(q => q * pa / 5).find(q => mx / q <= 5) || pa, px = t => X + (t - t0) / (t1 - t0) * w, py = v => Y + h - v / mx * h;
    for (let v = 0; v <= mx; v += st) { L(X, py(v), X + w, py(v)); T(fmt(Math.round(v)), X - 12, py(v) + 7, 20, { al: 'right', c: SO }); }
    for (let i = 0; i <= 4; i++) T(ora(t0 + (t1 - t0) * i / 4), X + w * i / 4, Y + h + 32, 20, { al: i ? i === 4 ? 'right' : 'center' : 'left', c: SO });
    const fine = {}; P.forEach(k => { x.strokeStyle = C[k][1]; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath(); x.moveTo(px(t0), py(0)); let v = 0; for (const [t, n] of corsa[k]) { x.lineTo(px(t), py(v)); x.lineTo(px(t), py(n)); v = n; } x.lineTo(px(t1), py(v)); x.stroke(); fine[k] = v; });
    P.forEach((k, i) => { const X0 = W - 60 - (1 - i) * 260; R(X0 - 234, 158, 22, 22, C[k][1]); T(pn(k), X0 - 204, 177, 24, { w: 800, max: 190 }); }); }
  T('Voto medio sulle foto migliori', 60, 636, 38, { h: 1 });
  [['posa', 'Posa'], ['grand', 'Grandezza'], ['inq', 'Inquadratura'], ['luce', 'Luce']].forEach(([q, n], i) => { const Y = 672 + i * 84; T(n, 60, Y + 32, 24, { w: 800 }); P.forEach((k, j) => { const v = media([...A[k].values()].filter(c => c.j).map(c => c.j[q])), y = Y + j * 32; R(220, y, 280, 24, LI); R(220, y, 2.8 * v, 24, C[k][1]); T(Math.round(v), 550, y + 20, 22, { al: 'right', w: 800 }); }); });
  T('Habitat completati', 640, 636, 38, { h: 1 });
  Object.entries(Z).forEach(([z, d], i) => { const q = conta.filter(s => s.z === z), n = q.filter(s => A.a.has(s.id) || A.b.has(s.id)).length, Y = 664 + i * 34; if (!q.length) return; T(d[0], 640, Y + 20, 22, { max: 270 }); R(920, Y + 2, 180, 22, LI); R(920, Y + 2, 180 * n / q.length, 22, IK); T(perc(n, q.length) + '%', 1180, Y + 21, 22, { al: 'right', w: 800 }); });
  T('Testa a testa', 60, 1080, 38, { h: 1 }); P.forEach((k, i) => T(pn(k), [430, 580][i], 1080, 22, { al: 'right', w: 800, c: C[k][1], max: 140 }));
  [['Foto scattate', k => di(k).length], ['Specie fotografate', k => A[k].size], ['Punti medi per foto', k => fmt(Math.round(media(voti(k).map(pts)) / 10) * 10)], ['Duelli vinti', k => `${vinti[k]} su ${duelli.length}`], ['Specie solo sue', k => [...A[k].keys()].filter(i => !A[k === 'a' ? 'b' : 'a'].has(i)).length], ['Epiche o leggendarie', k => [...A[k].keys()].filter(i => sp(i).r > 2).length], ['Strada percorsa', k => { const m = metri(k); return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' km'; }]]
    .forEach(([n, f], i) => { const Y = 1124 + i * 50; T(n, 60, Y, 23, { max: 260 }); P.forEach((k, j) => T(f(k), [430, 580][j], Y, 26, { al: 'right', w: 800 })); L(60, Y + 16, 580, Y + 16); });
  T(sorpassi === 1 ? 'Il comando è cambiato una volta.' : sorpassi ? `Il comando è cambiato ${sorpassi} volte.` : 'Il comando non è mai cambiato.', 60, 1500, 24, { w: 800 });
  T('Primati', 640, 1080, 38, { h: 1 }); const V = foto.filter(c => c.j && c.sp && c.j.vera !== false), max = f => V.reduce((m, c) => !m || f(c) > f(m) ? c : m, null), vic = duelli.slice().sort((a, b) => Math.abs(a.a - a.b) - Math.abs(b.a - b.b)), et = i => sp(i).n;
  const primi = V.length ? [['Foto della giornata', max(pts), c => fmt(pts(c)) + ' punti'], ['Posa migliore', max(c => c.j.posa), c => c.j.posa + ' su 100'], ['Più da vicino', max(c => c.j.grand), c => c.j.grand + ' su 100'], ['Più affollata', max(c => c.j.n), c => (c.j.n > 1 ? 'almeno ' : '') + c.j.n + (c.j.n > 1 ? ' animali' : ' animale')], ['Prima foto', foto.find(c => c.sp), c => ora(c.at)]] : [];
  let Y = 1108; for (const [n, c, f] of primi) { if (!c) continue; riempi(await carica(src(c)), 640, Y, 84, 66); T(n, 740, Y + 24, 20, { c: SO }); T(et(c.sp), 740, Y + 54, 30, { h: 1, max: 250 }); T(f(c), 1180, Y + 24, 20, { al: 'right', w: 800 }); T(pn(c.by || 'a'), 1180, Y + 52, 20, { al: 'right', w: 800, c: C[c.by || 'a'][1], max: 170 }); Y += 78; }
  if (vic.length) T(`Duello più combattuto: ${et(vic[0].i)}, ${fmt(Math.abs(vic[0].a - vic[0].b))} punti di differenza.`, 60, 1546, 24, { max: 1120 });
  if (vic.length > 1) { const u = vic[vic.length - 1]; T(`Duello più netto: ${et(u.i)}, ${fmt(Math.abs(u.a - u.b))} punti a favore di ${pn(u.a > u.b ? 'a' : 'b')}.`, 60, 1586, 24, { max: 1120 }); }
  T(`Se saliste tutti su una bilancia: un adulto per ogni specie trovata farebbe circa ${pesoT}.`, 60, 1626, 24, { max: 1120 });
  T('Pesi tipici ricavati da Wikipedia. Distanze in linea d\'aria fra i punti segnati sulla mappa: la strada vera è più lunga.', 60, 1700, 18, { c: SO }); await chiudi();

  // ---- 3. mappa
  testa('Dove li avete trovati'); { const w = 960, h = w * 1.58, X = 140, Y0 = 150, m = await svg(`<svg viewBox="0 530 1000 1580">${G.BG}</svg>`, w, h), q = foto.filter(c => c.x != null); if (m) x.drawImage(m, X, Y0, w, h); x.strokeStyle = IK; x.lineWidth = 6; x.strokeRect(X, Y0, w, h);
    for (const [n, a, b] of G.LAB) { const u = X + a * w / 1000, v = Math.max(Y0 + 32, Y0 + (b - 530) * h / 1580); x.font = `800 21px ${BF}`; x.textAlign = 'center'; x.lineWidth = 6; x.lineJoin = 'round'; x.strokeStyle = '#f6f3dc'; x.strokeText(n, u, v); x.fillStyle = '#1d3b2a'; x.fillText(n, u, v); }
    for (const c of q) { const cx = X + c.x * w / 1000, cy = Y0 + (c.y - 530) * h / 1580, i = await carica(src(c)); x.save(); x.beginPath(); x.arc(cx, cy, 25, 0, 7); x.fillStyle = C[c.by || 'a'][1]; x.fill(); x.beginPath(); x.arc(cx, cy, 20, 0, 7); x.clip(); riempi(i, cx - 20, cy - 20, 40, 40); x.restore(); }
    P.forEach((k, i) => { R(140 + i * 300, 1700, 22, 22, C[k][1]); T(pn(k), 172 + i * 300, 1719, 24, { w: 800, max: 250 }); }); T('Contorno: dati © OpenStreetMap contributors', 1100, 1719, 18, { al: 'right', c: SO }); }
  await chiudi();

  // ---- 4. tutte le specie
  testa('Specie per specie'); { const q = tutte.filter(s => A.a.has(s.id) || A.b.has(s.id) || counts(s)), rig = Math.max(40, Math.ceil(q.length / 2)), al = Math.min(38, 1540 / rig); [0, 1].forEach(c => P.forEach((k, j) => T(pn(k), 60 + c * 580 + [430, 540][j], 158, 19, { al: 'right', w: 800, c: C[k][1], max: 100 })));
    q.forEach((s, i) => { const X = 60 + (i >= rig ? 580 : 0), y = 192 + (i % rig) * al, a = A.a.get(s.id), b = A.b.get(s.id), pa = a ? pts(a) : -1, pb = b ? pts(b) : -1; T(String(tutte.indexOf(s) + 1).padStart(3, '0'), X, y, 18, { c: SO }); T(s.n, X + 46, y, 21, { w: a || b ? 800 : 400, c: a || b ? IK : SO, max: 280 }); [[pa, 430, pa > pb, 'a'], [pb, 540, pb > pa, 'b']].forEach(([v, dx, w, k]) => T(v < 0 ? '' : fmt(v), X + dx, y, 20, { al: 'right', w: w ? 800 : 400, c: w ? C[k][1] : IK })); L(X, y + al * .3, X + 540, y + al * .3, LI, 1); }); }
  await chiudi();

  // ---- PDF
  const en = new TextEncoder(), pezzi = [], pos = []; let len = 0; const add = b => { b = typeof b === 'string' ? en.encode(b) : b; pezzi.push(b); len += b.length; }, obj = (n, f) => { pos[n] = len; add(n + ' 0 obj\n'); f(); add('\nendobj\n'); };
  add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10])); obj(1, () => add('<</Type/Catalog/Pages 2 0 R>>')); obj(2, () => add(`<</Type/Pages/Count ${pagine.length}/Kids[${pagine.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`));
  pagine.forEach((j, i) => { const n = 3 + i * 3, c = 'q 595.28 0 0 841.89 0 0 cm /I Do Q'; obj(n, () => add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`)); obj(n + 1, () => add(`<</Length ${c.length}>>stream\n${c}\nendstream`)); obj(n + 2, () => { add(`<</Type/XObject/Subtype/Image/Width ${W * K}/Height ${H * K}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`); add(j); add('\nendstream'); }); });
  const xr = len; add(`xref\n0 ${pos.length}\n0000000000 65535 f \n` + pos.slice(1).map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size ${pos.length}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`);
  return { pdf: new Blob(pezzi, { type: 'application/pdf' }), prima: new Blob([pagine[0]], { type: 'image/jpeg' }), pagine: pagine.length };
};
