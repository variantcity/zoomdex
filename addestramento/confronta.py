"""Confronta più modelli visivi sulle stesse foto. Le foto di uno stesso fotografo stanno tutte da una parte sola."""
import hashlib, json, sys, time, warnings
from pathlib import Path
import numpy as np, torch, open_clip
from PIL import Image
warnings.filterwarnings("ignore"); torch.set_num_threads(4)
QUI = Path(__file__).parent; DATI = QUI / "dati"; ind = json.loads((DATI / "indice.json").read_text()); ids = sorted(ind)
V = [v for s in ids for v in ind[s]]; y = np.array([ids.index(v["sp"]) for v in V])
g = np.array([int(hashlib.md5(v["chi"].encode()).hexdigest(), 16) % 10 for v in V]); TR, VA, TE = g < 7, g == 7, g > 7
MOD = {"mobileclip2-s0": ("MobileCLIP2-S0", "dfndr2b"), "bioclip": ("hf-hub:imageomics/bioclip", None), "vit-b32-datacomp": ("ViT-B-32", "datacomp_xl_s13b_b90k")}

class DS(torch.utils.data.Dataset):
    def __init__(s, pre): s.p = pre
    def __len__(s): return len(V)
    def __getitem__(s, i): return s.p(Image.open(DATI / f"{V[i]['id']}.jpg").convert("RGB"))

def testa(X, y, tr, va, lam):
    X = torch.tensor(X); Y = torch.tensor(y); C = len(ids); W = torch.zeros(C, X.shape[1], requires_grad=True); b = torch.zeros(C, requires_grad=True)
    p = 1 / np.maximum(np.bincount(y[tr], minlength=C), 1) ** .5; p = torch.tensor(p / p.mean(), dtype=torch.float32); o = torch.optim.AdamW([W, b], lr=.05, weight_decay=0)
    for _ in range(300):
        o.zero_grad(); l = torch.nn.functional.cross_entropy(20 * X[tr] @ W.T + b, Y[tr], weight=p, label_smoothing=.05) + lam * (W ** 2).sum() / C; l.backward(); o.step()
    return (20 * X @ W.T + b).detach().numpy()

def macro(L, m, k=1):
    t = np.argsort(-L[m], 1)[:, :k]; h = (t == y[m][:, None]).any(1); return float(np.mean([h[y[m] == c].mean() for c in set(y[m])]))

out = {}
for nome, (a, pre) in MOD.items():
    try:
        M, _, tf = open_clip.create_model_and_transforms(a, pretrained=pre); M = M.eval(); vis = M.visual
        for q in M.parameters(): q.requires_grad_(False)
        t = time.time(); X = []
        with torch.inference_mode():
            for B in torch.utils.data.DataLoader(DS(tf), 64, num_workers=4): X.append(M.encode_image(B, normalize=True).float().numpy())
        X = np.concatenate(X); ms = (time.time() - t) / len(V) * 1000; par = sum(p.numel() for p in vis.parameters()) / 1e6
        R = [(macro(L := testa(X, y, TR, VA, l), VA), l, L) for l in (.0003, .003, .03)]; v, l, L = max(R, key=lambda r: r[0])
        print(f"RIS {nome:18} {par:5.0f}M {ms:5.0f}ms  prova top1 {macro(L, TE):.3f}  top3 {macro(L, TE, 3):.3f}  (val {v:.3f}, lam {l})", flush=True); out[nome] = L
    except Exception as e: print("RIS", nome, "errore", repr(e)[:300], flush=True)
for nome, L in out.items():
    P = L[TE].argmax(1); yt = y[TE]; from collections import Counter
    print("CONF", nome, "; ".join(f"{ids[a]}>{ids[b]} {n}" for (a, b), n in Counter((a, b) for a, b in zip(yt, P) if a != b).most_common(25)))
    print("DEBOLI", nome, " ".join(f"{ids[c]}={np.mean(P[yt == c] == c):.2f}/{(yt == c).sum()}" for c in sorted(set(yt), key=lambda c: np.mean(P[yt == c] == c))[:18]))
