"""Affina il riconoscimento: gli ultimi blocchi di TinyCLIP vengono copiati e adattati alle specie del parco.
Il ramo originale resta, perché serve a valutare posa, grandezza e "è un animale vero?". Uscite ONNX: e (vettore), s (specie)."""
import base64, hashlib, json, os, sys, time, urllib.request, copy
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np, torch, open_clip
from torch import nn
from PIL import Image
QUI = Path(__file__).parent; DATI = Path(os.environ.get("DATI", QUI / "dati")); MODELLO = QUI.parent / "public" / "modello"
NB = int(os.environ.get("BLOCCHI", 4)); EP = int(os.environ.get("EPOCHE", 8)); VISTE = int(os.environ.get("VISTE", 3)); torch.set_num_threads(os.cpu_count() or 4); torch.manual_seed(0); rng = np.random.default_rng(0)
PT = Path(os.environ.get("PT", QUI / "tinyclip.pt")); URL = "https://github.com/wkcn/TinyCLIP-model-zoo/releases/download/checkpoints/TinyCLIP-ViT-40M-32-Text-19M-LAION400M.pt"
if not PT.exists(): urllib.request.urlretrieve(URL, PT)
POOL = ThreadPoolExecutor(os.cpu_count() or 4)
MEDIA = torch.tensor([.48145466, .4578275, .40821073])[:, None, None]; DEV = torch.tensor([.26862954, .26130258, .27577711])[:, None, None]

M = open_clip.CLIP(512, open_clip.CLIPVisionCfg(layers=12, width=512, patch_size=32, image_size=224), open_clip.CLIPTextCfg(context_length=77, vocab_size=49408, width=512, heads=8, layers=6))
M.load_state_dict({k.replace("module.", ""): v for k, v in torch.load(PT, map_location="cpu", weights_only=True)["state_dict"].items()}); V = M.visual.eval().float()
for p in V.parameters(): p.requires_grad_(False)
torch.backends.mha.set_fastpath_enabled(False)

ind = json.loads((DATI / "indice.json").read_text()); testa = json.loads((MODELLO / "testa.json").read_text()); ids = testa["specie"]; C = len(ids)
foto = [v for s in ids for v in ind.get(s, [])]; y = torch.tensor([ids.index(v["sp"]) for v in foto])
g = np.array([int(hashlib.md5(v["chi"].encode()).hexdigest(), 16) % 10 for v in foto]); TR, VA, TE = np.where(g < 7)[0], np.where(g == 7)[0], np.where(g > 7)[0]
W0 = torch.tensor(np.frombuffer(base64.b64decode(testa.get("W0", testa["W"])), "<f4").reshape(-1, 512).copy())

