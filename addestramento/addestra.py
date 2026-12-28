"""Addestra il riconoscimento con foto a licenza aperta di iNaturalist.

Le foto passano nel modello visivo (che resta fermo) e si addestra solo l'ultimo strato: un vettore per specie,
partendo da quello ricavato dal nome. Se sulle foto tenute da parte non migliora, non si salva nulla.
Uso: python addestra.py [foto_per_specie]
"""
import base64, concurrent.futures as cf, csv, io, json, os, sys, time
from pathlib import Path
import numpy as np, onnxruntime as ort, requests
from PIL import Image, ImageOps

QUI = Path(__file__).parent; MOD = QUI.parent / "public" / "modello"
API = os.environ.get("INAT", "https://api.inaturalist.org/v1/observations")
PER = int(sys.argv[1]) if len(sys.argv) > 1 else 150
MEDIA = np.array([.48145466, .4578275, .40821073], "f4"); DEV = np.array([.26862954, .26130258, .27577711], "f4")
# specie dell'app -> nome scientifico cercato. Le razze domestiche che iNaturalist non distingue restano sul solo nome.
TAXA = dict(catta="Lemur catta", macaco="Eulemur macaco", vari="Varecia variegata", mongoz="Eulemur mongoz", rubri="Eulemur rubriventer",
    aldabra="Aldabrachelys gigantea", flam="Phoenicopterus roseus", pell="Pelecanus onocrotalus", suri="Suricata suricatta", prateria="Cynomys ludovicianus",
    drom="Camelus dromedarius", somalo="Equus africanus", renna="Rangifer tarandus", capra="Capra hircus", lama="Lama glama", alpaca="Lama pacos",
    coniglio="Oryctolagus cuniculus", cavia="Cavia porcellus", giraffa="Giraffa camelopardalis", leone="Panthera leo", ippo="Hippopotamus amphibius",
    rino="Ceratotherium simum", zebra="Equus quagga", potamo="Potamochoerus porcus", eland="Tragelaphus oryx", water="Kobus ellipsiprymnus",
    impala="Aepyceros melampus", blesbok="Damaliscus pygargus", mohrr="Nanger dama", thomson="Eudorcas thomsonii", struzzo="Struthio camelus",
    coronata="Balearica regulorum", yak="Bos mutus", tigre="Panthera tigris", siamango="Symphalangus syndactylus", panda="Ailurus fulgens",
    muntjak="Muntiacus reevesi", istrice="Hystrix cristata", cammello="Camelus bactrianus", gru="Grus grus", pingu="Spheniscus demersus",
    lontra="Lutrinae", capi="Hydrochoerus hydrochaeris", canguro="Osphranter rufus", wallaby="Notamacropus parma", emu="Dromaius novaehollandiae",
    harris="Parabuteo unicinctus", steppe="Aquila nipalensis", pellegrino="Falco peregrinus", cilena="Geranoaetus melanoleucus", nibbio="Milvus migrans",
    gufoeu="Bubo bubo", gufobe="Bubo bengalensis", gufoaf="Bubo africanus", marezzato="Strix ocellata", malesia="Strix leptogrammica",
    lappone="Strix nebulosa", barba="Tyto alba", ruppell="Gyps rueppelli", cappuccino="Necrosyrtes monachus", testabianca="Trigonoceps occipitalis",
    seriema="Cariama cristata", cicogna="Ciconia ciconia", farfalla="Papilionoidea", bradipo="Choloepus didactylus", camale="Furcifer pardalis",
    stecco="Phasmida", foglia="Phylliidae",
    pecora="Ovis aries", iguana="Iguana iguana", varano="Varanus", tegu="Salvator", pitone="Pythonidae", boa="Boidae", sulcata="Centrochelys sulcata")
S = requests.Session(); S.headers["User-Agent"] = "zoomdex-addestramento (progetto personale)"

def elenco(nome):
    out, visti = [], set()
    for pagina in range(1, 6):
        for prova in range(4):
            r = S.get(API, params=dict(taxon_name=nome, photos="true", photo_license="cc0,cc-by,cc-by-nc", per_page=min(200, PER * 2), page=pagina, order_by="votes"), timeout=40)
            if r.status_code == 200: break
            time.sleep(10 * (prova + 1))
        else: break
        ris = r.json().get("results", []); time.sleep(float(os.environ.get("PAUSA", 1.1)))          # massimo 60 richieste al minuto, come chiede iNaturalist
        for o in ris:
            t = o.get("taxon") or {}
            if nome.lower() not in (t.get("name") or "").lower() and t.get("rank") in ("species", "subspecies") and " " in nome: continue
            p = next((p for p in o.get("photos", []) if p.get("license_code") in ("cc0", "cc-by", "cc-by-nc")), None)
            if p and p["id"] not in visti: visti.add(p["id"]); out.append((p["url"].replace("/square.", "/small."), p.get("attribution", ""), p["license_code"]))
        if len(out) >= PER or len(ris) < min(200, PER * 2): break
    return out[:PER]

