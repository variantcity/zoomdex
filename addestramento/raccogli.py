"""Scarica in dati/ le foto a licenza aperta: iNaturalist, più Wikimedia Commons per razze e sottospecie che lì mancano.
Uso: python raccogli.py [foto_per_specie]. Se dati/indice.json esiste già, completa solo quello che manca."""
import concurrent.futures as cf, io, json, re, sys, time
from pathlib import Path
import requests
from PIL import Image, ImageOps
from addestra import TAXA

PER = int(sys.argv[1]) if len(sys.argv) > 1 else 400
QUI = Path(__file__).parent; DATI = QUI / "dati"; DATI.mkdir(exist_ok=True); IND = DATI / "indice.json"
S = requests.Session(); S.headers["User-Agent"] = "zoomdex-addestramento/2 (https://github.com/variantcity/zoomdex; progetto personale)"
OK = ("cc0", "cc-by", "cc-by-nc")
COMMONS = dict(watussi=["Ankole-Watusi", "Watusi cattle", "Ankole cattle"], pony=["Shetland pony", "pony horse"], moroseta=["Silkie chicken", "Silkie bantam"],
    gufosi=["Bubo bubo sibiricus", "Siberian eagle-owl"], yak=["Bos grunniens", "domestic yak"], alpaca=["Alpaca Vicugna pacos"], lama=["Lama glama"], sulcata=["Centrochelys sulcata"],
    cammello=["Bactrian camel"], somalo=["Somali wild ass"], mohrr=["Mhorr gazelle", "Nanger dama"], renna=["Rangifer tarandus zoo"], foglia=["Phyllium leaf insect"], potamo=["Potamochoerus porcus zoo"])

def get(url, **k):
    for i in range(5):
        try:
            r = S.get(url, timeout=40, **k)
            if r.status_code == 200: return r
            time.sleep(15 * (i + 1) if r.status_code == 429 else 4)
        except requests.RequestException: time.sleep(5)

def inat(sp):
    nome, out = TAXA[sp], []
    for pag in range(1, 8):
        r = get("https://api.inaturalist.org/v1/observations", params=dict(taxon_name=nome, photos="true", photo_license=",".join(OK), per_page=200, page=pag, order_by="votes")); time.sleep(1.1)
        ris = r.json()["results"] if r else []
        for o in ris:
            t = o.get("taxon") or {}
            if " " in nome and t.get("rank") in ("species", "subspecies", "hybrid") and nome.lower() not in (t.get("name") or "").lower(): continue
            f = next((f for f in o.get("photos", []) if f.get("license_code") in OK), None)
            if f: out.append(dict(id=f"i{f['id']}", sp=sp, url=f["url"].replace("/square.", "/medium."), chi=f"i{(o.get('user') or {}).get('id')}", autore=f.get("attribution", ""), lic=f["license_code"]))
        if len(out) >= PER or len(ris) < 200: break
    return out[:PER]

def commons(sp):
    out, visti = [], set()
    for q in COMMONS[sp]:
        r = get("https://commons.wikimedia.org/w/api.php", params=dict(action="query", format="json", generator="search", gsrnamespace=6, gsrlimit=150, gsrsearch=q + " filetype:bitmap", prop="imageinfo", iiprop="url|user|extmetadata|mime", iiurlwidth=500)); time.sleep(1)
        for p in ((r.json().get("query") or {}).get("pages") or {}).values() if r else []:
            i = (p.get("imageinfo") or [{}])[0]; m = i.get("extmetadata") or {}
            if p["pageid"] in visti or i.get("mime") != "image/jpeg" or not i.get("thumburl"): continue
            visti.add(p["pageid"]); out.append(dict(id=f"c{p['pageid']}", sp=sp, url=i["thumburl"], chi="c" + i.get("user", ""), autore=re.sub("<[^>]+>", "", (m.get("Artist") or {}).get("value", ""))[:120], lic=(m.get("LicenseShortName") or {}).get("value", "")))
    return out

def scarica(v):
    f = DATI / f"{v['id']}.jpg"
    if f.exists(): return v
    r = get(v["url"])
    if v["id"][0] == "c": time.sleep(.4)
    try:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(r.content))).convert("RGB"); k = 320 / min(im.size)
        if k < 1: im = im.resize((round(im.width * k), round(im.height * k)), Image.BICUBIC)
        im.save(f, quality=88); return v
    except Exception: return None

if __name__ == "__main__":
    ind = json.loads(IND.read_text()) if IND.exists() else {}
    for sp in sorted(set(TAXA) | set(COMMONS)):
        if sp in ind: continue
        voci = inat(sp) if sp in TAXA else []
        with cf.ThreadPoolExecutor(8) as ex: buone = [v for v in ex.map(scarica, voci) if v]
        if sp in COMMONS:
            with cf.ThreadPoolExecutor(2) as ex: buone += [v for v in ex.map(scarica, commons(sp)) if v]
        ind[sp] = buone; IND.write_text(json.dumps(ind)); print(f"{sp:12}{len(buone):5} foto, {len({v['chi'] for v in buone}):4} fotografi", flush=True)
    print("Totale", sum(map(len, ind.values())))