def prepara(im, modo, rng=rng):
    w, h = im.size; q = min(w, h)
    if modo == "centro": a = ((w - q) // 2, (h - q) // 2, (w + q) // 2, (h + q) // 2)
    elif modo == "intera": a = (0, 0, w, h)
    else:
        s = q * rng.uniform(.5, 1); r = np.exp(rng.uniform(-.3, .3)); cw, ch = min(w, s * r ** .5), min(h, s / r ** .5); x, z = rng.uniform(0, w - cw), rng.uniform(0, h - ch); a = (x, z, x + cw, z + ch)
    t = torch.from_numpy(np.array(im.resize((224, 224), Image.BICUBIC, box=a))).permute(2, 0, 1).float() / 255
    if modo == "caso":
        if rng.random() < .5: t = t.flip(2)
        t = (t * rng.uniform(.7, 1.3)).clamp(0, 1); t = ((t - t.mean()) * rng.uniform(.75, 1.25) + t.mean()).clamp(0, 1)
    return (t - MEDIA) / DEV

def tronco(idx, modo):
    """Uscita dei blocchi fermi, a 16 bit: si calcola una volta sola."""
    out = torch.empty(len(idx), 50, 512, dtype=torch.float16)
    with torch.inference_mode():
        semi = rng.integers(1 << 40, size=len(idx)); uno = lambda a: prepara(Image.open(DATI / f"{foto[a[0]]['id']}.jpg").convert("RGB"), modo, np.random.default_rng(a[1]))
        for i in range(0, len(idx), 64):
            x = V._embeds(torch.stack(list(POOL.map(uno, zip(idx[i:i + 64], semi[i:i + 64])))))
            for b in V.transformer.resblocks[:12 - NB]: x = b(x)
            out[i:i + 64] = x.half()
    return out

class Ramo(nn.Module):
    def __init__(s):
        super().__init__(); s.b = copy.deepcopy(V.transformer.resblocks[12 - NB:]); s.ln = copy.deepcopy(V.ln_post); s.proj = nn.Parameter(V.proj.clone()); s.W = nn.Parameter(W0.clone()); s.q = nn.Parameter(torch.zeros(C)); s.sc = nn.Parameter(torch.tensor(3.4))
        for p in s.parameters(): p.requires_grad_(True)
    def feat(s, x, drop=0.):
        for b in s.b:
            if drop and torch.rand(()) < drop: continue
            x = b(x)
        z = s.ln(x)[:, 0] @ s.proj; return z / z.norm(dim=-1, keepdim=True)
    def forward(s, x, drop=0.): return s.sc.exp() * s.feat(x, drop) @ (s.W / s.W.norm(dim=-1, keepdim=True)).T + s.q

def valuta(L, idx, k=1):
    t = L.topk(k, 1).indices; h = (t == y[idx][:, None]).any(1).numpy(); yy = y[idx].numpy(); return float(np.mean([h[yy == c].mean() for c in set(yy)]))
def logit(R, viste):
    R.eval()
    with torch.inference_mode(): return sum(torch.cat([R(v[i:i + 256].float()) for i in range(0, len(v), 256)]).log_softmax(1) for v in viste) / len(viste)

if __name__ == "__main__":
    if testa.get("affinato"): print("Riparto dai vettori di testo; il confronto con il modello attuale vale solo per la testa.")
    t0 = time.time(); print(len(foto), "foto;", len(TR), "allenamento,", len(VA), "validazione,", len(TE), "prova", flush=True)
    va = [tronco(VA, m) for m in ("centro", "intera")]; te = [tronco(TE, m) for m in ("centro", "intera")]; tr = [tronco(TR, m) for m in ["centro", "intera"] + ["caso"] * VISTE]; print("tronco pronto", round(time.time() - t0), "s", flush=True)
    R = Ramo(); print(f"RIS senza affinamento (solo testo): {valuta(logit(R, te), TE):.3f}")
    oggi = np.frombuffer(base64.b64decode(testa["W"]), "<f4").reshape(-1, 512).copy(); R0 = Ramo(); R0.W.data = torch.tensor(oggi); prima = valuta(logit(R0, te), TE); print(f"RIS modello attuale: top1 {prima:.3f} top3 {valuta(logit(R0, te), TE, 3):.3f} (parte di queste foto le ha già viste)", flush=True)
    n = np.bincount(y[TR], minlength=C); peso = 1 / np.maximum(n, 1) ** .5; peso = torch.tensor(peso / peso[n > 0].mean(), dtype=torch.float32)
    dec, altri = [p for k, p in R.named_parameters() if k.startswith(("b.", "ln")) or k == "proj"], [R.W, R.q, R.sc]; BS = int(os.environ.get("LOTTO", 128)); passi = EP * (len(TR) // BS)
    o = torch.optim.AdamW([dict(params=dec, lr=6e-5, weight_decay=.05), dict(params=altri, lr=2e-3, weight_decay=0)]); pianta = torch.optim.lr_scheduler.OneCycleLR(o, [6e-5, 2e-3], total_steps=passi + 1, pct_start=.1)
    yt = y[TR]; best = (0, None)
    for ep in range(EP):
        R.train(); perm = torch.randperm(len(TR)); tot = 0
        for i in range(0, len(perm) - BS + 1, BS):
            j = perm[i:i + BS]; v = torch.randint(len(tr), (BS,)); x = torch.empty(BS, 50, 512)
            for a in range(len(tr)): x[v == a] = tr[a][j[v == a]].float()
            k = torch.randperm(BS); m = float(np.random.beta(.2, .2)); x = m * x + (1 - m) * x[k]; L = R(x, .08); ce = lambda t: nn.functional.cross_entropy(L, t, weight=peso, label_smoothing=.1); l = m * ce(yt[j]) + (1 - m) * ce(yt[j][k])
            o.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(R.parameters(), 1.); o.step(); pianta.step(); tot += l.item()
        a = valuta(logit(R, va), VA); print(f"giro {ep + 1}: perdita {tot / max(1, len(perm) // BS):.3f}  validazione {a:.3f}  {round(time.time() - t0)} s", flush=True)
        if a > best[0]: best = (a, copy.deepcopy(R.state_dict()))
    R.load_state_dict(best[1]); L = logit(R, te); acc = valuta(L, TE); print(f"RIS affinato: top1 {acc:.3f} top3 {valuta(L, TE, 3):.3f}")
    Lv = logit(R, va); T = min((x / 10 for x in range(3, 31)), key=lambda t: nn.functional.cross_entropy(Lv / t, y[VA]).item()); R.sc.data -= np.log(T); R.q.data /= T; print("temperatura", T)
    P, yy = L.argmax(1).numpy(), y[TE].numpy(); print("CONF", "; ".join(f"{ids[a]}>{ids[b]} {n}" for (a, b), n in Counter((a, b) for a, b in zip(yy, P) if a != b).most_common(30)))
    print("DEBOLI", " ".join(f"{ids[c]}={np.mean(P[yy == c] == c):.2f}/{(yy == c).sum()}" for c in sorted(set(yy), key=lambda c: np.mean(P[yy == c] == c))[:20]))

    # esporta: tronco comune, ramo originale -> e, ramo affinato -> s
    class Occhio(nn.Module):
        def __init__(s): super().__init__(); s.v = V; s.r = R
        def forward(s, x):
            x = s.v._embeds(x)
            for b in s.v.transformer.resblocks[:12 - NB]: x = b(x)
            t = x
            for b in s.v.transformer.resblocks[12 - NB:]: x = b(x)
            e = s.v.ln_post(x)[:, 0] @ s.v.proj; return e / e.norm(dim=-1, keepdim=True), s.r(t)
    import onnxruntime as ort
    from onnxruntime.quantization import quantize_dynamic, QuantType
    from onnxruntime.quantization.shape_inference import quant_pre_process
    torch.onnx.export(Occhio().eval(), torch.randn(1, 3, 224, 224), "o.onnx", input_names=["x"], output_names=["e", "s"], dynamic_axes={k: {0: "n"} for k in "xes"}, opset_version=17, dynamo=False)
    quant_pre_process("o.onnx", "p.onnx", skip_symbolic_shape=True); quantize_dynamic("p.onnx", "q.onnx", weight_type=QuantType.QInt8, per_channel=True, op_types_to_quantize=["MatMul", "Gemm"])
    ses = ort.InferenceSession("q.onnx"); Q = []
    for k in TE:
        im = Image.open(DATI / f"{foto[k]['id']}.jpg").convert("RGB"); s = torch.tensor(ses.run(["s"], {"x": torch.stack([prepara(im, m) for m in ("centro", "intera")]).numpy()})[0]); Q.append(s.log_softmax(1).mean(0))
    accq = valuta(torch.stack(Q), TE); print(f"RIS compresso a 8 bit, come sul telefono: top1 {accq:.3f} top3 {valuta(torch.stack(Q), TE, 3):.3f}  {os.path.getsize('q.onnx') / 1e6:.0f} MB")
    if os.environ.get("GITHUB_STEP_SUMMARY"): open(os.environ["GITHUB_STEP_SUMMARY"], "a").write(f"### Affinamento\n{len(foto)} foto. Su {len(TE)} foto di fotografi mai visti: **{accq:.1%}** al primo colpo, {valuta(torch.stack(Q), TE, 3):.1%} nei primi tre.\n")
    if accq <= prima + .01: print("Nessun miglioramento netto: tengo il modello attuale.")
    elif os.environ.get("SALVA", "1") == "1":
        d = Path("q.onnx").read_bytes()
        for f in MODELLO.glob("occhio.bin*"): f.unlink()
        parti = [d[i:i + 16_000_000] for i in range(0, len(d), 16_000_000)]; ver = hashlib.md5(d).hexdigest()[:8]
        for i, x in enumerate(parti): (MODELLO / f"occhio-{ver}.bin{i}").write_bytes(x)
        for f in MODELLO.glob("occhio-*.bin*"):
            if ver not in f.name: f.unlink()
        testa.update(file=f"occhio-{ver}.bin", parti=len(parti), byte=len(d), affinato=True, versione=time.strftime("affinato-%Y%m%d"), precisione=round(accq, 4), foto=len(foto)); (MODELLO / "testa.json").write_text(json.dumps(testa))
        import csv
        with open(QUI / "crediti-foto.csv", "w", newline="") as f: c = csv.writer(f); c.writerow(["specie", "foto", "autore", "licenza"]); c.writerows([v["sp"], v["url"], v["autore"], v["lic"]] for v in foto)