def scarica(u):
    for _ in range(2):
        try:
            r = S.get(u, timeout=30); r.raise_for_status(); im = ImageOps.exif_transpose(Image.open(io.BytesIO(r.content))).convert("RGB")
            q = min(im.size); a, b = (im.width - q) // 2, (im.height - q) // 2
            return np.stack([((np.asarray(x.resize((224, 224), Image.BICUBIC), "f4") / 255 - MEDIA) / DEV).transpose(2, 0, 1) for x in (im.crop((a, b, a + q, b + q)), im)])
        except Exception: time.sleep(1)

def norm(x): return x / np.linalg.norm(x, axis=-1, keepdims=True)
def leggi(s): return np.frombuffer(base64.b64decode(s), "<f4").reshape(-1, 512).copy()

def allena(X, y, W0, lam, passi=500, lr=.004):
    """Regressione softmax con partenza dai vettori di testo e richiamo elastico verso di essi."""
    W, m, v = W0.copy(), np.zeros_like(W0), np.zeros_like(W0); peso = 1 / np.bincount(y, minlength=len(W0))[y]; peso /= peso.sum(); Y = np.eye(len(W0), dtype="f4")[y]
    for t in range(1, passi + 1):
        L = 60 * X @ W.T; P = np.exp(L - L.max(1, keepdims=True)); P /= P.sum(1, keepdims=True)
        g = 60 * ((P - Y) * peso[:, None]).T @ X / 60 + lam * (W - W0); m = .9 * m + .1 * g; v = .999 * v + .001 * g * g
        W -= lr * (m / (1 - .9 ** t)) / (np.sqrt(v / (1 - .999 ** t)) + 1e-8)
    return norm(W)

def main():
    ses = ort.InferenceSession(b"".join((MOD / f"occhio.bin{i}").read_bytes() for i in range(3)))
    T = json.loads((MOD / "testa.json").read_text()); ids = T["specie"]; W0 = leggi(T.get("W0", T["W"])); N = leggi(T["N"]); X, y, crediti = [], [], []
    for k, sp in enumerate(ids):
        foto = elenco(TAXA[sp]) if sp in TAXA else []; n = 0
        with cf.ThreadPoolExecutor(8) as ex:
            for (u, autore, lic), a in zip(foto, ex.map(scarica, (f[0] for f in foto))):
                if a is None: continue
                X.append(norm(ses.run(None, {"x": a})[0].sum(0))); y.append(k); crediti.append((sp, u, autore, lic)); n += 1
        print(f"{sp:12} {n:4} foto", flush=True)
    X, y = np.array(X, "f4"), np.array(y); assert len(y), "Nessuna foto scaricata"
    rng = np.random.default_rng(0); prova = np.zeros(len(y), bool)
    for k in set(y):
        i = rng.permutation(np.where(y == k)[0]); prova[i[:len(i) // 5]] = True
    B0 = np.concatenate([W0, N]); acc = lambda W, m: float(np.mean([np.mean((X[m & (y == k)] @ W.T).argmax(1) == k) for k in set(y[m])]))
    base = acc(B0, prova); ris = [(acc(allena(X[~prova], y[~prova], B0, l), prova), l) for l in (.003, .01, .03, .1)]; meglio, lam = max(ris)
    print(f"\nPrecisione media per specie su {prova.sum()} foto mai viste: prima {base:.1%}, dopo {meglio:.1%}")
    if os.environ.get("GITHUB_STEP_SUMMARY"): open(os.environ["GITHUB_STEP_SUMMARY"], "a").write(f"### ZoomDex\n{len(y)} foto, {len(set(y))} specie. Precisione su foto mai viste: **prima {base:.1%}, dopo {meglio:.1%}**\n")
    if meglio <= base: return print("Nessun miglioramento: tengo il modello attuale.")
    W = allena(X, y, B0, lam); b = lambda a: base64.b64encode(a.astype("<f4").tobytes()).decode()
    T.update(W0=b(W0), W=b(W[:len(ids)]), versione=time.strftime("foto-%Y%m%d"), precisione=round(meglio, 4), foto=len(y)); (MOD / "testa.json").write_text(json.dumps(T))
    with open(QUI / "crediti-foto.csv", "w", newline="") as f: c = csv.writer(f); c.writerow(["specie", "foto", "autore", "licenza"]); c.writerows(crediti)

if __name__ == "__main__": main()
