"""Upload an AAB to Google Play and set a track, using only the Play Developer API (no third-party action).

Usage:
  play_rilis.py unggah <aab> <track> <fraction> <notes>   upload + put on <track> (fraction 1 = full rollout)
  play_rilis.py draf <aab> <track> <notes>                upload + keep as a DRAFT release (nothing is rolled out; replaces an older draft)
  play_rilis.py luncurkan <track> <fraction> <notes>      turn the draft release of <track> into a real rollout (needs notes if none were set)
  play_rilis.py naikkan <track> <fraction>                raise the in-progress rollout of <track> (1 = complete it)
Env: KUNCI = service account JSON, PKG = package name.
"""
import json, os, sys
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


def cek(r, apa):
    if r.status_code >= 300:
        print(f"GAGAL {apa}: HTTP {r.status_code}\n{r.text[:800]}")
        sys.exit(1)
    return r


def edit_baru():
    return cek(requests.post(f"{API}/edits", headers={**H, "Content-Length": "0"}), "edits.insert").json()["id"]


def rilis_body(kode, fraction, notes=None):
    rel = {"versionCodes": [str(k) for k in kode]}
    if fraction >= 1:
        rel["status"] = "completed"
    else:
        rel["status"] = "inProgress"
        rel["userFraction"] = fraction
    if notes:
        rel["releaseNotes"] = [{"language": "id-ID", "text": notes[:500]}]
    return rel


def commit(eid):
    r = cek(requests.post(f"{API}/edits/{eid}:commit", headers={**H, "Content-Length": "0"}), "edits.commit")
    print("commit OK:", r.json().get("id"))


if sys.argv[1] == "unggah":
    aab, track, fraction, notes = sys.argv[2], sys.argv[3], float(sys.argv[4]), sys.argv[5]
    eid = edit_baru()
    with open(aab, "rb") as f:
        r = cek(requests.post(f"{UP}/edits/{eid}/bundles?uploadType=media",
                              headers={**H, "Content-Type": "application/octet-stream"}, data=f), "bundles.upload")
    kode = r.json()["versionCode"]
    print("versionCode terunggah:", kode)
    cek(requests.put(f"{API}/edits/{eid}/tracks/{track}", headers=H,
                     json={"track": track, "releases": [rilis_body([kode], fraction, notes)]}), "tracks.update")
    commit(eid)
    print(f"RILIS {kode} -> {track} (fraction={fraction})")
elif sys.argv[1] == "draf":
    aab, track, notes = sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else ""
    eid = edit_baru()
    with open(aab, "rb") as f:
        r = cek(requests.post(f"{UP}/edits/{eid}/bundles?uploadType=media",
                              headers={**H, "Content-Type": "application/octet-stream"}, data=f), "bundles.upload")
    kode = r.json()["versionCode"]
    rel = {"versionCodes": [str(kode)], "status": "draft"}
    if notes:
        rel["releaseNotes"] = [{"language": "id-ID", "text": notes[:500]}]
    cek(requests.put(f"{API}/edits/{eid}/tracks/{track}", headers=H, json={"track": track, "releases": [rel]}), "tracks.update")
    # Same bundle also goes to Internal testing so the owner's phone (a tester) can try it from Play; testers only.
    if track != "internal":
        uji = {"versionCodes": [str(kode)], "status": "completed"}
        if notes:
            uji["releaseNotes"] = rel["releaseNotes"]
        cek(requests.put(f"{API}/edits/{eid}/tracks/internal", headers=H, json={"track": "internal", "releases": [uji]}), "tracks.update internal")
    commit(eid)
    print(f"DRAF {kode} di {track} (belum dirilis) + Internal testing (hanya penguji)")
elif sys.argv[1] == "luncurkan":
    track, fraction, notes = sys.argv[2], float(sys.argv[3]), sys.argv[4] if len(sys.argv) > 4 else ""
    eid = edit_baru()
    t = cek(requests.get(f"{API}/edits/{eid}/tracks/{track}", headers=H), "tracks.get").json()
    draf = [r for r in t.get("releases", []) if r.get("status") == "draft"]
    if not draf:
        print("Tidak ada rilis draf di", track); sys.exit(1)
    r0 = draf[0]
    catatan = notes or (r0.get("releaseNotes") or [{}])[0].get("text", "")
    if not catatan:
        print("Catatan rilis kosong: isi catatan"); sys.exit(1)
    body = rilis_body([int(k) for k in r0["versionCodes"]], fraction, catatan)
    cek(requests.put(f"{API}/edits/{eid}/tracks/{track}", headers=H, json={"track": track, "releases": [body]}), "tracks.update")
    commit(eid)
    print(f"LUNCUR {r0['versionCodes']} -> {track} (fraction={fraction})")
elif sys.argv[1] == "naikkan":
    track, fraction = sys.argv[2], float(sys.argv[3])
    eid = edit_baru()
    t = cek(requests.get(f"{API}/edits/{eid}/tracks/{track}", headers=H), "tracks.get").json()
    jalan = [r for r in t.get("releases", []) if r.get("status") == "inProgress"]
    if not jalan:
        print("Tidak ada rilis berstatus inProgress di", track)
        sys.exit(1)
    r0 = jalan[0]
    body = {"versionCodes": r0["versionCodes"], "releaseNotes": r0.get("releaseNotes", [])}
    if fraction >= 1:
        body["status"] = "completed"
    else:
        body["status"] = "inProgress"; body["userFraction"] = fraction
    cek(requests.put(f"{API}/edits/{eid}/tracks/{track}", headers=H, json={"track": track, "releases": [body]}), "tracks.update")
    commit(eid)
    print(f"NAIK {r0['versionCodes']} di {track} -> fraction={fraction}")
else:
    sys.exit("aksi tidak dikenal")
