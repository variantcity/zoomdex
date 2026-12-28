// ZoomDex: serve la pagina e sincronizza la sfida fra due telefoni. Il riconoscimento gira sul telefono.
// Nessuna dipendenza. Variabili: CODICE (codice della partita), PORT.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), zlib = require('node:zlib');
const { CODICE = '', PORT = 3000, HOST } = process.env;
const PUB = path.join(__dirname, 'public');
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };

// La partita vive in memoria: se il server riparte cambia `boot` e i telefoni rimandano le proprie foto.
const boot = crypto.randomUUID(), posti = {}, foto = new Map();
let seq = 0, sup = null, cus = [], fine = null;
const errori = new Map();                                // tentativi di codice sbagliati per indirizzo

const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
const uguale = (a, b) => { const h = s => crypto.createHash('sha256').update(String(s)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
const corpo = req => new Promise((ok, no) => {
  const p = []; let n = 0;
  req.on('data', c => { n += c.length; if (n > 6e6) { no(new Error('troppo grande')); req.destroy(); } else p.push(c); });
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(p))); } catch (e) { no(e); } }); req.on('error', no);
});
// File compressi una volta sola e tenuti in memoria: sulla rete mobile il primo avvio pesa meno
const zippati = new Map(), compresso = f => { const m = fs.statSync(f).mtimeMs, z = zippati.get(f); if (z?.m === m) return z.b; const b = zlib.gzipSync(fs.readFileSync(f), { level: 6 }); zippati.set(f, { m, b }); return b; };
const testo = (s, n) => String(s ?? '').slice(0, n);

// Due posti, a e b. Chi entra riceve il primo libero; un posto si può riprendere solo se il suo telefono non è collegato.
const codiceOk = (s, d) => /^[a-z]{2,14}$/.test(s) ? s : d, altro = k => k === 'a' ? 'b' : 'a', dirette = new Set();
let uscito = '';
const giocatori = () => Object.fromEntries([['uscito', uscito], ['fine', fine], ...['a', 'b'].map(k => [k, posti[k] ? { id: crypto.createHash('sha256').update('posto' + posti[k].dev).digest('hex').slice(0, 12), n: posti[k].n, c: posti[k].c, v: posti[k].v, inlinea: [...dirette].some(d => d.dev === posti[k].dev) } : null])]);
const svuota = k => { for (const [i, f] of foto) if (f.by === k) foto.delete(i); };  // le foto di chi lascia il posto non passano a chi arriva
const avvisa = () => { const m = `data: ${JSON.stringify({ seq, giocatori: giocatori() })}\n\n`; for (const d of dirette) d.res.write(m); };
setInterval(() => { for (const d of dirette) d.res.write(': ok\n\n'); }, 20000).unref();

function entra(b, res) {
  const dev = testo(b.dev, 60), g = giocatori(); if (!dev) return json(res, 400, { errore: 'richiesta' });
  let k = ['a', 'b'].find(k => posti[k]?.dev === dev);
  if (!k && (b.posto === 'a' || b.posto === 'b') && (!posti[b.posto] || (b.riprendi && !g[b.posto].inlinea))) k = b.posto;
  k ||= ['a', 'b'].find(k => !posti[k]);
  if (!k) return json(res, 409, { errore: 'piena', giocatori: g });
  const c = codiceOk(b.colore, 'rosso'); if (posti[altro(k)]?.c === c) return json(res, 409, { errore: 'colore', giocatori: g });
  if (posti[k] && posti[k].dev !== dev) svuota(k);
  if (uscito === k) uscito = '';
  posti[k] = { dev, n: testo(b.nome, 24).trim() || 'Giocatore', c, v: codiceOk(b.animale, 'watussi') }; avvisa();
  json(res, 200, { posto: k, giocatori: giocatori() });
}
function esci(b, res) { for (const k of ['a', 'b']) if (posti[k]?.dev === b.dev) { delete posti[k]; svuota(k); uscito = k; } if (!posti.a && !posti.b) { sup = fine = null; cus = []; } avvisa(); json(res, 200, { ok: true }); }
function diretta(b, req, res) {
  const d = { dev: testo(b.dev, 60), res }; if (dirette.size > 20) return json(res, 429, { errore: 'troppe' });
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  dirette.add(d); res.on('close', () => { dirette.delete(d); avvisa(); }); avvisa();
}

