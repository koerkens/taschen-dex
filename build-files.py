# Erzeugt files.json (Liste aller Dateien mit Größe und Prüfsumme).
# Nach jeder Änderung ausführen und die Versionsnummer erhöhen: python3 build-files.py 1.0.1 "Was ist neu"
import hashlib, json, os, sys
root = os.path.dirname(os.path.abspath(__file__))
version = sys.argv[1] if len(sys.argv) > 1 else "1.0.0"
notes = sys.argv[2] if len(sys.argv) > 2 else ""
skip = {"files.json", "build-files.py", "README.md", ".nojekyll"}
files = []
for d, _, fs in os.walk(root):
    rel_d = d.replace(root, "")
    if "/." in rel_d or rel_d.startswith(("/apk", "/synology-dms")): continue  # Android-Hülle und NAS-Paket gehören nicht zur Web-App
    for f in sorted(fs):
        rel = os.path.relpath(os.path.join(d, f), root).replace(os.sep, "/")
        if rel in skip or rel.startswith(".") or rel == "sw.js": continue
        b = open(os.path.join(d, f), "rb").read()
        files.append({"path": rel, "size": len(b), "hash": hashlib.sha256(b).hexdigest()[:16]})
files.sort(key=lambda x: (x["path"] != "index.html", x["path"]))
json.dump({"version": version, "notes": notes, "files": files}, open(os.path.join(root, "files.json"), "w"), indent=1)
print(version, len(files), "Dateien,", sum(f["size"] for f in files) // 1048576, "MB")
