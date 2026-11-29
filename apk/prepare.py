"""Bereitet den Android-Bau vor (läuft in GitHub Actions).
1) kopiert die Web-App nach apk/www   2) passt das Android-Projekt an (Kamera, Symbol, Version)."""
import json, os, re, shutil, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
step = sys.argv[1]
if step == "www":
    www = os.path.join(here, "www"); shutil.rmtree(www, ignore_errors=True)
    man = json.load(open(os.path.join(root, "files.json"), encoding="utf-8"))
    for f in [x["path"] for x in man["files"]] + ["files.json"]:
        dst = os.path.join(www, f); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(os.path.join(root, f), dst)
    print("www:", len(man["files"]), "Dateien, Version", man["version"])
elif step == "android":
    a = os.path.join(here, "android", "app"); res = os.path.join(a, "src", "main", "res")
    mf = os.path.join(a, "src", "main", "AndroidManifest.xml"); s = open(mf, encoding="utf-8").read()
    if "android.permission.CAMERA" not in s:
        s = s.replace("</manifest>", '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>')
    s = s.replace('android:screenOrientation="unspecified"', 'android:screenOrientation="unspecified"')
    open(mf, "w", encoding="utf-8").write(s)
    shutil.rmtree(os.path.join(res, "mipmap-anydpi-v26"), ignore_errors=True)  # klassische Symbole verwenden
    for d in os.listdir(os.path.join(here, "res")):
        src = os.path.join(here, "res", d)
        if os.path.isdir(src): shutil.copytree(src, os.path.join(res, d), dirs_exist_ok=True)
    for d in os.listdir(res):
        p = os.path.join(res, d, "splash.png")
        if os.path.exists(p): shutil.copy(os.path.join(here, "res", "splash.png"), p)
    ver = json.load(open(os.path.join(root, "files.json"), encoding="utf-8"))["version"]
    code = int(os.environ.get("GITHUB_RUN_NUMBER", "1"))
    g = os.path.join(a, "build.gradle"); s = open(g, encoding="utf-8").read()
    s = re.sub(r"versionCode \d+", f"versionCode {code}", s); s = re.sub(r'versionName "[^"]*"', f'versionName "{ver}"', s)
    open(g, "w", encoding="utf-8").write(s)
    print("android: Version", ver, "Code", code)