function sincronizza(b, res) {
  const by = b.by === 'b' ? 'b' : 'a', dev = testo(b.dev, 60), prima = seq;
  if (!posti[by]) posti[by] = { dev, n: testo(b.nome, 24) || 'Giocatore', c: codiceOk(b.colore, by === 'a' ? 'rosso' : 'blu'), v: codiceOk(b.animale, 'watussi') };
  const occupato = posti[by].dev !== dev;
  if (!occupato) for (const f of Array.isArray(b.foto) ? b.foto.slice(0, 12) : []) {
    const id = testo(f.id, 40), old = foto.get(id); if (!id || (old && (old.by !== by || old.upd >= f.upd)) || (!old && foto.size >= 600)) continue;
    const mini = typeof f.mini === 'string' && f.mini.length < 300000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.mini) ? f.mini : '';
    foto.set(id, { id, by, seq: ++seq, upd: +f.upd || 0, del: !!f.del, sp: testo(f.sp, 40), ind: testo(f.ind, 40), name: testo(f.name, 30), note: testo(f.note, 400), at: +f.at || 0, x: f.x == null ? null : +f.x, y: f.y == null ? null : +f.y, loc: testo(f.loc, 8), j: f.j || null, mini: f.del ? '' : mini });
  }
  if (b.sup?.upd > (sup?.upd || 0)) sup = { txt: testo(b.sup.txt, 4000), goal: +b.sup.goal || 1, open: !!b.sup.open, upd: +b.sup.upd };
  for (const c of Array.isArray(b.cus) ? b.cus.slice(0, 40) : []) if (cus.length < 80 && !cus.some(x => x.id === c.id)) cus.push({ id: testo(c.id, 40), n: testo(c.n, 40), z: testo(c.z, 8) });
  if (b.fine?.upd > (fine?.upd || 0)) { fine = { at: +b.fine.at || 0, upd: +b.fine.upd }; avvisa(); }
  if (seq > prima) avvisa();
  const da = b.boot === boot ? +b.seq || 0 : 0, nuove = [...foto.values()].filter(f => f.seq > da && f.by !== by).sort((x, y) => x.seq - y.seq), out = nuove.slice(0, 20);
  json(res, 200, { boot, seq: nuove.length > 20 ? out[19].seq : seq, altre: nuove.length > 20, occupato, giocatori: giocatori(), foto: out, sup, cus });
}

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x').pathname;
    if (u === '/api/stato') return json(res, 200, { ok: true, partita: !!CODICE });
    if (u.startsWith('/api/')) {
      if (req.method !== 'POST') return json(res, 405, { errore: 'metodo' });
      if (!CODICE) return json(res, 503, { errore: 'codice-assente' });
      const ip = testo(req.headers['x-forwarded-for'] || req.socket.remoteAddress, 80).split(',')[0], e = errori.get(ip) || { n: 0, t: 0 };
      if (Date.now() - e.t > 6e5) e.n = 0;
      if (e.n >= 15) return json(res, 429, { errore: 'troppi-tentativi' });
      const b = await corpo(req);
      if (!uguale(testo(b.codice, 100).trim().toLowerCase(), CODICE.trim().toLowerCase())) { errori.set(ip, { n: e.n + 1, t: Date.now() }); if (errori.size > 5000) errori.clear(); return json(res, 401, { errore: 'codice' }); }
      if (u === '/api/sala') return json(res, 200, { giocatori: giocatori(), mio: ['a', 'b'].find(k => posti[k]?.dev === b.dev) || '' });
      if (u === '/api/entra') return entra(b, res);
      if (u === '/api/esci') return esci(b, res);
      if (u === '/api/diretta') return diretta(b, req, res);
      if (u === '/api/sync') return sincronizza(b, res);
      return json(res, 404, { errore: 'percorso' });
    }
    const f = path.join(PUB, u === '/' ? 'index.html' : path.normalize(decodeURIComponent(u)));
    if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end('Non trovato'); }
    const zip = /\.(html|js|mjs|json|svg|wasm|webmanifest)$/.test(f) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && compresso(f);
    res.writeHead(200, { ...(zip ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}), 'content-type': TIPI[path.extname(f)] || 'application/octet-stream', 'cache-control': /\/vendor\/|\.bin\d$/.test(u) ? 'public, max-age=2592000' : 'no-cache', 'x-content-type-options': 'nosniff', 'permissions-policy': 'camera=(self), geolocation=(self)' });
    if (zip) return res.end(zip); fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(e.message); if (!res.headersSent) json(res, 500, { errore: 'server' }); }
}).listen(+PORT, HOST, () => console.log('ZoomDex sulla porta ' + PORT + (CODICE ? '' : ', senza partita: manca CODICE')));
