"""Stampa le impronte di foto aperte (Wikimedia Commons) per tarare le coppie simili: pecora/ariete, wallaby bianco/bruno."""
import base64, concurrent.futures as cf, re, numpy as np, onnxruntime as ort
import raccogli as R
from addestra import MOD, scarica, norm
ses = ort.InferenceSession(b"".join((MOD / f"occhio.bin{i}").read_bytes() for i in range(3)))
Q = dict(ariete=["ram sheep curled horns", "Ovis aries male horns"], pecora=["ewe sheep face", "domestic sheep without horns"], capra=["domestic goat portrait"], bianco=["albino wallaby", "white wallaby", "albino kangaroo", "white Bennett's wallaby Bruny Island"], bruno=["Bennett's wallaby zoo", "red-necked wallaby"], canguro=["red kangaroo zoo", "eastern grey kangaroo"], coniglio=["white rabbit"], alpaca=["white alpaca"])
for sp, q in Q.items():
    R.COMMONS[sp] = q; voci = R.commons(sp); voci = voci[:120]
    with cf.ThreadPoolExecutor(2) as ex: A = list(ex.map(lambda v: scarica(v["url"]), voci))
    n = 0
    for v, a in zip(voci, A):
        if a is None: continue
        e = norm(ses.run(None, {"x": a})[0].sum(0)); print("@@", sp, re.sub(r"\s+", "_", v["url"].split("/")[-1])[:90], base64.b64encode((e * 400).clip(-127, 127).astype("i1").tobytes()).decode(), flush=True); n += 1
    print(sp, n, flush=True)
