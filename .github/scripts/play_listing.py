"""Google Play store listing (title, icon, phone screenshots) through the Play Developer API.

  play_listing.py lihat                 read-only: print languages, title and current images
  play_listing.py terapkan <judul:0|1>  apply play-listing/: new first screenshots + the existing ones after them, icon,
                                        and (judul=1) the title from play-listing/listing.json. Nothing is applied until
                                        the final commit; any failure before it leaves the store untouched.
Env: KUNCI (service account JSON), PKG.
"""
import json, os, sys, hashlib
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import Request

PKG = os.environ["PKG"]
cred = service_account.Credentials.from_service_account_info(
    json.loads(os.environ["KUNCI"]), scopes=["https://www.googleapis.com/auth/androidpublisher"])
cred.refresh(Request())
H = {"Authorization": "Bearer " + cred.token}
API = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PKG}"
UP = f"https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/{PKG}"
DIR = os.path.join(os.path.dirname(__file__), "..", "..", "play-listing")


def cek(r, apa):
    if r.status_code >= 300:
        print(f"GAGAL {apa}: HTTP {r.status_code}\n{r.text[:600]}")
        sys.exit(1)
    return r


eid = cek(requests.post(f"{API}/edits", headers={**H, "Content-Length": "0"}), "edits.insert").json()["id"]
daftar = cek(requests.get(f"{API}/edits/{eid}/listings", headers=H), "listings.list").json().get("listings", [])
print("bahasa:", [l["language"] for l in daftar])
bhs = next((l["language"] for l in daftar if l["language"].startswith("id")), daftar[0]["language"] if daftar else "id-ID")
listing = next((l for l in daftar if l["language"] == bhs), {})
print(f"[{bhs}] judul sekarang: {listing.get('title')!r}")


def gambar(tipe):
    return cek(requests.get(f"{API}/edits/{eid}/listings/{bhs}/{tipe}", headers=H), f"images.list {tipe}").json().get("images", [])


for tipe in ("phoneScreenshots", "icon", "featureGraphic"):
    im = gambar(tipe)
    print(tipe, len(im), [i["id"][:8] for i in im])

if sys.argv[1] == "lihat":
    requests.delete(f"{API}/edits/{eid}", headers=H)
    sys.exit(0)

# ---- terapkan ----
lama = []
for i in gambar("phoneScreenshots"):
    r = requests.get(i["url"] + "=s0", timeout=60)
    if r.status_code != 200 or len(r.content) < 1000:
        print("GAGAL unduh gambar lama", i["id"], r.status_code); sys.exit(1)
    lama.append((i["id"], r.content, r.headers.get("Content-Type", "image/png")))
cfg = json.load(open(os.path.join(DIR, "listing.json"), encoding="utf-8"))
baru = []
for nama in cfg["urutan_depan"]:
    data = open(os.path.join(DIR, nama), "rb").read()
    baru.append((nama, data, "image/jpeg" if nama.lower().endswith(("jpg", "jpeg")) else "image/png"))
urutan = [(n, d, t) for n, d, t in baru] + [(i[:8], d, t) for i, d, t in lama]
print("urutan akhir:", [u[0] for u in urutan])

cek(requests.delete(f"{API}/edits/{eid}/listings/{bhs}/phoneScreenshots", headers=H), "images.deleteall")
for n, d, t in urutan:
    cek(requests.post(f"{UP}/edits/{eid}/listings/{bhs}/phoneScreenshots?uploadType=media", headers={**H, "Content-Type": t}, data=d), f"upload {n}")
    print("diunggah", n, len(d))
if cfg.get("ikon"):
    cek(requests.delete(f"{API}/edits/{eid}/listings/{bhs}/icon", headers=H), "icon.deleteall")
    d = open(os.path.join(DIR, cfg["ikon"]), "rb").read()
    cek(requests.post(f"{UP}/edits/{eid}/listings/{bhs}/icon?uploadType=media", headers={**H, "Content-Type": "image/png"}, data=d), "upload ikon")
    print("ikon diunggah")
if sys.argv[2:] and sys.argv[2] == "1" and cfg.get("judul"):
    isi = {k: listing.get(k, "") for k in ("fullDescription", "shortDescription", "video")}
    isi["title"] = cfg["judul"]
    cek(requests.put(f"{API}/edits/{eid}/listings/{bhs}", headers=H, json={"language": bhs, **isi}), "listings.update")
    print("judul ->", cfg["judul"])
cek(requests.post(f"{API}/edits/{eid}:commit", headers={**H, "Content-Length": "0"}), "edits.commit")
print("COMMIT OK")
