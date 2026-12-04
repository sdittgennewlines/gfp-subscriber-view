"""
fetch_podcast_photos.py: saves a small copy of each Global Hotspots episode's
photo into img/podcast/ and points the episode at it (data/reports.json →
podcast[].photo), so the site doesn't depend on loading photos from the New
Lines website, which blocks that in most browsers.

Runs on GitHub (.github/workflows/podcast-photos.yml) whenever data/reports.json
changes, because GitHub's servers can reach newlinesinstitute.org. Episodes
that already have a photo are skipped.

Each photo: 368×260 (twice the box's 184×130, sharp on phones and Retina
screens), cropped to fill, WebP, about 15 KB.
"""
import io, json, os, sys, urllib.request
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "reports.json")
OUT = os.path.join(ROOT, "img", "podcast")
SIZE = (368, 260)

reports = json.load(open(DATA, encoding="utf-8"))
os.makedirs(OUT, exist_ok=True)
changed = failed = 0
for ep in reports.get("podcast", []):
    if not ep.get("image"):
        continue
    name = os.path.splitext(os.path.basename(ep["image"]))[0] + ".webp"
    rel = f"img/podcast/{name}"
    path = os.path.join(OUT, name)
    if not os.path.exists(path):
        try:
            req = urllib.request.Request(ep["image"], headers={"User-Agent": "Mozilla/5.0 (GSI site build)", "Referer": "https://newlinesinstitute.org/"})
            raw = urllib.request.urlopen(req, timeout=30).read()
            im = ImageOps.fit(Image.open(io.BytesIO(raw)).convert("RGB"), SIZE, Image.LANCZOS)
            im.save(path, "WEBP", quality=72, method=6)
        except Exception as e:
            print("failed:", ep["image"], e, file=sys.stderr); failed += 1
            continue
    if ep.get("photo") != rel:
        ep["photo"] = rel; changed += 1

if changed:
    with open(DATA, "w", encoding="utf-8") as f:
        json.dump(reports, f, indent=2, ensure_ascii=False); f.write("\n")
print(f"{changed} episodes updated, {failed} photos failed")
