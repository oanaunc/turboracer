"""Download the CC0 sources listed in manifest.json into sources/, checking MD5s."""
import json, hashlib, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
root = Path(__file__).resolve().parents[1]; src = root / "sources"
want = json.loads((root / "tools/manifest.json").read_text())
def get(url, path, md5=None):
    if path.exists() and (not md5 or hashlib.md5(path.read_bytes()).hexdigest() == md5): return
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["curl", "-sfL", "--retry", "4", "-A", "asset-fetch", "-o", str(path), url], check=True)
    if md5 and hashlib.md5(path.read_bytes()).hexdigest() != md5: raise SystemExit(f"checksum {path}")
def files(slug):
    return json.loads(subprocess.run(["curl", "-sf", "-A", "asset-fetch", f"https://api.polyhaven.com/files/{slug}"], check=True, capture_output=True).stdout)
def model(item):
    slug, res = item; d = files(slug)["blend"][res]["blend"]; base = src / "models" / slug
    jobs = [(d["url"], base / f"{slug}.blend", d["md5"])]
    for name, f in d.get("include", {}).items():
        p = (base / name).resolve()
        if base.resolve() not in p.parents: raise SystemExit("bad path " + name)
        jobs.append((f["url"], p, f["md5"]))
    for j in jobs: get(*j)
    print("model", slug, flush=True)
def texture(item):
    slug, res = item; d = files(slug)
    for key, out in (("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough"), ("AO", "ao"), ("Displacement", "disp")):
        if key in d:
            f = d[key][res]["jpg"]; get(f["url"], src / "textures" / slug / f"{out}.jpg", f["md5"])
    print("texture", slug, flush=True)
def hdri(item):
    slug, res = item; f = files(slug)["hdri"][res]["hdr"]; get(f["url"], src / "hdri" / f"{slug}.hdr", f["md5"]); print("hdri", slug, flush=True)
def facade(name):
    z = src / "facades" / f"{name}.zip"; get(f"https://ambientcg.com/get?file={name}_2K-JPG.zip", z)
    with zipfile.ZipFile(z) as a:
        for n in a.namelist():
            if n.endswith(".jpg") and "/" not in n: (src / "facades" / n).write_bytes(a.read(n))
    print("facade", name, flush=True)
jobs = [(model, i) for i in want["models"].items()] + [(texture, i) for i in want["textures"].items()] + [(hdri, i) for i in want["hdris"].items()] + [(facade, i) for i in want["facades"]]
bad = []
def run(j):
    try: j[0](j[1])
    except (Exception, SystemExit) as e: bad.append((j[1], repr(e)[:200]))
with ThreadPoolExecutor(8) as p: list(p.map(run, jobs))
print("failed", bad); sys.exit(bool(bad))
