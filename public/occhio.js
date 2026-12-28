// L'occhio della giuria: riconosce l'animale e valuta la foto, tutto sul telefono.
// Modello TinyCLIP ViT-40M/32 (licenza MIT) in formato ONNX a 8 bit, eseguito con onnxruntime-web.
importScripts('vendor/ort.wasm.min.js');
ort.env.wasm.wasmPaths = new URL('vendor/', self.location.href).href; ort.env.wasm.numThreads = 1;
const D = 512, L = 224, MEDIA = [.48145466, .4578275, .40821073], DEV = [.26862954, .26130258, .27577711];
let ses, H, pronto;
const vet = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Float32Array(u.buffer); };
const dot = (a, i, b, j) => { let s = 0; for (let k = 0; k < D; k++) s += a[i * D + k] * b[j * D + k]; return s; };
const soft = (v, t = 100) => { const m = Math.max(...v), e = v.map(x => Math.exp((x - m) * t)), s = e.reduce((a, b) => a + b); return e.map(x => x / s); };
async function carica() {
  const t = await (await fetch('modello/testa.json')).json(); H = { ...t }; for (const k of 'WNPCVB') H[k] = vet(t[k]);
  const nome = t.file || 'occhio.bin', quante = t.parti || 3, tot = t.byte || 45329703, parti = []; let n = 0, ultimo = 0;
  const scorta = self.caches && await caches.open('zoomdex-modello-1').catch(() => null);
  for (let i = 0; i < quante; i++) {
    const url = 'modello/' + nome + i; let r = scorta && await scorta.match(url); const nuovo = !r;
    if (nuovo) { r = await fetch(url); if (!r.ok) throw Error('modello'); }
    const rd = r.body.getReader(), inizio = parti.length;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parti.push(value); n += value.length; const p = Math.min(99, Math.round(n / tot * 100)); if (p !== ultimo) postMessage({ carico: ultimo = p }); }
    if (nuovo && scorta) await scorta.put(url, new Response(new Blob(parti.slice(inizio)))).catch(() => {});
  }
  if (scorta) for (const q of await scorta.keys()) if (/\.bin\d$/.test(q.url) && !q.url.includes('/' + nome)) await scorta.delete(q);
  const u = new Uint8Array(n); let o = 0; for (const p of parti) { u.set(p, o); o += p.length; }
  ses = await ort.InferenceSession.create(u, { executionProviders: ['wasm'] });
}
// Viste: centro, immagine intera schiacciata, più una griglia 3x3 di ritagli a metà lato
function viste(im) {
  const w = im.width, h = im.height, q = Math.min(w, h), cv = new OffscreenCanvas(L, L), x = cv.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
  const R = [[(w - q) / 2, (h - q) / 2, q, q], [0, 0, w, h]], cw = w / 2, ch = h / 2;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R.push([c * cw / 2, r * ch / 2, cw, ch]);
  const T = new Float32Array(R.length * 3 * L * L); let g;
  R.forEach((a, i) => { x.drawImage(im, ...a, 0, 0, L, L); const d = x.getImageData(0, 0, L, L).data; if (i === 1) g = d.slice(); for (let p = 0; p < L * L; p++) for (let c = 0; c < 3; c++) T[(i * 3 + c) * L * L + p] = (d[p * 4 + c] / 255 - MEDIA[c]) / DEV[c]; });
  return { T, n: R.length, g };
}
function luce(d) { // nitidezza (laplaciano) ed esposizione
  const g = new Float32Array(L * L); let scuri = 0, chiari = 0; for (let i = 0; i < L * L; i++) { g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]; if (g[i] < 18) scuri++; if (g[i] > 247) chiari++; }
  let s = 0, s2 = 0, n = 0; for (let y = 1; y < L - 1; y++) for (let x = 1; x < L - 1; x++) { const i = y * L + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - L] - g[i + L]; s += l; s2 += l * l; n++; }
  const nit = Math.max(0, Math.min(1, (Math.log10(s2 / n - (s / n) ** 2 + 1) - 1.3) / 1.7)), esp = 1 - Math.min(1, Math.max(0, (scuri + chiari) / (L * L) - .08) * 1.6);
  return Math.round(100 * nit * (.35 + .65 * esp));
}
async function guarda({ im, ricordi, scelta, vicino = {} }) {
  const { T, n, g } = viste(im), U = await ses.run({ x: new ort.Tensor('float32', T, [n, 3, L, L]) }), E = U.e.data, K = H.specie.length, Q = H.neg.length;
  const e = new Float32Array(D); let m = 0; for (let k = 0; k < D; k++) { e[k] = E[k] + E[D + k]; m += e[k] * e[k]; } m = Math.sqrt(m); for (let k = 0; k < D; k++) e[k] /= m;
  // Memoria personale: le foto corrette a mano spingono le specie simili
  const mem = new Float32Array(K); for (const r of ricordi || []) { const i = H.specie.indexOf(r.sp); if (i < 0) continue; const v = r.e instanceof Float32Array ? r.e : Float32Array.from(r.e); mem[i] = Math.max(mem[i], Math.exp(-7 * (1 - dot(e, 0, v, 0)))); }
  const logit = (V, i, k) => [...Array(K).keys()].map(j => dot(V, i, H.W, j) + (k ? .08 * mem[j] + (vicino[H.specie[j]] || 0) : 0)).concat([...Array(Q).keys()].map(j => dot(V, i, H.N, j)));
  const tutto = soft(logit(e, 0, 1)), rit = []; for (let i = 2; i < n; i++) rit.push(soft(logit(E, i, 1)));
  const animale = p => p.slice(0, K).reduce((a, b) => a + b, 0);
  const forte = rit.reduce((a, b) => Math.max(...b.slice(0, K)) > Math.max(...a.slice(0, K)) ? b : a), pf = .35 * Math.max(...forte.slice(0, K));
  let fin = tutto.map((v, i) => v * (1 - pf) + forte[i] * pf);
  if (U.s) { // modello affinato: le specie le decide il ramo addestrato sulle foto, "animale o no" resta al ramo originale
    const S = U.s.data, bonus = H.specie.map((q, j) => 4 * mem[j] + 60 * (vicino[q] || 0)), riga = v => soft([...Array(K).keys()].map(j => S[v * K + j] + bonus[j]), 1), a = riga(0), b = riga(1);
    let m = a.map((x, j) => Math.sqrt(x * b[j])), z = m.reduce((x, y) => x + y, 0); m = m.map(x => x / z);
    let c = null, voto = 0; for (let v = 2; v < n; v++) { const r = riga(v), w = Math.max(...r) * animale(rit[v - 2]); if (w > voto) { voto = w; c = r; } }
    const pc = .4 * voto * (1 - Math.max(...m)), sicuro = Math.max(...m); let A = animale(fin); const N = 1 - A; if (sicuro > .9 && A > .25) A = Math.max(A, .6);
    fin = m.map((x, j) => A * (x * (1 - pc) + (c ? c[j] : x) * pc)).concat(fin.slice(K).map(x => x * (1 - A) / Math.max(1e-6, N)));
  }
  // Coppie che la testa non distingue: si guardano da vicino. B = 3 wallaby bianchi, 3 bruni, 2 con le corna, 2 senza
  const b = [...Array(10).keys()].map(j => dot(e, 0, H.B, j)), mx = (i, j) => Math.max(...b.slice(i, j)), bianco = mx(0, 3) > .305 && mx(0, 3) - mx(3, 6) > .065, corna = mx(6, 8) - mx(8, 10) > .03;
  const ord = [...fin.keys()].sort((a, b) => fin[b] - fin[a]), spec = ord.filter(i => i < K), nessuno = ord[0] >= K && animale(fin) < .5 || fin[spec[0]] < .12;
  const s = scelta ? H.specie.indexOf(scelta) : -1, i = s >= 0 ? s : spec[0];
  // Dove sta l'animale: quanto ogni ritaglio somiglia alla specie rispetto allo sfondo
  const sf = H.neg.map((x, j) => x ? -1 : j).filter(j => j >= 0), pres = []; for (let v = 2; v < n; v++) { const a = dot(E, v, H.W, i), b = Math.max(...sf.map(j => dot(E, v, H.N, j))); pres.push(1 / (1 + Math.exp(-60 * (a - b - .01)))); }
  const tot = pres.reduce((a, b) => a + b, 0) || 1e-6; let cx = 0, cy = 0; pres.forEach((v, k) => { cx += v * (k % 3 - 1); cy += v * (Math.floor(k / 3) - 1); }); cx /= tot; cy /= tot;
  const pieno = tot / 9, grand = Math.round(100 * Math.min(1, .08 + .92 * pieno ** 1.2)), inq = Math.round(100 * Math.max(.1, 1 - .75 * Math.hypot(cx, cy)) * (.55 + .45 * Math.min(1, tot / 3)));
  const pp = soft(H.pose.map((_, j) => dot(e, 0, H.P, j)), 90), posa = Math.round(pp.reduce((a, v, j) => a + v * H.pose[j][0], 0)), jp = pp.indexOf(Math.max(...pp));
  const pv = soft(H.vera.map((_, j) => dot(e, 0, H.V, j))), finto = pv.reduce((a, v, j) => a + (H.vera[j] ? 0 : v), 0), pn = soft(H.num.map((_, j) => dot(e, 0, H.C, j)));
  let chi = nessuno ? '' : H.specie[spec[0]], alt = spec.slice(nessuno ? 0 : 1, 3).map(k => H.specie[k]);
  if (bianco) { alt = [chi || 'wallaby', 'wallaby'].filter((v, i, a) => a.indexOf(v) === i); chi = 'albino'; } else if (chi === 'pecora') { chi = corna ? 'ariete' : 'pecora'; alt = [corna ? 'pecora' : 'ariete', alt[0]]; } else if (chi === 'capra') alt = [corna ? 'ariete' : 'pecora', alt[0]]; else if (chi === 'wallaby' || chi === 'canguro') alt = [alt[0], 'albino'];
  return { sp: chi, alt, cx: +cx.toFixed(2), cy: +cy.toFixed(2), altro: !chi && ord[0] >= K ? H.neg[ord[0] - K] : '', certo: +fin[spec[0]].toFixed(3), n: H.num[pn.indexOf(Math.max(...pn))], vera: finto < .85, posa, grand, inq, luce: luce(g), gesto: H.pose[jp][1], e: Array.from(e, v => +v.toFixed(4)), testa: H.versione };
}
onmessage = async ({ data }) => { try { pronto ||= carica().catch(x => { pronto = null; throw x; }); await pronto; if (!data.im) return postMessage({ id: data.id, pronto: true }); postMessage({ id: data.id, r: await guarda(data) }); } catch (x) { postMessage({ id: data.id, errore: String(x.message || x) }); } };
