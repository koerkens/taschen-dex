/* Taschen-Dex – läuft komplett lokal. Internet nur für die Erstinstallation und Updates. */
(() => {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(4, "0");
const TC = {normal:"#9a9a78",fire:"#e5762f",water:"#4f86e8",grass:"#5ea544",electric:"#d8b21c",ice:"#5cbcc0",fighting:"#b8352d",poison:"#9142a0",ground:"#c9a050",flying:"#8b7fd8",psychic:"#e8507a",bug:"#94a524",rock:"#a99038",ghost:"#6a5596",dragon:"#6a3ef0",dark:"#5e4b40",steel:"#8a8aa6",fairy:"#d77fa8"};
const STATN = ["KP","Angriff","Verteidigung","Sp.-Angriff","Sp.-Verteid.","Initiative"];
const GENR = [[1,151],[152,251],[252,386],[387,493],[494,649],[650,721],[722,809],[810,905],[906,1025]];
const GENNAME = ["Kanto","Johto","Hoenn","Sinnoh","Einall","Kalos","Alola","Galar","Paldea"];
const MED = {plush:"Stofftier",game:"Videospiel",anime:"Serie / Film",card:"Sammelkarte",figure:"Figur",drawing:"Zeichnung",other:"Sonstiges"};
const MEDKEYS = Object.keys(MED);

let D = null, TYPES = {};
// Läuft die App als Android-App (Fire-Tablet)? Dann ist alles schon eingebaut.
const NATIVE = !!(window.Capacitor?.isNativePlatform?.() || window.Capacitor?.getPlatform?.() === "android" || window.androidBridge);
const APK_URL = "https://github.com/koerkens/taschen-dex/releases/latest";
// Fester Trainer über den Link, z. B. …/taschen-dex/?trainer=Ben – dann gibt es keine Namensabfrage
// Zwei Schreibweisen: …/taschen-dex/#trainer=Ben (stört den Amazon-Kinderfilter nicht) oder …/?trainer=Ben
const LINK_TRAINER = (() => { try {
  const h = /^#trainer=([^&]*)/i.exec(location.hash);
  return decodeURIComponent((h ? h[1] : new URLSearchParams(location.search).get("trainer")) || "").replace(/\+/g, " ").trim().slice(0, 24);
} catch { return ""; } })();
const routeOf = () => { const h = location.hash.slice(1); return !h || /^trainer=/i.test(h) ? "dex" : h; };
let found = {};
const ui = {q:"", gen:"0", type:"", show:"all"};
try { Object.assign(ui, JSON.parse(localStorage.getItem("tdex-ui") || "{}")); } catch {}
const saveUi = () => { try { localStorage.setItem("tdex-ui", JSON.stringify(ui)); } catch {} };

const spr = (n, cls = "") => {
  const i = n - 1, sheet = Math.floor(i / 128), j = i % 128, c = j % 16, r = Math.floor(j / 16);
  return `<div class="spr ${cls}" style="background-image:url(data/sheet${sheet}.png);background-position:${c/15*100}% ${r/7*100}%"></div>`;
};
const tyChips = t => `<div class="types">${t.map(x => `<span class="ty" style="--tc:${TC[x]}">${esc(TYPES[x]||x)}</span>`).join("")}</div>`;
const check = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const fmtDate = t => new Date(t).toLocaleDateString("de-DE", {day:"numeric", month:"long", year:"numeric"});
const fmtMB = b => (b / 1048576).toLocaleString("de-DE", {maximumFractionDigits: 0}) + " MB";
function toast(msg){ const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2800); }
function updatePill(){
  $("#pillN").textContent = Object.keys(found).length;
  const t = activeTrainer(), chip = $("#trainerChip");
  if (chip) { chip.hidden = !t; if (t) { chip.querySelector(".av").replaceWith(avatar(t)); chip.querySelector(".tn").textContent = t.name; } }
}

/* ================= Trainer ================= */
const TCOLORS = ["#d8432f","#2f7dd8","#3a9a4b","#c48a12","#8a4fd0","#d0528f","#1f9a9a","#6b6f78"];
let trainers = [], activeId = null;
const activeTrainer = () => trainers.find(t => t.id === activeId) || null;
function avatar(t, size = 26){
  const s = document.createElement("span"); s.className = "av"; s.style.cssText = `--ac:${t.color};width:${size}px;height:${size}px;font-size:${Math.round(size*0.5)}px`;
  s.textContent = (t.name.trim()[0] || "?").toUpperCase(); return s;
}
const avatarHtml = (t, size = 26) => avatar(t, size).outerHTML;

/* ================= Lokaler Speicher (IndexedDB) ================= */
const store = {
  db: null,
  open(){ return new Promise((res, rej) => {
    const r = indexedDB.open("taschen-dex", 2);
    r.onupgradeneeded = e => {
      const db = r.result;
      if (e.oldVersion < 1) { db.createObjectStore("found", {keyPath: "n"}); db.createObjectStore("meta"); }
      if (e.oldVersion < 2) { db.createObjectStore("trainers", {keyPath: "id"}); db.createObjectStore("finds", {keyPath: ["t", "n"]}).createIndex("t", "t"); }
    };
    r.onblocked = () => { const v = $("#view"); if (v && !D) v.innerHTML = `<div class="box" style="margin-top:12px"><b>Die App ist noch ein zweites Mal geöffnet.</b>
      <p style="margin:6px 0 0;color:var(--muted)">Für das Update muss die andere Fassung geschlossen werden. Schließe alle Browser-Tabs mit dem Taschen-Dex und die App selbst (in der Übersicht der offenen Apps wegwischen). Öffne die App dann neu.</p></div>`; };
    r.onsuccess = () => { this.db = r.result; this.db.onversionchange = () => { this.db.close(); location.reload(); }; res(); };
    r.onerror = () => rej(r.error);
  }); },
  // Ohne IndexedDB (z. B. manche Kinder-Browser) läuft alles im Arbeitsspeicher weiter
  mem: null,
  useMemory(){ this.mem = {trainers: new Map(), finds: new Map(), meta: new Map()}; },
  memTx(name, fn){ const m = this.mem; const out = fn({
      getAll: () => ({result: name === "found" ? [] : [...m[name].values()]}),
      put: (v, k) => { if (name === "meta") m.meta.set(k, v); else if (name === "trainers") m.trainers.set(v.id, v); else if (name === "finds") m.finds.set(v.t + ":" + v.n, v); },
      delete: k => { if (name === "trainers") m.trainers.delete(k); else if (name === "finds") m.finds.delete(k[0] + ":" + k[1]); },
      get: k => ({result: m.meta.get(k)}), clear(){},
      index: () => ({getAll: r => ({result: [...m.finds.values()].filter(v => v.t === r)}), openKeyCursor: r => { for (const [k, v] of m.finds) if (v.t === r) m.finds.delete(k); return {}; }})
    }); return Promise.resolve(out && out.result); },
  tx(name, mode, fn){ if (this.mem) return this.memTx(name, fn); return new Promise((res, rej) => {
    const t = this.db.transaction(name, mode), s = t.objectStore(name), out = fn(s);
    t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error);
  }); },
  legacy(){ return this.tx("found", "readonly", s => s.getAll()); },
  clearLegacy(){ return this.tx("found", "readwrite", s => s.clear()); },
  trainers(){ return this.tx("trainers", "readonly", s => s.getAll()); },
  putTrainer(t){ return this.tx("trainers", "readwrite", s => s.put(t)); },
  delTrainer(id){ return this.tx("trainers", "readwrite", s => s.delete(id)); },
  allFinds(){ return this.tx("finds", "readonly", s => s.getAll()); },
  finds(t){ return this.tx("finds", "readonly", s => s.index("t").getAll(this.mem ? t : IDBKeyRange.only(t))); },
  put(rec){ return this.tx("finds", "readwrite", s => s.put(rec)); },
  del(t, n){ return this.tx("finds", "readwrite", s => s.delete([t, n])); },
  delAllOf(t){ return this.tx("finds", "readwrite", s => { const q = s.index("t").openKeyCursor(this.mem ? t : IDBKeyRange.only(t)); q.onsuccess = () => { const c = q.result; if (c) { s.delete(c.primaryKey); c.continue(); } }; }); },
  getMeta(k){ return this.tx("meta", "readonly", s => s.get(k)); },
  setMeta(k, v){ return this.tx("meta", "readwrite", s => s.put(v, k)); }
};
/* ================= Notfall-Gedächtnis =================
   Manche Kinder-Browser löschen beim Schließen den Speicher der App. Trainer und gefundene
   Pokémon (ohne Fotos) stehen deshalb zusätzlich kompakt in einem Cookie und im localStorage. */
const MIRROR = "tdexm";
function bitsEncode(nums){ const b = new Uint8Array(129); nums.forEach(n => { b[n >> 3] |= 1 << (n & 7); }); let s = ""; b.forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function bitsDecode(str){ try { const s = atob(str.replace(/-/g, "+").replace(/_/g, "/")), out = []; for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); for (let k = 0; k < 8; k++) if (x & (1 << k)) { const n = i * 8 + k; if (n >= 1 && n <= 1025) out.push(n); } } return out; } catch { return []; } }
let mirrorTimer = 0;
function mirrorSave(){
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(async () => { try {
    const all = await store.allFinds();
    const pr = []; // Living-Dex-Projekte aller Trainer
    for (const t of trainers) { let ps = null; try { ps = await store.getMeta("projects:" + t.id); } catch {} (ps || []).forEach(x => { const hv = x.have || []; pr.push([t.id, x.id, x.kind, x.ref, x.name || "", x.created, bitsEncode(hv.filter(k => typeof k === "number")), hv.filter(k => typeof k === "string").join(","), (x.forms ? 1 : 0) + (x.shiny ? 2 : 0)]); }); }
    const v = encodeURIComponent(JSON.stringify({a: activeId, t: trainers.map(t => [t.id, t.name, t.color, t.created, bitsEncode(all.filter(r => r.t === t.id).map(r => r.n))]), p: pr}));
    try { localStorage.setItem(MIRROR, v); } catch {}
    if (v.length < 3800) document.cookie = `${MIRROR}=${v}; max-age=31536000; path=/; SameSite=Lax` + (location.protocol === "https:" ? "; Secure" : "");
  } catch {} }, 300);
}
function mirrorLoad(){
  let v = null; try { v = localStorage.getItem(MIRROR); } catch {}
  if (!v) { const m = document.cookie.match(/(?:^|; )tdexm=([^;]*)/); if (m) v = m[1]; }
  try { return v ? JSON.parse(decodeURIComponent(v)) : null; } catch { return null; }
}
async function mirrorRestore(){
  const d = mirrorLoad(); if (!d || !Array.isArray(d.t) || !d.t.length) return false;
  for (const [id, name, color, created, bits] of d.t) {
    if (!id || !name || trainers.some(t => t.id === id)) continue;
    const t = {id: String(id), name: String(name).slice(0, 24), color: TCOLORS.includes(color) ? color : TCOLORS[0], created: +created || Date.now()};
    trainers.push(t); await store.putTrainer(t);
    for (const n of bitsDecode(bits || "")) await store.put({t: t.id, n, at: Date.now(), medium: "other", thumb: null});
  }
  trainers.sort((a, b) => a.created - b.created);
  if (Array.isArray(d.p)) { const by = {}; for (const [tid, id, kind, ref, name, created, bits, fk, fl] of d.p) (by[tid] = by[tid] || []).push({id, kind, ref, name, created, have: bitsDecode(bits || "").concat(fk ? String(fk).split(",").filter(Boolean) : []), forms: !!(fl & 1), shiny: !!(fl & 2)});
    for (const tid in by) { try { if (!(await store.getMeta("projects:" + tid))) await store.setMeta("projects:" + tid, by[tid]); } catch {} } }
  const id = trainers.some(t => t.id === d.a) ? d.a : trainers[0]?.id; if (id) await switchTrainer(id);
  return trainers.length > 0;
}
async function saveFound(rec){
  rec = {...rec, t: activeId}; found[rec.n] = rec; updatePill();
  try { await store.put(rec); } catch { toast("Speichern fehlgeschlagen. Ist der Speicher voll?"); }
  mirrorSave();
}
async function removeFound(n){ delete found[n]; updatePill(); try { await store.del(activeId, n); } catch {} mirrorSave(); }
async function switchTrainer(id){
  activeId = id; found = {};
  try { localStorage.setItem("tdex-trainer", id); } catch {}
  try { await store.setMeta("active", id); (await store.finds(id)).forEach(r => found[r.n] = r); } catch {}
  await loadProjects(); ui.proj = null;
  updatePill(); mirrorSave();
}
async function createTrainer(name, color){
  const t = {id: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name.trim().slice(0, 24), color, created: Date.now()};
  trainers.push(t); await store.putTrainer(t); mirrorSave();
  if (trainers.length === 1) { // Funde aus der Version ohne Trainer übernehmen
    try { const old = await store.legacy(); for (const r of old) await store.put({...r, t: t.id}); if (old.length) await store.clearLegacy(); } catch {}
  }
  return t;
}
async function trainerCounts(){
  const c = {}; try { (await store.allFinds()).forEach(r => c[r.t] = (c[r.t] || 0) + 1); } catch {} return c;
}

/* ================= Offline-Installation & Updates ================= */
const off = {
  manifest: null, current: null, busy: false, progress: 0, msg: "",
  async currentName(){ try { const m = await caches.open("tdex-meta"); const r = await m.match("current"); return r ? await r.text() : null; } catch { return null; } },
  async localManifest(){
    const name = await this.currentName(); if (!name) return null;
    const c = await caches.open(name); const r = await c.match(new URL("files.json", location.href).href);
    return r ? r.json() : null;
  },
  async remoteManifest(){
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch("files.json?dl=" + Date.now(), {cache: "no-store", signal: ctl.signal}).finally(() => clearTimeout(tm));
    if (!r.ok) throw new Error("http " + r.status);
    return r.json();
  },
  async install(man, onProg){
    const name = "tdex-" + man.version, oldName = await this.currentName();
    const c = await caches.open(name), old = oldName ? await caches.open(oldName) : null;
    const oldMan = old ? await (await old.match(new URL("files.json", location.href).href))?.json().catch(() => null) : null;
    const oldHash = {}; (oldMan?.files || []).forEach(f => oldHash[f.path] = f.hash);
    const total = man.files.reduce((a, f) => a + f.size, 0); let done = 0;
    for (const f of man.files) {
      const key = new URL(f.path, location.href).href;
      if (await c.match(key)) { done += f.size; onProg(done / total); continue; }
      if (old && oldHash[f.path] === f.hash) { const r = await old.match(key); if (r) { await c.put(key, r); done += f.size; onProg(done / total); continue; } }
      const r = await fetch(f.path + "?dl=" + man.version, {cache: "no-store"});
      if (!r.ok || !r.body) throw new Error("Datei fehlt: " + f.path);
      // Direkt in den Speicher streamen, ohne die ganze Datei im Arbeitsspeicher zu halten (wichtig für Tablets)
      let got = 0; const base = done;
      const counted = r.body.pipeThrough(new TransformStream({transform(chunk, ctl){ got += chunk.length; onProg((base + Math.min(got, f.size)) / total); ctl.enqueue(chunk); }}));
      await c.put(key, new Response(counted, {headers: {"Content-Type": r.headers.get("Content-Type") || "application/octet-stream"}}));
      if (got < f.size) throw new Error("Datei unvollständig: " + f.path);
      done += f.size;
    }
    await c.put(new URL("./", location.href).href, await c.match(new URL("index.html", location.href).href));
    await c.put(new URL("files.json", location.href).href, new Response(JSON.stringify(man), {headers: {"Content-Type": "application/json"}}));
    const meta = await caches.open("tdex-meta"); await meta.put("current", new Response(name));
    for (const k of await caches.keys()) if (k.startsWith("tdex-") && k !== name && k !== "tdex-meta") await caches.delete(k);
    try { await navigator.storage?.persist?.(); } catch {}
    this.current = man;
  }
};

function renderSetup(){
  const el = $("#setup");
  if ((off.current || LINK_TRAINER || store.mem) && !off.busy) { el.hidden = true; return; }
  el.hidden = false;
  if (off.busy) {
    el.innerHTML = `<div class="setup"><b>Lade App für den Offline-Betrieb …</b><div class="prog"><i id="progBar" style="width:${off.progress*100}%"></i></div>
      <div class="eyebrow" id="progTxt">${Math.round(off.progress*100)} %</div></div>`;
    return;
  }
  const size = off.manifest ? fmtMB(off.manifest.files.reduce((a, f) => a + f.size, 0)) : "ca. 105 MB";
  el.innerHTML = `<div class="setup"><b>Einmal einrichten, dann läuft alles ohne Internet</b>
    <span style="color:var(--muted)">Die App lädt einmalig ${size} herunter (Pokémon-Daten und die Erkennungs-KI). Am besten im WLAN.</span>
    ${off.msg ? `<span style="color:var(--accent)">${esc(off.msg)}</span>` : ""}
    <div class="row"><button class="btn primary" id="bInstall">Jetzt herunterladen</button></div></div>`;
  $("#bInstall").onclick = () => runInstall();
}
async function runInstall(man){
  off.busy = true; off.progress = 0; off.msg = ""; renderSetup();
  try {
    man = man || off.manifest || await off.remoteManifest();
    try { await navigator.storage?.persist?.(); } catch {}
    try { const est = await navigator.storage?.estimate?.(), need = man.files.reduce((a, f) => a + f.size, 0);
      if (est && est.quota && est.quota - (est.usage || 0) < need * 1.05) throw new Error(`zu wenig Speicher: Dieser Browser erlaubt nur ${fmtMB(est.quota - (est.usage || 0))}, gebraucht werden ${fmtMB(need)}`); } catch (e) { if (String(e.message).startsWith("zu wenig")) throw e; }
    await off.install(man, p => { off.progress = p; const b = $("#progBar"), t = $("#progTxt"); if (b) b.style.width = (p*100) + "%"; if (t) t.textContent = Math.round(p*100) + " %"; });
    off.busy = false; renderSetup(); toast("Fertig! Die App funktioniert jetzt offline."); render();
  } catch (e) {
    let why = String(e && (e.name === "QuotaExceededError" ? "Speicher voll" : e.message) || e);
    try { const est = await navigator.storage?.estimate?.(); if (est && est.quota) why += ` · erlaubt: ${fmtMB(est.quota)}, belegt: ${fmtMB(est.usage || 0)}`; } catch {}
    off.busy = false; off.msg = `Download unterbrochen (${why}). Tippe nochmal auf „Jetzt herunterladen“, es geht dort weiter, wo es aufgehört hat.`; renderSetup();
  }
}

/* ================= Lokale KI (CLIP, läuft im Browser) ================= */
const ai = { sess: null, ref: null, med: null, loading: null, N: 1025, K: 7, DIM: 512 };
function f16(buf){
  const u = new Uint16Array(buf), out = new Float32Array(u.length);
  for (let i = 0; i < u.length; i++) {
    const h = u[i], s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
    out[i] = e === 0 ? s * m * 5.960464477539063e-8 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * Math.pow(2, e - 15);
  }
  return out;
}
function loadAI(){
  if (ai.loading) return ai.loading;
  ai.loading = (async () => {
    ort.env.wasm.wasmPaths = new URL("vendor/", location.href).href;
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    const [model, emb, med] = await Promise.all([
      fetch("model/vision.onnx").then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }),
      fetch("data/emb.bin").then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }),
      fetch("data/medium.json").then(r => r.json())
    ]);
    ai.sess = await ort.InferenceSession.create(new Uint8Array(model), {executionProviders: ["wasm"], graphOptimizationLevel: "all"});
    ai.ref = f16(emb); ai.med = med; ai.K = med.K;
  })();
  ai.loading.catch(() => { ai.loading = null; });
  return ai.loading;
}
const MEAN = [0.48145466, 0.4578275, 0.40821073], STD = [0.26862954, 0.26130258, 0.27577711];
// Drei Ausschnitte: ganzes Bild, mittiges Quadrat, enger Zoom – so klappt es bei nahen und fernen Fotos.
function crops(src){
  const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height;
  const out = [], s = Math.min(w, h), L = Math.max(w, h);
  const make = (draw) => { const c = document.createElement("canvas"); c.width = c.height = 224; const g = c.getContext("2d", {willReadFrequently: true});
    g.fillStyle = "#fff"; g.fillRect(0, 0, 224, 224); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; draw(g); return g.getImageData(0, 0, 224, 224).data; };
  out.push(make(g => { const k = 224 / L; g.drawImage(src, (224 - w*k)/2, (224 - h*k)/2, w*k, h*k); }));
  out.push(make(g => g.drawImage(src, (w - s)/2, (h - s)/2, s, s, 0, 0, 224, 224)));
  const z = s * 0.7; out.push(make(g => g.drawImage(src, (w - z)/2, (h - z)/2, z, z, 0, 0, 224, 224)));
  return out;
}
function toTensor(list){
  const n = list.length, a = new Float32Array(n * 3 * 224 * 224), P = 224 * 224;
  list.forEach((px, b) => { const o = b * 3 * P;
    for (let i = 0; i < P; i++) for (let ch = 0; ch < 3; ch++) a[o + ch*P + i] = (px[i*4 + ch] / 255 - MEAN[ch]) / STD[ch]; });
  return new ort.Tensor("float32", a, [n, 3, 224, 224]);
}
async function embed(pixList){
  const out = [];
  for (const px of pixList) { // einzeln, spart Speicher auf dem Handy
    const r = await ai.sess.run({pixel_values: toTensor([px])});
    const e = r.image_embeds.data; let nrm = 0; for (let i = 0; i < 512; i++) nrm += e[i]*e[i]; nrm = Math.sqrt(nrm);
    out.push(Float32Array.from(e, v => v / nrm));
  }
  return out;
}
const W_TEXT = 0.25, W_IMG = 0.75; // Standardwerte; die abgestimmten Werte stehen in data/medium.json
function rank(embs){
  const {N, K, DIM, ref} = ai, wt = ai.med.wText ?? W_TEXT, wi = ai.med.wImg ?? W_IMG;
  const best = new Float32Array(N).fill(-9);
  for (const q of embs) for (let i = 0; i < N; i++) {
    const base = i * K * DIM; let txt = 0, img = -9;
    for (let k = 0; k < K; k++) { let d = 0; const o = base + k*DIM; for (let j = 0; j < DIM; j++) d += q[j] * ref[o + j]; if (k === 0) txt = d; else if (d > img) img = d; }
    const s = wt * txt + wi * img;
    if (s > best[i]) best[i] = s;
  }
  const idx = Array.from(best.keys()).sort((a, b) => best[b] - best[a]).slice(0, 5);
  const T = ai.med.temp ?? 100, mx = best[idx[0]];
  let z = 0; for (let i = 0; i < N; i++) z += Math.exp((best[i] - mx) * T);
  return idx.map(i => ({n: i + 1, p: Math.exp((best[i] - mx) * T) / z}));
}
function guessMedium(embs){
  const m = ai.med.media; let bestK = "other", bestS = -9;
  for (const k of Object.keys(m)) { let s = 0; for (const q of embs) { let d = 0; for (let j = 0; j < 512; j++) d += q[j] * m[k][j]; s += d; } if (s > bestS) { bestS = s; bestK = k; } }
  return bestK;
}

/* ================= KI-Beschreibungssuche (Deutsch, lokal) ================= */
const ks = {sess: null, loading: null, vocab: null, ref: null, d: null, tf: null, dl: null, df: null, avgdl: 0, voc: null};
function isPunct(ch){ const c = ch.codePointAt(0); return (c >= 33 && c <= 47) || (c >= 58 && c <= 64) || (c >= 91 && c <= 96) || (c >= 123 && c <= 126) || /\p{P}/u.test(ch); }
function bertTokenize(text){
  text = text.replace(/[\u0000�]/g, "").replace(/[\t\n\r]/g, " ").replace(/[\p{Cc}\p{Cf}]/gu, "");
  const words = [];
  for (const chunk of text.split(/\s+/)) { if (!chunk) continue; let cur = "";
    for (const ch of chunk) { if (isPunct(ch)) { if (cur) words.push(cur); words.push(ch); cur = ""; } else cur += ch; }
    if (cur) words.push(cur); }
  const V = ks.vocab, ids = [V.get("[CLS]")], unk = V.get("[UNK]");
  for (const w of words) {
    const chars = [...w]; if (chars.length > 100) { ids.push(unk); continue; }
    const sub = []; let start = 0, bad = false;
    while (start < chars.length) {
      let end = chars.length, hit = null;
      while (start < end) { let s = chars.slice(start, end).join(""); if (start > 0) s = "##" + s; if (V.has(s)) { hit = V.get(s); break; } end--; }
      if (hit === null) { bad = true; break; } sub.push(hit); start = end;
    }
    if (bad) ids.push(unk); else ids.push(...sub);
  }
  return ids.slice(0, 127).concat([3]); // [CLS]=2, [SEP]=3 im gekürzten Wortschatz
}
function normW(w){
  w = w.toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss");
  for (const suf of ["ern","en","er","es","em","e","n","s"]) if (w.endsWith(suf) && w.length - suf.length >= 3) return w.slice(0, -suf.length);
  return w;
}
function loadKS(){
  if (ks.loading) return ks.loading;
  ks.loading = (async () => {
    ort.env.wasm.wasmPaths = new URL("vendor/", location.href).href; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    const get = (u, t) => fetch(u).then(r => { if (!r.ok) throw 0; return r[t](); });
    const [model, vocab, ref, d] = await Promise.all([get("model/text.onnx", "arrayBuffer"), get("data/vocab.json", "json"), get("data/search.bin", "arrayBuffer"), get("data/search.json", "json")]);
    ks.vocab = new Map(vocab.map((t, i) => [t, i])); ks.ref = f16(ref); ks.d = d;
    ks.stop = new Set(d.stop); ks.tf = []; ks.dl = []; ks.df = new Map();
    for (const doc of d.docs) { const m = new Map(), ws = doc.split(" "); for (const w of ws) m.set(w, (m.get(w) || 0) + 1);
      ks.tf.push(m); ks.dl.push(ws.length); for (const w of m.keys()) ks.df.set(w, (ks.df.get(w) || 0) + 1); }
    ks.avgdl = ks.dl.reduce((a, b) => a + b, 0) / ks.dl.length; ks.voc = [...ks.df.keys()];
    ks.sess = await ort.InferenceSession.create(new Uint8Array(model), {executionProviders: ["wasm"]});
  })();
  ks.loading.catch(() => { ks.loading = null; });
  return ks.loading;
}
function qTerms(q){
  const out = [];
  for (const w of q.toLowerCase().match(/[a-zäöüß]+/g) || []) { if (ks.stop.has(w)) continue; out.push(normW(w)); if (ks.d.syn[w]) out.push(normW(ks.d.syn[w])); }
  return out;
}
function bm25(terms){
  const N = ks.tf.length, s = new Float32Array(N), ex = new Map(), df = ks.df;
  const put = (w, x) => ex.set(w, Math.max(ex.get(w) || 0, x));
  for (const w of terms) {
    if (df.has(w)) put(w, 1);
    if (w.length >= 3) for (const v of ks.voc) if (v !== w && (v.startsWith(w) || (w.length >= 4 && v.includes(w)))) put(v, 0.6);
    if (!df.has(w)) for (let k = 3; k < w.length - 2; k++) { const a = w.slice(0, k), b = normW(w.slice(k)); if (df.has(a) && df.has(b)) { put(a, 0.8); put(b, 0.8); } }
  }
  for (const [w, wt] of ex) {
    const n = df.get(w); if (!n) continue; const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
    for (let i = 0; i < N; i++) { const f = ks.tf[i].get(w); if (f) s[i] += wt * idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * ks.dl[i] / ks.avgdl)); }
  }
  return s;
}
function zs(a){ let m = 0; for (const v of a) m += v; m /= a.length; let s = 0; for (const v of a) s += (v - m) ** 2; s = Math.sqrt(s / a.length) + 1e-9; return Float32Array.from(a, v => (v - m) / s); }
async function describeSearch(q){
  await loadKS();
  const text = q.trim().split(/\s+/).map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
  const ids = bertTokenize(text), L = ids.length;
  const r = await ks.sess.run({input_ids: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, L]), attention_mask: new ort.Tensor("int64", new BigInt64Array(L).fill(1n), [1, L])});
  const e = r.text_embeds.data, N = 1025, K = 5, img = new Float32Array(N), fl = new Float32Array(N), ge = new Float32Array(N);
  for (let i = 0; i < N; i++) { let best = -9;
    for (let k = 0; k < K; k++) { let d = 0; const o = (i*K + k) * 512; for (let j = 0; j < 512; j++) d += e[j] * ks.ref[o + j]; if (k < 3) { if (d > best) best = d; } else if (k === 3) fl[i] = d; else ge[i] = d; }
    img[i] = best; }
  const terms = qTerms(q), tset = new Set(terms), W = ks.d.w;
  const zi = zs(img), zf = zs(fl), zg = zs(ge), zb = zs(bm25(terms));
  const out = [];
  for (let i = 0; i < N; i++) {
    const col = tset.has(ks.d.color[i]) ? 1 : 0, ty = ks.d.types[i].some(t => tset.has(t)) ? 1 : 0;
    out.push({n: i + 1, s: W.img*zi[i] + W.fl*zf[i] + W.ge*zg[i] + W.bm*zb[i] + W.col*col + W.ty*ty});
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 8);
}

/* ================= Professor (Sprachausgabe des Handys, offline) ================= */
const PROF_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#cfe3ea"/>
  <path d="M10 64c2-12 10-18 22-18s20 6 22 18z" fill="#fff" stroke="#9fb3ba" stroke-width="1.5"/><path d="M27 46l5 9 5-9" fill="#3c6e8f"/>
  <ellipse cx="32" cy="31" rx="13" ry="15" fill="#f1c9a5"/>
  <path d="M18 28c-1-11 6-17 14-17s15 6 14 17c-2-5-5-8-8-8-3 3-9 3-13 1-3 1-6 3-7 7z" fill="#e8e8e8" stroke="#bdbdbd"/>
  <circle cx="26.5" cy="31" r="4.2" fill="none" stroke="#3a3a3a" stroke-width="1.6"/><circle cx="37.5" cy="31" r="4.2" fill="none" stroke="#3a3a3a" stroke-width="1.6"/>
  <path d="M30.7 31h2.6" stroke="#3a3a3a" stroke-width="1.6"/><circle cx="26.5" cy="31.5" r="1.3" fill="#3a3a3a"/><circle cx="37.5" cy="31.5" r="1.3" fill="#3a3a3a"/>
  <path d="M27 39q5 4 10 0" fill="none" stroke="#9a5b45" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const STATSPOKEN = ["seine Ausdauer","sein Angriff","seine Verteidigung","sein Spezial-Angriff","seine Spezial-Verteidigung","seine Schnelligkeit"];
const num = x => x.toLocaleString("de-DE", {maximumFractionDigits: 1});
function sizeCompare(m){
  if (m < 0.3) return "so klein, dass es in eine Hosentasche passen würde";
  if (m < 0.6) return "etwa so groß wie eine Katze";
  if (m < 1.0) return "etwa so groß wie ein Kindergartenkind";
  if (m < 1.5) return "etwa so groß wie ein Schulkind";
  if (m < 2.1) return "etwa so groß wie ein Erwachsener";
  if (m < 4) return "größer als eine Zimmertür";
  if (m < 10) return "so groß wie ein Haus";
  return "riesig, größer als ein Wal";
}
function weightCompare(kg){
  if (kg < 1) return "leichter als ein Liter Milch";
  if (kg < 6) return "ungefähr so schwer wie eine Katze";
  if (kg < 20) return "ungefähr so schwer wie ein Hund";
  if (kg < 45) return "ungefähr so schwer wie ein Schulkind";
  if (kg < 120) return "ungefähr so schwer wie ein Erwachsener";
  if (kg < 400) return "so schwer wie ein Bär";
  if (kg < 1200) return "so schwer wie ein Auto";
  return "schwerer als ein Lastwagen voller Steine";
}
function profScript(n){
  const m = D[n-1], t = activeTrainer(), f = found[n], who = t ? t.name : "junger Trainer";
  const ty = m.t.map(x => TYPES[x] || x), out = [];
  const young = !!OWN_AGE[profPref("age", "jung und motiviert")]?.young && useOwnVoice();
  if (young) out.push(n % 2 ? `Hey ${who}! Wow, schau mal, wen wir hier haben!` : `Super, ${who}! Das wird spannend!`);
  else out.push(n % 2 ? `Hallo ${who}! Schön, dass du da bist.` : `Ah, ${who}! Gut, dass du fragst.`);
  out.push(`Das hier ist ${m.de}, Nummer ${n} im Pokédex.`);
  out.push(`${m.de} ist ein ${m.g}${m.leg ? ", und zwar ein legendäres! Davon gibt es nur ganz wenige" : m.myth ? ", und zwar ein mysteriöses! Man bekommt es fast nie zu sehen" : ""}.`);
  out.push(ty.length > 1 ? `Es gehört zu den Typen ${ty[0]} und ${ty[1]}.` : `Es ist vom Typ ${ty[0]}.`);
  if (m.f) out.push(...m.f.split(/(?<=[.!?])\s+/));
  out.push(`${m.de} ist ${num(m.h/10)} Meter groß, also ${sizeCompare(m.h/10)}. Und es wiegt ${num(m.w/10)} Kilogramm, das ist ${weightCompare(m.w/10)}.`);
  const best = m.s.indexOf(Math.max(...m.s)); out.push(`Seine größte Stärke ist ${STATSPOKEN[best]}.`);
  const pre = m.from ? D[m.from-1] : null, next = D.filter(x => x.from === n);
  if (pre) out.push(`Es entwickelt sich aus ${pre.de}.`);
  if (next.length === 1) out.push(`Wenn es stärker wird, kann es sich zu ${next[0].de} entwickeln.`);
  else if (next.length > 1) out.push(`Es kann sich auf ${next.length} verschiedene Arten weiterentwickeln, zum Beispiel zu ${next[0].de} oder ${next[1].de}.`);
  if (!pre && !next.length) out.push("Es entwickelt sich nicht weiter.");
  if (f) out.push(`Du hast ${m.de} schon entdeckt${MED[f.medium] && f.medium !== "other" ? `, und zwar als ${MED[f.medium]}` : ""}. ${young ? "Mega, richtig stark gemacht!" : "Großartige Arbeit!"}`);
  else out.push(`Du hast ${m.de} noch nicht entdeckt. Halte die Augen offen und mach ein Foto, wenn du es siehst!`);
  out.push(young ? "Los geht's, ab auf Entdeckungstour!" : "Viel Erfolg beim Sammeln!");
  return out.filter(Boolean);
}
const prof = {speaking: false, voices: [], token: 0};
const synth = window.speechSynthesis;
function loadVoices(){ if (!synth) return []; prof.voices = synth.getVoices().filter(v => /^de(-|_|$)/i.test(v.lang)); return prof.voices; }
if (synth) { loadVoices(); synth.addEventListener?.("voiceschanged", loadVoices); }
function pickVoice(){
  const vs = prof.voices; if (!vs.length) return null;
  let saved = null; try { saved = localStorage.getItem("tdex-voice"); } catch {}
  const s = vs.find(v => v.voiceURI === saved); if (s) return s;
  const male = /(male|männ|mann|markus|yannick|martin|stefan|helmut|hans|viktor|conrad|killian|florian|jonas|deb|deg|-x-.*#male)/i;
  return vs.find(v => male.test(v.name) && v.localService) || vs.find(v => male.test(v.name)) || vs.find(v => v.localService) || vs[0];
}
const PROF_RATE = {ruhig: 0.95, normal: 1.1, schnell: 1.25}, PROF_PITCH = {normal: 1.0, tief: 0.8, "sehr tief": 0.65};
function profPref(k, def){ try { return localStorage.getItem("tdex-" + k) || def; } catch { return def; } }
// Sätze zu größeren Stücken bündeln: weniger Pausen, flüssigeres Sprechen
function chunkLines(lines, max = 260){
  const out = []; let cur = "";
  for (const l of lines) { if (cur && (cur + " " + l).length > max) { out.push(cur); cur = l; } else cur = cur ? cur + " " + l : l; }
  if (cur) out.push(cur); return out;
}
/* Eigene Professor-Stimme (läuft in tts-worker.js) */
const OWN_LS = {ruhig: 1.0, normal: 0.85, schnell: 0.74}, OWN_RATE = {normal: 1.0, tief: 0.9, "sehr tief": 0.82};
// Altersklang: tiefer und langsamer abspielen, leichtes Zittern (Vibrato + Tremolo), weicherer Klang
const OWN_AGE = {
  normal:     {rate: 1.0,  vib: 0,  trem: 0,    lp: 0,    pause: 0.15},
  "jung und motiviert": {rate: 1.1, lsMul: 1.0, noiseW: 0.55, vib: 0, trem: 0, lp: 0, presence: 4, pause: 0.22, young: true},
  erfahren:   {rate: 0.97, vib: 0,  trem: 0,    lp: 0, warm: 2, presence: 3, pause: 0.3},
  alt:        {rate: 0.94, vib: 14, trem: 0.06, lp: 4800, pause: 0.25},
  "sehr alt": {rate: 0.9,  vib: 24, trem: 0.1,  lp: 3800, pause: 0.35}
};
function ageChain(ctx, cfg){
  // gemeinsame Effektkette für alle Stücke einer Erklärung
  let input = ctx.destination;
  if (cfg.presence) { const pz = ctx.createBiquadFilter(); pz.type = "peaking"; pz.frequency.value = 3000; pz.Q.value = 0.8; pz.gain.value = cfg.presence; pz.connect(input); input = pz; }
  if (cfg.warm) { const w = ctx.createBiquadFilter(); w.type = "lowshelf"; w.frequency.value = 220; w.gain.value = cfg.warm; w.connect(input); input = w; }
  if (cfg.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cfg.lp; f.Q.value = 0.5; f.connect(input); input = f; }
  if (cfg.trem) {
    const g = ctx.createGain(); g.gain.value = 1 - cfg.trem; g.connect(input);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2; const d = ctx.createGain(); d.gain.value = cfg.trem;
    lfo.connect(d); d.connect(g.gain); lfo.start(); input = g; own.lfos.push(lfo);
  }
  let vib = null;
  if (cfg.vib) { const lfo = ctx.createOscillator(); lfo.frequency.value = 5.6; vib = ctx.createGain(); vib.gain.value = cfg.vib; lfo.connect(vib); lfo.start(); own.lfos.push(lfo); }
  return {input, vib};
}
const own = {worker: null, pending: new Map(), id: 0, ctx: null, sources: [], failed: false};
const aiReady = () => !!off.current || navigator.onLine; // offline eingerichtet oder gerade online
const useOwnVoice = () => profPref("engine", "own") === "own" && !own.failed && aiReady();
function ownWorker(){
  if (!own.worker) {
    own.worker = new Worker("tts-worker.js");
    own.worker.onmessage = e => { const m = e.data, p = own.pending.get(m.id); if (!p) return; own.pending.delete(m.id); m.type === "error" ? p.rej(m.msg) : p.res(m.audio); };
    own.worker.onerror = () => { own.failed = true; for (const p of own.pending.values()) p.rej("worker"); own.pending.clear(); };
  }
  return own.worker;
}
function ownCall(msg){ const id = ++own.id; return new Promise((res, rej) => { own.pending.set(id, {res, rej}); ownWorker().postMessage({...msg, id}); }); }
function ownWarmup(){ if (useOwnVoice()) ownCall({type: "init"}).catch(() => { own.failed = true; }); }
// Aussprache-Hilfe für die Professor-Stimme: Namen so geschrieben, wie man sie spricht.
const SAY = {"Pokémon":"Pokemon","Pokédex":"Pokedex","Pikachu":"Pikatschu","Raichu":"Raitschu","Pichu":"Pitschu","Schiggy":"Schiggi","Raupy":"Raupi",
"Krabby":"Krabbi","Phanpy":"Fanpi","Magby":"Magbi","Manaphy":"Manafi","Burmy":"Burmi","Waaty":"Wati","Froxy":"Froxi","Wolly":"Wolli","Yuyu":"Juju",
"Nidoqueen":"Nidokwien","Nockchan":"Nocktschan","Chaneira":"Tschaneira","Porygon":"Porigon","Porygon2":"Porigon 2","Porygon-Z":"Porigon Z",
"Mewtu":"Mijutu","Mew":"Miju","Hoothoot":"Hut Hut","Ledyba":"Lediba","Togetic":"Togetik","Yanma":"Janma","Yanmega":"Janmega","Icognito":"Ikognito",
"Magcargo":"Magkargo","Octillery":"Oktilleri","Donphan":"Donfan","Farbeagle":"Farbiegel","Raikou":"Raiko","Suicune":"Suikune","Ho-Oh":"Ho Oh",
"Celebi":"Selebi","Reptain":"Reptehn","Fiffyen":"Fiffien","Magnayen":"Magnajen","Nincada":"Ninkada","Ninjask":"Nindschask","Ninjatom":"Nindschatom",
"Hariyama":"Harijama","Eneco":"Eneko","Volbeat":"Volbiet","Wailmer":"Wehlmer","Wailord":"Wehlord","Camaub":"Kamaub","Camerupt":"Kamerupt",
"Kecleon":"Kekleon","Shuppet":"Schuppet","Relicanth":"Relikant","Regice":"Regeis","Registeel":"Registiel","Kyogre":"Kaiogre","Groudon":"Graudon",
"Rayquaza":"Rehkwasa","Jirachi":"Dschiratschi","Deoxys":"Deoxis","Sheinux":"Scheinux","Charmian":"Scharmian","Shnurgarst":"Schnurgarst",
"Shnebedeck":"Schnebedeck","Lucario":"Lukario","Frosdedje":"Frosdedsche","Heatran":"Hietran","Cresselia":"Kresselia","Phione":"Fione",
"Shaymin":"Scheemin","Arceus":"Arkeus","Victini":"Viktini","Yorkleff":"Jorkleff","Felilou":"Felilu","Vegichita":"Vegitschita","Grillchita":"Grilltschita",
"Sodachita":"Sodatschita","Picochilla":"Pikotschilla","Chillabell":"Tschillabell","Piccolente":"Pikkolente","Cavalanzas":"Kavalanzas","Lin-Fu":"Lin Fu",
"Wie-Shu":"Wie Schu","Sharfax":"Scharfax","Shardrago":"Schardrago","Caesurio":"Zäsurio","Washakwil":"Waschakwil","Flabébé":"Flabebe","Pam-Pam":"Pam Pam",
"Coiffwaff":"Koaffwaff","Calamanero":"Kalamanero","Scampisto":"Skampisto","Clavion":"Klavion","Pumpdjinn":"Pumpdschinn","eF-eM":"Ef Em",
"Yveltal":"Iweltal","Diancie":"Diansi","Hoopa":"Hupa","Volcanion":"Volkanion","Choreogel":"Koreogel","Bandelby":"Bandelbi","Curelei":"Kurelei",
"Typ:Null":"Typ Null","Sen-Long":"Sen Long","Kapu-Riki":"Kapu Riki","Kapu-Fala":"Kapu Fala","Kapu-Toro":"Kapu Toro","Kapu-Kime":"Kapu Kime",
"Cosmog":"Kosmog","Cosmovum":"Kosmovum","Necrozma":"Nekrozma","Marshadow":"Marschado","Chimpep":"Tschimpep","Chimstix":"Tschimstix","Cottini":"Kottini",
"Cottomi":"Kottomi","Montecarbo":"Montekarbo","Sanaconda":"Sanakonda","Kaocto":"Kaokto","Fatalitee":"Fatalitie","Coronospa":"Koronospa","Cupidos":"Kupidos",
"Micrick":"Mikrick","Crimanzo":"Krimanzo","Chilingel":"Tschilingel","Cryospino":"Kryospino","Chongjian":"Tschongdschian","Baojian":"Baodschian",
"Mortcha":"Morttscha","Fatalitcha":"Fatalittscha","Ampharos":"Amfaros","Corasonn":"Korasonn","Aerodactyl":"Aerodaktül","Vulpix":"Vulpix",
"Kicklee":"Kicklie","Seemon":"Siemon","Wingull":"Wingall","Lugia":"Lugia","Eevee":"Iwi","Hypno":"Hüpno","Lithomith":"Litomit","Castellith":"Kastellit",
"Zacian":"Zatsian","Zamazenta":"Zamazenta","Toxiquak":"Toxikwak","Quajutsu":"Kwadschutsu","Jiutesto":"Dschiutesto"};
function sayNames(t){
  return t.replace(/[A-Za-zÄÖÜäöüßéÉ][\wÄÖÜäöüßéÉ:-]*[\wé]/g, w => SAY[w] ?? (w.includes("é") ? w.replace(/é/g, "e") : w));
}
function ttsText(t){ return sayNames(t).replace(/(\d) m\b/g, "$1 Meter").replace(/(\d) kg\b/g, "$1 Kilogramm").replace(/(\d) cm\b/g, "$1 Zentimeter"); }
// Satzweise sprechen: kurze Stücke sind auf langsamen Tablets schneller fertig.
// Sehr kurze Sätze werden mit dem nächsten verbunden, sehr lange am Komma geteilt.
function chunkOwn(lines){
  const parts = [];
  for (const l of lines) {
    if (l.length <= 150) { parts.push(l); continue; }
    let cur = ""; for (const p of l.split(/(?<=,)\s+/)) { if (cur && (cur + " " + p).length > 150) { parts.push(cur); cur = p; } else cur = cur ? cur + " " + p : p; }
    if (cur) parts.push(cur);
  }
  const out = [];
  for (const p of parts) { if (out.length && out[out.length-1].length < 40 && (out[out.length-1] + " " + p).length <= 150) out[out.length-1] += " " + p; else out.push(p); }
  return out;
}
// Fertig gerechnete Sätze merken: Prefetch und Wiederholungen sind dann sofort da
const ownCache = new Map();
function ownVoiceParams(){
  const age = OWN_AGE[profPref("age", "jung und motiviert")] ?? OWN_AGE["jung und motiviert"];
  return {age, rate: (OWN_RATE[profPref("pitch", "tief")] ?? 0.9) * age.rate, ls: (OWN_LS[profPref("rate", "normal")] ?? 0.85) * (age.lsMul || 1), noiseW: age.noiseW};
}
function ownSynth(text, ls, noiseW){
  const key = ls + "|" + noiseW + "|" + text;
  if (ownCache.has(key)) { const v = ownCache.get(key); ownCache.delete(key); ownCache.set(key, v); return v; }
  const p = ownCall({type: "synth", text: ttsText(text), lengthScale: ls, noiseW});
  p.catch(() => ownCache.delete(key));
  ownCache.set(key, p); while (ownCache.size > 60) ownCache.delete(ownCache.keys().next().value);
  return p;
}
// Nacheinander rechnen (der Hintergrund-Rechner ist nie untätig), abbrechen sobald der Professor gestoppt wird
function ownQueue(chunks, ls, noiseW, tok, max = Infinity){
  let prev = Promise.resolve(); const jobs = [];
  chunks.slice(0, max).forEach(c => { prev = prev.then(() => tok === prof.token ? ownSynth(c, ls, noiseW) : null); jobs.push(prev); });
  return jobs;
}
function ownPrefetch(n){
  if (!useOwnVoice()) return;
  const tok = prof.token, {ls, noiseW} = ownVoiceParams();
  ownQueue(chunkOwn(profScript(n)), ls, noiseW, tok, 3).forEach(j => j.catch(() => {}));
}
async function ownSpeak(chunks, onLine, onEnd){
  const tok = prof.token;
  if (!own.ctx || own.ctx.state === "closed") own.ctx = new (window.AudioContext || window.webkitAudioContext)();
  const ctx = own.ctx; ctx.resume().catch(() => {});
  const {age, rate, ls, noiseW} = ownVoiceParams();
  own.lfos = own.lfos || []; const chain = ageChain(ctx, age);
  own.sources = []; let t = 0;
  const jobs = ownQueue(chunks, ls, noiseW, tok);
  for (let i = 0; i < chunks.length; i++) {
    const audio = await jobs[i]; if (tok !== prof.token || !audio) return;
    const buf = ctx.createBuffer(1, audio.length, 22050); buf.copyToChannel(audio, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate; src.connect(chain.input);
    if (chain.vib && src.detune) chain.vib.connect(src.detune);
    t = Math.max(t, ctx.currentTime + 0.03); src.start(t); own.sources.push(src);
    const k = i; setTimeout(() => tok === prof.token && onLine?.(k), Math.max(0, (t - ctx.currentTime) * 1000));
    t += buf.duration / rate + age.pause;
  }
  setTimeout(() => { if (tok === prof.token) { prof.speaking = false; (own.lfos || []).forEach(o => { try { o.stop(); } catch {} }); own.lfos = []; onEnd?.(); } }, Math.max(0, (t - ctx.currentTime) * 1000));
}
function profStop(){
  prof.token++; prof.speaking = false; try { synth?.cancel(); } catch {}
  own.sources.forEach(s => { try { s.stop(); } catch {} }); own.sources = [];
  (own.lfos || []).forEach(o => { try { o.stop(); } catch {} }); own.lfos = [];
  const b = $("#bProf"); if (b) b.classList.remove("on");
}
function profSpeak(lines, onLine, onEnd, onFail){
  profStop();
  if (useOwnVoice()) {
    prof.speaking = true;
    ownSpeak(lines, onLine, onEnd).catch(() => { own.failed = true; prof.speaking = false; onFail ? onFail() : profSpeak(lines, onLine, onEnd); });
    return;
  }
  if (!synth) { onEnd?.("nosynth"); return; }
  const v = pickVoice(), tok = ++prof.token; prof.speaking = true; let i = 0;
  const next = () => {
    if (tok !== prof.token) return;
    if (i >= lines.length) { prof.speaking = false; onEnd?.(); return; }
    const u = new SpeechSynthesisUtterance(lines[i]); u.lang = v?.lang || "de-DE"; if (v) u.voice = v;
    u.pitch = PROF_PITCH[profPref("pitch", "tief")] ?? 0.8; u.rate = PROF_RATE[profPref("rate", "normal")] ?? 1.1;
    const k = i; u.onstart = () => tok === prof.token && onLine?.(k);
    u.onend = () => { i++; next(); }; u.onerror = () => { i++; next(); };
    synth.speak(u);
  };
  next();
}
function bindProf(n){
  const b = $("#bProf"), box = $("#profBox"); if (!b) return;
  b.onclick = () => {
    if (prof.speaking) { profStop(); box.hidden = true; return; }
    const sentences = profScript(n), ownV = useOwnVoice(); loadVoices();
    const lines = ownV ? chunkOwn(sentences) : chunkLines(sentences);
    box.hidden = false;
    box.innerHTML = `<div class="prof-av">${PROF_SVG}</div><div class="prof-bubble"><div class="eyebrow">Der Professor erklärt</div>
      <p>${lines.map((l, i) => `<span data-l="${i}">${esc(l)}</span>`).join(" ")}</p>
      ${ownV ? `<p class="prof-note" id="profWait">Der Professor räuspert sich …</p>` : ""}
      ${!ownV && (!synth || !prof.voices.length) ? `<p class="prof-note">Auf diesem Handy ist keine deutsche Stimme eingerichtet, darum steht die Erklärung hier zum Vorlesen. So geht's: Android: Einstellungen → Bedienungshilfen → Text-in-Sprache → Deutsch installieren. iPhone: Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Deutsch.</p>` : ""}</div>`;
    if (!ownV && !synth) return; // ohne Sprachausgabe bleibt der Text zum Vorlesen
    profSpeak(lines, k => { $("#profWait")?.remove(); box.querySelectorAll("[data-l]").forEach(s => s.classList.toggle("now", +s.dataset.l === k)); box.querySelector(`[data-l="${k}"]`)?.scrollIntoView?.({block: "nearest", behavior: "smooth"}); },
      () => { b.classList.remove("on"); box.querySelectorAll(".now").forEach(s => s.classList.remove("now")); });
    b.classList.add("on"); // nach profSpeak, weil das vorher alles Laufende stoppt
  };
}

/* ================= Ansichten ================= */
function viewDex(){
  const opts = GENR.map((g,i) => `<option value="${i+1}" ${ui.gen==String(i+1)?"selected":""}>Gen ${i+1} · ${GENNAME[i]}</option>`).join("");
  const topts = Object.keys(TC).map(t => `<option value="${t}" ${ui.type===t?"selected":""}>${esc(TYPES[t]||t)}</option>`).join("");
  return `
  <div class="tools">
    <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <input id="q" type="search" placeholder="Name, Nummer oder beschreiben …" value="${esc(ui.q)}" aria-label="Suchen" autocomplete="off" enterkeyhint="search"></label>
    <select id="gen" aria-label="Generation"><option value="0">Alle Generationen</option>${opts}</select>
    <select id="type" aria-label="Typ"><option value="">Alle Typen</option>${topts}</select>
    <div class="seg" role="group" aria-label="Anzeigen">
      ${[["all","Alle"],["got","Entdeckt"],["miss","Fehlend"]].map(([k,l]) => `<button type="button" data-show="${k}" aria-pressed="${ui.show===k}">${l}</button>`).join("")}
    </div>
  </div>
  <div class="ki" id="ki" hidden></div>
  <div class="grid" id="grid"></div>`;
}
let kiTimer = 0, kiSeq = 0;
function kiSearch(){
  clearTimeout(kiTimer);
  const box = $("#ki"); if (!box) return;
  const q = ui.q.trim(), words = q.split(/\s+/).filter(Boolean);
  const nameHits = q && D.some(m => matches(m, q.toLowerCase()));
  // KI nur bei Beschreibungen: mehrere Wörter, oder ein Wort ohne Namenstreffer
  if (!q || /^\d+$/.test(q) || q.length < 3 || (words.length < 2 && nameHits) || !aiReady()) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<div class="ki-h"><span class="ki-badge">KI</span> Meinst du vielleicht …</div><p class="ki-wait">${ks.sess ? "Suche …" : "Die KI-Suche startet …"}</p>`;
  const seq = ++kiSeq;
  kiTimer = setTimeout(async () => {
    try {
      const res = await describeSearch(q); if (seq !== kiSeq || !$("#ki")) return;
      $("#ki").innerHTML = `<div class="ki-h"><span class="ki-badge">KI</span> Meinst du vielleicht …</div>
        <div class="ki-row">${res.map(x => { const m = D[x.n-1], got = !!found[x.n];
          return `<a class="card ${got?"got":""}" href="#mon-${x.n}"><span class="no">Nr. ${pad(x.n)}</span>${got?`<span class="badge">${check}</span>`:""}${spr(x.n)}<span class="nm">${esc(m.de)}</span></a>`; }).join("")}</div>`;
    } catch { if (seq === kiSeq && $("#ki")) $("#ki").hidden = true; }
  }, 450);
}
function matches(m, q){
  if (!q) return true;
  if (/^\d+$/.test(q)) return String(m.n).startsWith(String(parseInt(q, 10)));
  return m.de.toLowerCase().includes(q) || m.en.toLowerCase().includes(q);
}
function fillGrid(){
  const q = ui.q.trim().toLowerCase();
  const list = D.filter(m => (ui.gen === "0" || m.gen === +ui.gen) && (!ui.type || m.t.includes(ui.type)) &&
    !(ui.show === "got" && !found[m.n]) && !(ui.show === "miss" && found[m.n]) && matches(m, q));
  $("#grid").innerHTML = list.length ? list.map(m => {
    const got = !!found[m.n];
    return `<a class="card ${got?"got":""}" href="#mon-${m.n}"><span class="no">Nr. ${pad(m.n)}</span>${got?`<span class="badge" title="Entdeckt">${check}</span>`:""}
      ${spr(m.n)}<span class="nm">${esc(m.de)}</span>${tyChips(m.t)}</a>`;
  }).join("") : (q.length >= 3 && aiReady() && !/^\d+$/.test(q) ? "" : `<p class="empty" style="grid-column:1/-1">Keine Treffer. Ändere die Suche oder die Filter.</p>`);
}
function bindDex(){
  fillGrid();
  $("#q").addEventListener("input", e => { ui.q = e.target.value; saveUi(); fillGrid(); kiSearch(); });
  $("#q").addEventListener("focus", () => { if (aiReady() && !ks.sess) loadKS().catch(() => {}); }, {once: true});
  kiSearch();
  $("#gen").addEventListener("change", e => { ui.gen = e.target.value; saveUi(); fillGrid(); });
  $("#type").addEventListener("change", e => { ui.type = e.target.value; saveUi(); fillGrid(); });
  document.querySelectorAll("[data-show]").forEach(b => b.addEventListener("click", () => {
    ui.show = b.dataset.show; saveUi(); document.querySelectorAll("[data-show]").forEach(x => x.setAttribute("aria-pressed", x === b)); fillGrid();
  }));
}

function evoTree(m){
  const fam = D.filter(x => x.ev && x.ev === m.ev);
  if (fam.length < 2) return `<p style="margin:0;color:var(--muted)">${esc(m.de)} entwickelt sich nicht.</p>`;
  const root = fam.find(x => !x.from || !fam.some(y => y.n === x.from)) || fam[0];
  const stages = []; let cur = [root];
  while (cur.length) { stages.push(cur); const ids = cur.map(c => c.n); cur = fam.filter(x => ids.includes(x.from)); }
  return `<div class="evo">${stages.map((st, i) => (i ? `<span class="arr" aria-hidden="true">→</span>` : "") +
    `<div style="display:flex;flex-wrap:wrap;gap:2px">${st.map(x => `<a href="#mon-${x.n}" aria-current="${x.n===m.n}">${spr(x.n)}${esc(x.de)}</a>`).join("")}</div>`).join("")}</div>`;
}
function viewMon(n){
  const m = D[n-1]; if (!m) return `<p class="empty">Dieses Pokémon gibt es nicht.</p>`;
  const f = found[n], tot = m.s.reduce((a,b)=>a+b,0), prev = D[n-2], next = D[n];
  const flags = [m.leg&&"Legendär", m.myth&&"Mysteriös", m.baby&&"Baby"].filter(Boolean);
  return `<div style="--tc:${TC[m.t[0]]}">
  <a class="back" href="#dex">← Alle Pokémon</a>
  <div class="hero">${spr(n)}
    <div><div class="no">Nr. ${pad(n)} · Gen ${m.gen}</div><h1>${esc(m.de)}</h1>
      <div style="color:var(--muted);margin:2px 0 8px">${esc(m.g)}${m.en!==m.de?` · engl. ${esc(m.en)}`:""}${flags.length?` · ${flags.join(", ")}`:""}</div>
      ${tyChips(m.t)}
      <button class="btn prof-btn" id="bProf" type="button"><span class="prof-mini">${PROF_SVG}</span><span class="lbl-play">Professor erklärt</span><span class="lbl-stop">Stopp</span></button></div></div>
  <div class="prof" id="profBox" hidden></div>
  <div class="cols">
    <div class="box"><h2>Beschreibung</h2><p class="flavor">${esc(m.f)}</p>
      <div class="facts">
        <div class="fact"><div class="eyebrow">Größe</div><div class="v">${(m.h/10).toLocaleString("de-DE")} m</div></div>
        <div class="fact"><div class="eyebrow">Gewicht</div><div class="v">${(m.w/10).toLocaleString("de-DE")} kg</div></div>
        ${m.c?`<div class="fact"><div class="eyebrow">Farbe</div><div class="v">${esc(m.c)}</div></div>`:""}
        ${m.hab?`<div class="fact"><div class="eyebrow">Lebensraum</div><div class="v">${esc(m.hab)}</div></div>`:""}
      </div>
      <div class="eyebrow" style="margin-top:14px">Fähigkeiten</div>
      <div>${m.a.map(([a,h]) => esc(a) + (h?` <span style="color:var(--muted)">(versteckt)</span>`:"")).join(" · ")}</div>
    </div>
    <div class="box"><h2>Basiswerte</h2>
      ${m.s.map((v,i) => `<div class="stat"><span>${STATN[i]}</span><span class="n">${v}</span><span class="bar"><i style="width:${Math.min(100,v/255*100)}%"></i></span></div>`).join("")}
      <div class="stat" style="margin-top:4px;font-weight:600"><span>Gesamt</span><span class="n">${tot}</span><span></span></div>
    </div>
    <div class="box"><h2>Entwicklung</h2>${evoTree(m)}</div>
    <div class="box"><h2>Wo finde ich es?</h2><div id="whereBox"></div></div>
    <div class="box"><h2>Dein Fund</h2>${f ? `<div class="disc">${f.thumb?`<img src="${esc(f.thumb)}" alt="Dein Foto von ${esc(m.de)}">`:""}
        <div><div class="tag new">Entdeckt</div><div style="margin-top:6px">am ${fmtDate(f.at)}${f.medium?`<br><span style="color:var(--muted)">als ${esc(MED[f.medium]||f.medium)}</span>`:""}</div>
        <button class="btn small" id="unfind" style="margin-top:8px">Fund entfernen</button></div></div>`
      : `<p style="margin:0 0 10px;color:var(--muted)">Noch nicht entdeckt. Fotografiere ${esc(m.de)}: als Stofftier, im Spiel, in der Serie oder auf einer Karte.</p><a class="btn primary" href="#scan">Jetzt scannen</a>`}</div>
  </div>
  <div class="pager">${prev?`<a href="#mon-${prev.n}"><span>← ${pad(prev.n)} ${esc(prev.de)}</span></a>`:"<span></span>"}${next?`<a href="#mon-${next.n}"><span>${pad(next.n)} ${esc(next.de)} →</span></a>`:"<span></span>"}</div>
  </div>`;
}
function bindMon(n){
  bindProf(n); bindWhere(n); setTimeout(ownWarmup, 600);
  const tokNow = prof.token; setTimeout(() => { if (tokNow === prof.token && !prof.speaking) ownPrefetch(n); }, 1500);
  const b = $("#unfind"); if (!b) return;
  let armed = false;
  b.addEventListener("click", async () => {
    if (!armed) { armed = true; b.textContent = "Wirklich entfernen?"; return; }
    await removeFound(n); render();
  });
}

function viewStats(){
  const total = D.length, got = Object.keys(found).length, pct = got/total, R = 62, C = 2*Math.PI*R;
  const recent = Object.values(found).sort((a,b) => b.at - a.at).slice(0, 24);
  return `
  <section class="box"><div class="meter">
    <svg class="ring" viewBox="0 0 150 150" aria-hidden="true">
      <circle cx="75" cy="75" r="${R}" fill="none" stroke="var(--line)" stroke-width="14"/>
      <circle cx="75" cy="75" r="${R}" fill="none" stroke="var(--found)" stroke-width="14" stroke-linecap="round" stroke-dasharray="${C*pct} ${C}" transform="rotate(-90 75 75)"/>
      <text x="75" y="82" text-anchor="middle" font-family="ui-monospace,monospace" font-size="20" fill="var(--ink)">${(pct*100).toLocaleString("de-DE",{maximumFractionDigits:1})} %</text>
    </svg>
    <div><div class="eyebrow">Sammlung von ${esc(activeTrainer()?.name || "dir")}</div><div class="big">${got} <span style="font-size:22px;color:var(--muted)">von ${total}</span></div>
      <p style="margin:6px 0 0;color:var(--muted)">${got ? `Noch ${total-got} Pokémon fehlen dir.` : "Du hast noch keins entdeckt. Tippe unten auf den roten Knopf und mach ein Foto."}</p></div>
  </div></section>
  ${trainers.length > 1 ? `<section><div class="sect-h"><h2 style="font-size:18px">Trainer-Rangliste</h2><a href="#trainer" class="btn small">Trainer wechseln</a></div><div class="rank" id="rank"></div></section>` : ""}
  <section><div class="sect-h"><h2 style="font-size:18px">Nach Region</h2></div>
    <div class="gens">${GENR.map(([a,b],i) => { const t = b-a+1, g = D.slice(a-1,b).filter(m => found[m.n]).length;
      return `<a class="gen" href="#dex" data-gen="${i+1}" style="text-decoration:none;color:inherit"><div class="row"><b>${GENNAME[i]}</b><span class="n">${g}/${t}</span></div><div class="eyebrow">Gen ${i+1}</div><div class="bar"><i style="width:${g/t*100}%"></i></div></a>`; }).join("")}</div>
  </section>
  <section><div class="sect-h"><h2 style="font-size:18px">Zuletzt entdeckt</h2>${got?`<a href="#dex" data-show-got class="btn small">Alle entdeckten</a>`:""}</div>
    ${recent.length ? `<div class="recent">${recent.map(f => { const m = D[f.n-1];
      return `<a href="#mon-${f.n}">${f.thumb?`<img src="${esc(f.thumb)}" alt="">`:`<div class="ph">${spr(f.n)}</div>`}<span>${esc(m.de)}</span></a>`; }).join("")}</div>`
      : `<p class="empty" style="padding:16px 0">Hier erscheinen deine Fotos, sobald du etwas entdeckt hast.</p>`}
  </section>
  <section class="box settings"><h2>App &amp; Daten</h2>
    <div class="line"><span>Version <b>${esc(off.current?.version || "–")}</b>${off.current ? " · offline bereit" : " · noch nicht offline eingerichtet"}</span>
      <button class="btn small" id="bUpd">Nach Updates suchen</button></div>
    <div id="updMsg" style="color:var(--muted);font-size:14px"></div>
    <div class="line"><label for="selEngine">Professor-Stimme</label>
      <span style="display:flex;gap:6px;flex-wrap:wrap;min-width:0"><select id="selEngine"><option value="own" ${profPref("engine","own")==="own"?"selected":""}>Eigene Stimme (immer gleich)</option><option value="system" ${profPref("engine","own")==="system"?"selected":""}>Stimme des Handys</option></select>
      <button class="btn small" id="bVoiceTest">Probe hören</button></span></div>
    <div class="line" id="lineVoice"><label for="selVoice">Handy-Stimme</label>
      <span style="display:flex;gap:6px;flex-wrap:wrap;min-width:0"><select id="selVoice" style="max-width:220px"></select></span></div>
    <div class="line"><span>Tempo und Stimmlage</span>
      <span style="display:flex;gap:6px;flex-wrap:wrap"><select id="selRate" aria-label="Tempo">${Object.keys(PROF_RATE).map(k => `<option ${profPref("rate","normal")===k?"selected":""}>${k}</option>`).join("")}</select>
      <select id="selPitch" aria-label="Stimmlage">${Object.keys(PROF_PITCH).map(k => `<option ${profPref("pitch","tief")===k?"selected":""}>${k}</option>`).join("")}</select>
      <select id="selAge" aria-label="Klang der Stimme">${Object.keys(OWN_AGE).map(k => `<option value="${k}" ${profPref("age","jung und motiviert")===k?"selected":""}>Klang: ${k}</option>`).join("")}</select></span></div>
    <p class="prof-note" id="sysNote" style="margin:0">Du hörst eine Frauenstimme? Dann stell im Handy eine männliche deutsche Stimme ein. Samsung: Einstellungen → Allgemeine Verwaltung → Text-zu-Sprache → beim bevorzugten Modul auf das Zahnrad → Deutsch → männliche Stimme wählen. Andere Android-Handys: Einstellungen → Bedienungshilfen → Text-in-Sprache. Danach die App einmal schließen und neu öffnen.</p>
    <div class="line"><span>Alle Trainer und Funde sichern oder auf ein neues Handy übertragen</span>
      <span style="display:flex;gap:6px;flex-wrap:wrap">${NATIVE ? "" : `<button class="btn small" id="bExport">Sicherung speichern</button>`}<button class="btn small" id="bImport">Sicherung laden</button></span></div>
    <input type="file" id="inImport" accept="application/json,.json" hidden>
  </section>
  <p class="note">Alles läuft auf deinem Handy: Deine Fotos und Funde verlassen das Gerät nie. Nur „Nach Updates suchen“ verbindet sich mit dem Internet.
    Inoffizielles Fan-Projekt, nicht verbunden mit Nintendo, Game Freak oder The Pokémon Company. Daten und Bilder: PokéAPI. Erkennung: OpenAI CLIP.</p>`;
}
function bindStats(){
  document.querySelectorAll("[data-gen]").forEach(a => a.addEventListener("click", () => { ui.gen = a.dataset.gen; ui.show = "all"; ui.q = ""; saveUi(); }));
  const g = $("[data-show-got]"); g && g.addEventListener("click", () => { ui.show = "got"; ui.gen = "0"; ui.q = ""; ui.type = ""; saveUi(); });
  const rk = $("#rank");
  if (rk) trainerCounts().then(c => {
    const list = [...trainers].sort((a, b) => (c[b.id] || 0) - (c[a.id] || 0));
    rk.innerHTML = list.map((t, i) => `<a href="#trainer" class="rank-row ${t.id === activeId ? "me" : ""}"><span class="pl">${i+1}.</span>${avatarHtml(t, 30)}<span class="tn">${esc(t.name)}</span><span class="n">${c[t.id] || 0}</span></a>`).join("");
  });
  const sv = $("#selVoice");
  const fillVoices = () => {
    const vs = loadVoices(), cur = pickVoice();
    sv.innerHTML = vs.length ? vs.map(v => `<option value="${esc(v.voiceURI)}" ${cur && v.voiceURI === cur.voiceURI ? "selected" : ""}>${esc(v.name)}${v.localService ? "" : " (online)"}</option>`).join("") : `<option>Keine deutsche Stimme gefunden</option>`;
    sv.disabled = !vs.length;
  };
  fillVoices(); synth?.addEventListener?.("voiceschanged", fillVoices);
  sv.onchange = () => { try { localStorage.setItem("tdex-voice", sv.value); } catch {} };
  const se = $("#selEngine"), lv = $("#lineVoice"), syncEngine = () => { lv.hidden = se.value === "own"; const n = $("#sysNote"); if (n) n.hidden = se.value === "own"; };
  se.onchange = () => { try { localStorage.setItem("tdex-engine", se.value); } catch {} own.failed = false; syncEngine(); };
  syncEngine();
  $("#selRate").onchange = e => { try { localStorage.setItem("tdex-rate", e.target.value); } catch {} };
  $("#selPitch").onchange = e => { try { localStorage.setItem("tdex-pitch", e.target.value); } catch {} };
  $("#selAge").onchange = e => { try { localStorage.setItem("tdex-age", e.target.value); } catch {} };
  $("#bVoiceTest").onclick = () => { const b = $("#bVoiceTest"); b.textContent = "Moment …";
    profSpeak([`Hallo ${activeTrainer()?.name || ""}! Ich bin der Professor. Ich erkläre dir alle Pokémon.`], () => { b.textContent = "Probe hören"; }, () => { b.textContent = "Probe hören"; }); };
  const msg = $("#updMsg");
  $("#bUpd").onclick = async () => {
    msg.textContent = "Suche nach Updates …";
    let man; try { man = await off.remoteManifest(); } catch { msg.textContent = "Keine Internetverbindung. Die App funktioniert trotzdem weiter."; return; }
    if (off.current && man.version === off.current.version) { msg.textContent = "Du hast die neueste Version."; return; }
    if (NATIVE) { msg.innerHTML = `Version <b>${esc(man.version)}</b> ist verfügbar. ${esc(man.notes || "")} Lade im Elternprofil die neue App-Datei herunter und installiere sie: <b>github.com/koerkens/taschen-dex/releases</b>. Deine Funde bleiben dabei erhalten.`; return; }
    const old = {}; (off.current?.files || []).forEach(f => old[f.path] = f.hash);
    const size = man.files.filter(f => old[f.path] !== f.hash).reduce((a, f) => a + f.size, 0);
    msg.innerHTML = `Version <b>${esc(man.version)}</b> ist verfügbar (${fmtMB(size)}). ${esc(man.notes || "")} <button class="btn small primary" id="bDoUpd">Installieren</button>`;
    $("#bDoUpd").onclick = async () => { scrollTo(0, 0); await runInstall(man); if (off.current?.version === man.version) location.reload(); };
  };
  if ($("#bExport")) $("#bExport").onclick = async () => {
    let finds = []; try { finds = await store.allFinds(); } catch {}
    const meta = {};
    for (const t of trainers) { try { meta["projects:" + t.id] = await store.getMeta("projects:" + t.id); meta["notes:" + t.id] = await store.getMeta("notes:" + t.id); } catch {} }
    const blob = new Blob([JSON.stringify({app: "taschen-dex", v: 3, at: Date.now(), trainers, finds, meta})], {type: "application/json"});
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "taschen-dex-sicherung.json"; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $("#bImport").onclick = () => $("#inImport").click();
  $("#inImport").onchange = async e => {
    const file = e.target.files[0]; e.target.value = ""; if (!file) return;
    try {
      const j = JSON.parse(await file.text()); if (j.app !== "taschen-dex") throw 0;
      const clean = r => ({n: +r.n, at: +r.at || Date.now(), medium: MED[r.medium] ? r.medium : "other", thumb: typeof r.thumb === "string" && r.thumb.startsWith("data:image/") ? r.thumb : null});
      const ok = r => +r.n >= 1 && +r.n <= 1025;
      let k = 0;
      if (Array.isArray(j.found)) { // alte Sicherung ohne Trainer: geht an den aktiven Trainer
        for (const r of j.found) if (ok(r) && !found[+r.n]) { await saveFound(clean(r)); k++; }
      } else if (Array.isArray(j.trainers) && Array.isArray(j.finds)) {
        const map = {};
        for (const t of j.trainers) {
          const name = String(t.name || "").trim().slice(0, 24); if (!name) continue;
          const same = trainers.find(x => x.name.toLowerCase() === name.toLowerCase());
          map[t.id] = same ? same.id : (await createTrainer(name, TCOLORS.includes(t.color) ? t.color : TCOLORS[trainers.length % TCOLORS.length])).id;
        }
        const have = new Set((await store.allFinds()).map(r => r.t + ":" + r.n));
        for (const r of j.finds) { const t = map[r.t]; if (!t || !ok(r) || have.has(t + ":" + +r.n)) continue; await store.put({...clean(r), t}); k++; }
        if (j.meta && typeof j.meta === "object") for (const [oldId, newId] of Object.entries(map)) { // Living-Dex-Projekte und Notizen
          const pr = j.meta["projects:" + oldId], no = j.meta["notes:" + oldId];
          if (Array.isArray(pr)) { const cur = (await store.getMeta("projects:" + newId)) || []; const ids = new Set(cur.map(x => x.id));
            for (const x of pr) if (x && x.id && !ids.has(x.id) && KINDS[x.kind]) cur.push({id: String(x.id), kind: x.kind, ref: +x.ref || 0, name: String(x.name || "").slice(0, 30), created: +x.created || Date.now(), have: (x.have || []).filter(k => typeof k === "number" ? k >= 1 && k <= 1025 : /^[fg]\d+$/.test(k)), forms: !!x.forms, shiny: !!x.shiny});
            await store.setMeta("projects:" + newId, cur); }
          if (no && typeof no === "object") { const cur = (await store.getMeta("notes:" + newId)) || {}; for (const [k, v] of Object.entries(no)) if (!cur[k] && typeof v === "string") cur[k] = v.slice(0, 300); await store.setMeta("notes:" + newId, cur); } }
        await switchTrainer(activeId);
      } else throw 0;
      toast(`${k} Funde übernommen.`); render();
    } catch { toast("Diese Datei ist keine Taschen-Dex-Sicherung."); }
  };
}

/* ================= Scanner ================= */
const scan = {stream: null, phase: "idle", msg: "", shot: null, thumb: null, cands: null, medium: "other", pickQ: ""};
function stopCam(){ scan.stream?.getTracks().forEach(t => t.stop()); scan.stream = null; }
function viewScan(){
  const live = !!scan.stream && scan.phase !== "result";
  const working = scan.phase === "working";
  return `
  <h1 style="font-size:24px;margin:4px 0 2px">Pokémon scannen</h1>
  <p style="margin:0 0 10px;color:var(--muted)">Stofftier, Videospiel, Serie, Sammelkarte oder Figur: alles zählt. Die Erkennung läuft direkt auf deinem Handy.</p>
  <div class="scanner">
    <div class="viewport" id="vp">
      ${live ? `<video id="cam" playsinline muted autoplay></video>` : scan.shot ? `<img src="${scan.shot}" alt="Dein Foto">`
        : `<div class="hint">Tippe auf „Kamera starten“ und bring das Pokémon gut ins Bild.</div>`}
      <span class="corner c1"></span><span class="corner c2"></span><span class="corner c3"></span><span class="corner c4"></span>
      ${working ? `<span class="sweep"></span>` : ""}
    </div>
    <div class="scan-actions">
      ${live ? `<button class="btn primary" id="bShoot" ${working?"disabled":""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Foto</button>
        <button class="btn" id="bBurst" ${working?"disabled":""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/></svg>Filmen</button>`
      : `<button class="btn primary" id="bCam" ${working?"disabled":""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Kamera starten</button>
        <button class="btn" id="bVideo" ${working?"disabled":""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/></svg>Video</button>`}
      <button class="btn" id="bPick" ${working?"disabled":""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/></svg>Aus Galerie</button>
    </div>
    <div class="status" id="status" aria-live="polite">${esc(scan.msg)}</div>
  </div>
  <div id="results">${scan.phase === "result" ? viewResult() : ""}</div>
  ${scan.phase !== "result" ? `<div class="tips"><b>So klappt es am besten</b><ul>
    <li>Ein Pokémon pro Bild, möglichst groß und mittig.</li>
    <li>„Filmen“ macht drei Bilder hintereinander und ist dadurch etwas genauer.</li>
    <li>Am Bildschirm: Spiegelungen vermeiden und nah genug rangehen.</li>
    <li>Die KI schlägt dir die wahrscheinlichsten Pokémon vor, du tippst auf das richtige.</li></ul></div>` : ""}`;
}
function viewResult(){
  const c = scan.cands || [];
  const q = scan.pickQ.trim().toLowerCase();
  const pl = q ? D.filter(m => matches(m, q)).slice(0, 8) : [];
  return `<h2 style="font-size:18px;margin:16px 0 4px">Welches Pokémon ist das?</h2>
    <div class="eyebrow">Tippe auf das richtige</div>
    <div class="cands">${c.map((x, i) => { const m = D[x.n-1], got = !!found[x.n];
      return `<button class="cand" data-pick="${x.n}">${spr(x.n)}<span class="info"><span class="nm">${esc(m.de)}</span>
        <span class="meta" style="display:block">Nr. ${pad(x.n)}${got ? " · schon gesammelt" : ""}${i===0 && x.p < 0.35 ? " · unsicher" : ""}</span></span>
        <span class="pct">${Math.round(x.p*100)} %</span></button>`; }).join("")}</div>
    <div class="eyebrow" style="margin-top:14px">Gefunden als</div>
    <div class="medrow">${MEDKEYS.map(k => `<button type="button" data-med="${k}" aria-pressed="${scan.medium===k}">${MED[k]}</button>`).join("")}</div>
    <div class="pick"><div class="eyebrow" style="margin-bottom:6px">Nicht dabei? Selbst suchen</div>
      <input id="pickQ" type="search" placeholder="Name oder Nummer" value="${esc(scan.pickQ)}" autocomplete="off">
      <div class="picklist">${pl.map(m => `<button data-pick="${m.n}">${spr(m.n)}<span>${pad(m.n)} · ${esc(m.de)}</span></button>`).join("")}</div></div>
    <div style="margin-top:14px"><button class="btn" id="bAgain">Nochmal scannen</button></div>`;
}
function setStatus(t){ scan.msg = t; const s = $("#status"); if (s) s.textContent = t; }
async function startCam(){
  try {
    scan.stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}, width: {ideal: 1280}, height: {ideal: 960}}, audio: false});
    scan.phase = "idle"; scan.shot = null; setStatus(""); render();
  } catch {
    setStatus("Kein Kamerazugriff. Erlaube die Kamera in den Einstellungen oder nutze die System-Kamera.");
    $("#inPhoto").click();
  }
}
function attachCam(){ const v = $("#cam"); if (v && scan.stream) { v.srcObject = scan.stream; v.play().catch(() => {}); } }
function snapCanvas(src){
  const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height, k = Math.min(1, 1280 / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w*k); c.height = Math.round(h*k);
  c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); return c;
}
function thumbOf(src){
  const w = src.width, h = src.height, s = Math.min(w, h), c = document.createElement("canvas"); c.width = c.height = 240;
  c.getContext("2d").drawImage(src, (w-s)/2, (h-s)/2, s, s, 0, 0, 240, 240); return c.toDataURL("image/jpeg", 0.75);
}
async function analyze(frames){ // frames: canvases
  scan.phase = "working"; scan.shot = frames[0].toDataURL("image/jpeg", 0.85); scan.thumb = thumbOf(frames[0]);
  stopCam(); render();
  try {
    if (!ai.sess) { setStatus("Starte die Erkennungs-KI …"); await loadAI(); }
    setStatus("Analysiere …");
    await new Promise(r => setTimeout(r, 30));
    let embs = [];
    for (const f of frames) embs = embs.concat(await embed(crops(f)));
    scan.cands = rank(embs).slice(0, 3);
    scan.medium = guessMedium(embs);
    scan.pickQ = ""; scan.phase = "result"; setStatus("");
  } catch (e) {
    scan.phase = "idle";
    setStatus(aiReady() ? "Die Erkennung ist fehlgeschlagen. Versuch es nochmal." : "Ohne Internet geht das Scannen erst, wenn die App oben einmal heruntergeladen wurde.");
  }
  render();
  if (scan.phase === "result") $("#results")?.scrollIntoView({behavior: "smooth", block: "start"});
}
async function burst(){
  const v = $("#cam"); if (!v) return; const frames = [];
  for (let i = 0; i < 3; i++) { setStatus(`Filme … ${i+1}/3`); frames.push(snapCanvas(v)); await new Promise(r => setTimeout(r, 450)); }
  analyze(frames);
}
function loadImage(url){ return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
function videoFrames(url, n){
  return new Promise((res, rej) => {
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    v.onerror = () => rej(new Error("video"));
    v.onloadedmetadata = async () => {
      const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 1, out = [];
      try { for (let i = 1; i <= n; i++) { await new Promise(r => { v.onseeked = r; v.currentTime = dur * i / (n + 1); }); out.push(snapCanvas(v)); } res(out); }
      catch (e) { rej(e); }
    };
  });
}
async function handleFile(file){
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    const frames = file.type.startsWith("video/") ? await videoFrames(url, 3) : [snapCanvas(await loadImage(url))];
    await analyze(frames);
  } catch { setStatus("Die Datei ließ sich nicht öffnen. Versuch ein anderes Foto oder Video."); }
  finally { URL.revokeObjectURL(url); }
}
function bindScan(){
  attachCam();
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  on("#bCam", startCam);
  on("#bShoot", () => { const v = $("#cam"); if (v && v.videoWidth) analyze([snapCanvas(v)]); });
  on("#bBurst", burst);
  on("#bVideo", () => $("#inVideo").click());
  on("#bPick", () => $("#inPick").click());
  on("#bAgain", () => { scan.phase = "idle"; scan.shot = null; scan.cands = null; startCam(); });
  document.querySelectorAll("[data-med]").forEach(b => b.onclick = () => { scan.medium = b.dataset.med; document.querySelectorAll("[data-med]").forEach(x => x.setAttribute("aria-pressed", x === b)); });
  const pq = $("#pickQ");
  if (pq) pq.oninput = e => { scan.pickQ = e.target.value; const r = $("#results"); r.innerHTML = viewResult(); bindScan(); const p = $("#pickQ"); p.focus(); p.setSelectionRange(p.value.length, p.value.length); };
  document.querySelectorAll("[data-pick]").forEach(b => b.onclick = async () => {
    const n = +b.dataset.pick, m = D[n-1];
    const who = activeTrainer()?.name || "";
    if (found[n]) { toast(`${m.de} ist schon in der Sammlung von ${who}.`); }
    else { await saveFound({n, at: Date.now(), medium: scan.medium, thumb: scan.thumb}); toast(`${who} hat ${m.de} entdeckt!`); }
    scan.phase = "idle"; scan.shot = null; scan.cands = null; scan.msg = "";
    location.hash = "mon-" + n;
  });
  if (scan.phase !== "working" && off.current && !ai.sess) loadAI().catch(() => {}); // KI schon mal vorladen
}
["inPhoto","inVideo","inPick"].forEach(id => $("#" + id).addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (location.hash !== "#scan") location.hash = "scan"; handleFile(f); }));

/* ================= Trainer-Ansichten ================= */
let newColor = null, editId = null, delId = null;
function colorPicker(sel){
  return `<div class="colors" role="radiogroup" aria-label="Farbe">${TCOLORS.map(c => `<button type="button" class="col" role="radio" aria-checked="${c===sel}" data-col="${c}" style="--ac:${c}" aria-label="Farbe"></button>`).join("")}</div>`;
}
function viewWelcome(){
  newColor = newColor || TCOLORS[0];
  return `<div class="welcome">
    <div class="lens big-lens" aria-hidden="true"></div>
    <h1>Willkommen, Trainer!</h1>
    <p>Wie heißt du? Jeder Trainer hat seine eigene Sammlung. Weitere Trainer, zum Beispiel für Geschwister, kannst du später hinzufügen.</p>
    <form id="fNew" class="newtr" autocomplete="off">
      <label class="eyebrow" for="tName">Dein Trainername</label>
      <input id="tName" maxlength="24" placeholder="z. B. Mia" required>
      <div class="eyebrow">Deine Farbe</div>${colorPicker(newColor)}
      <button class="btn primary" type="submit">Los geht's</button>
      <button class="btn" type="button" id="bNoName">Ohne Namen spielen</button>
    </form></div>`;
}
function viewTrainers(){
  newColor = newColor || TCOLORS.find(c => !trainers.some(t => t.color === c)) || TCOLORS[trainers.length % TCOLORS.length];
  return `<a class="back" href="#dex">← Zurück</a>
  <h1 style="font-size:24px;margin:6px 0 2px">Trainer</h1>
  <p style="margin:0 0 12px;color:var(--muted)">Tippe auf einen Trainer, um mit seiner Sammlung weiterzuspielen.</p>
  <div class="trlist" id="trList">${trainers.map(t => `
    <div class="tr ${t.id === activeId ? "me" : ""}">
      ${editId === t.id ? `<form class="tredit" data-edit="${t.id}">${avatarHtml(t, 40)}<input name="nm" maxlength="24" value="${esc(t.name)}" required aria-label="Neuer Name"><button class="btn small primary">Speichern</button></form>`
      : `<button class="trpick" data-use="${t.id}">${avatarHtml(t, 40)}<span class="info"><span class="tn">${esc(t.name)}</span><span class="meta" data-cnt="${t.id}">…</span></span>${t.id === activeId ? `<span class="tag new">Aktiv</span>` : ""}</button>
        <div class="tracts"><button class="btn small" data-ren="${t.id}">Umbenennen</button>${trainers.length > 1 ? `<button class="btn small" data-del="${t.id}">${delId === t.id ? "Wirklich löschen? Alle Funde weg!" : "Löschen"}</button>` : ""}</div>`}
    </div>`).join("")}</div>
  <h2 style="font-size:18px;margin:20px 0 8px">Neuen Trainer hinzufügen</h2>
  <form id="fNew" class="newtr box" autocomplete="off">
    <label class="eyebrow" for="tName">Name</label>
    <input id="tName" maxlength="24" placeholder="z. B. Ben" required>
    <div class="eyebrow">Farbe</div>${colorPicker(newColor)}
    <button class="btn primary" type="submit">Trainer anlegen</button>
  </form>`;
}
function bindTrainerForms(onCreated){
  document.querySelectorAll("[data-col]").forEach(b => b.onclick = () => { newColor = b.dataset.col; document.querySelectorAll("[data-col]").forEach(x => x.setAttribute("aria-checked", x === b)); });
  const f = $("#fNew");
  if (f) f.onsubmit = async e => {
    e.preventDefault(); const name = $("#tName").value.trim(); if (!name) return;
    if (trainers.some(t => t.name.toLowerCase() === name.toLowerCase())) { toast("Diesen Namen gibt es schon."); return; }
    const t = await createTrainer(name, newColor); newColor = null; await switchTrainer(t.id); onCreated(t);
  };
}
function bindTrainers(){
  bindTrainerForms(t => { toast(`Hallo ${t.name}! Viel Spaß beim Sammeln.`); location.hash = "dex"; });
  trainerCounts().then(c => document.querySelectorAll("[data-cnt]").forEach(el => { const k = c[el.dataset.cnt] || 0; el.textContent = `${k} von 1025 entdeckt`; }));
  document.querySelectorAll("[data-use]").forEach(b => b.onclick = async () => { await switchTrainer(b.dataset.use); delId = editId = null; toast(`Jetzt sammelt ${activeTrainer().name}.`); location.hash = "dex"; });
  document.querySelectorAll("[data-ren]").forEach(b => b.onclick = () => { editId = b.dataset.ren; delId = null; render(); $("[data-edit] input")?.focus(); });
  document.querySelectorAll("[data-edit]").forEach(f => f.onsubmit = async e => {
    e.preventDefault(); const t = trainers.find(x => x.id === f.dataset.edit), nm = f.nm.value.trim().slice(0, 24);
    if (nm && t) { t.name = nm; await store.putTrainer(t); updatePill(); mirrorSave(); } editId = null; render();
  });
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    const id = b.dataset.del;
    if (delId !== id) { delId = id; editId = null; render(); return; }
    trainers = trainers.filter(t => t.id !== id); await store.delTrainer(id); await store.delAllOf(id); delId = null; mirrorSave();
    if (id === activeId) await switchTrainer(trainers[0].id);
    render();
  });
}

/* ================= Living Dex ================= */
// Projekte pro Trainer: Spiel, Generation, Region oder alle Pokémon – optional mit Formen und/oder als Shiny-Dex.
// Einträge sind Zahlen (Pokémon-Nummer) oder Schlüssel für Formen ("f10091" = Alola-Rattfratz, "g3" = Bisaflor ♀).
const LD = {data: null, fund: null, forms: null, formsBy: {}, formByK: {}, loading: null, projects: [], notes: {}};
function loadLiving(){
  if (!LD.loading) LD.loading = Promise.all(["living", "fundorte", "forms"].map(f => fetch(`data/${f}.json`).then(r => r.json())))
    .then(([d, f, fo]) => { LD.data = d; LD.fund = f; LD.forms = fo; fo.forEach(x => { (LD.formsBy[x.n] = LD.formsBy[x.n] || []).push(x); LD.formByK[x.k] = x; }); });
  LD.loading.catch(() => { LD.loading = null; });
  return LD.loading;
}
async function loadProjects(){
  try { LD.projects = (await store.getMeta("projects:" + activeId)) || []; } catch { LD.projects = []; }
  try { LD.notes = (await store.getMeta("notes:" + activeId)) || {}; } catch { LD.notes = {}; }
}
async function saveProjects(){ try { await store.setMeta("projects:" + activeId, LD.projects); } catch {} mirrorSave(); }
async function saveNotes(){ try { await store.setMeta("notes:" + activeId, LD.notes); } catch {} }
const KINDS = {game: "Spiel", gen: "Generation", region: "Region", national: "Alle Pokémon"};
const gameById = id => LD.data.games.find(g => g.id === id);
function projSrc(p){ const d = LD.data; return p.kind === "game" ? gameById(p.ref) : p.kind === "gen" ? d.gens.find(x => x.id === p.ref) : p.kind === "region" ? d.regions.find(x => x.id === p.ref) : null; }
function projDex(p){ if (p.kind === "national") return D.map(m => m.n); return projSrc(p)?.dex || []; }
const entCache = new WeakMap(); // nicht im Projekt speichern, nur merken
function projEntries(p){ // alle Einträge des Projekts in Dex-Reihenfolge
  let e = entCache.get(p);
  if (!e) { e = []; for (const n of projDex(p)) { e.push(n); if (p.forms) for (const f of LD.formsBy[n] || []) e.push(f.k); } entCache.set(p, e); }
  return e;
}
const entryN = k => typeof k === "number" ? k : LD.formByK[k]?.n;
const entryName = k => typeof k === "number" ? D[k-1].de : `${D[entryN(k)-1].de} (${LD.formByK[k]?.de || "Form"})`;
function projLabel(p){
  const base = p.kind === "national" ? "Alle 1025 Pokémon" : (() => { const x = projSrc(p); return !x ? "" : p.kind === "game" ? "Pokémon " + x.name : p.kind === "gen" ? x.name : "Region " + x.name; })();
  return base + (p.forms ? " · mit Formen" : "") + (p.shiny ? " · Shiny ✨" : "");
}
function projStats(p){ const e = projEntries(p), have = new Set(p.have); const got = e.filter(k => have.has(k)).length; return {got, total: e.length, pct: e.length ? got / e.length : 0}; }
const projById = id => LD.projects.find(p => p.id === id);
const ldBar = pct => `<div class="ld-bar"><i style="width:${(pct*100).toFixed(1)}%"></i></div>`;
function ldNeedsData(v){ if (LD.data && LD.fund && LD.forms) return false; v.innerHTML = `<p class="empty">Lade Living-Dex-Daten …</p>`; loadLiving().then(render).catch(() => { v.innerHTML = `<p class="empty">Die Living-Dex-Daten konnten nicht geladen werden. Verbinde dich einmal mit dem Internet.</p>`; }); return true; }
function sheetDiv(prefix, i, cls = ""){ const sheet = Math.floor(i / 128), j = i % 128, c = j % 16, r = Math.floor(j / 16);
  return `<div class="spr ${cls}" style="background-image:url(data/${prefix}${sheet}.png);background-position:${c/15*100}% ${r/7*100}%"></div>`; }
function sprK(k, shiny, cls = ""){
  if (typeof k === "number") return shiny ? sheetDiv("shiny", k - 1, cls) : spr(k, cls);
  const f = LD.formByK[k]; if (!f) return "";
  const i = shiny ? f.s : f.i; return i < 0 ? sprK(f.n, shiny, cls) : sheetDiv(shiny ? "fshiny" : "fsheet", i, cls);
}

/* ---------- Wie bekommt man es in einem Spiel? ---------- */
function encFor(n, game){ // [[ort, methode, minLv, maxLv], ...] für ein Spiel (alle zugehörigen Versionen)
  const e = LD.fund.enc[n]; if (!e || !game) return [];
  const out = new Map();
  for (const v of game.enc) for (const [l, mth, a, b] of (e[v] || [])) { const k = l + ":" + mth, o = out.get(k); out.set(k, o ? [l, mth, Math.min(o[2], a), Math.max(o[3], b)] : [l, mth, a, b]); }
  return [...out.values()];
}
let _gwd = null;
const gamesWithData = () => _gwd || (_gwd = LD.data.games.filter(g => g.enc.some(v => Object.values(LD.fund.enc).some(e => e[v]))));
const hasData = g => !!g && gamesWithData().includes(g);
function obtain(n, game, depth = 0){ // "wild" | "evo" | "trade" | "none"
  if (encFor(n, game).length) return "wild";
  const ev = LD.data.evo[n]; if (!ev || depth > 3) return "none";
  const pre = obtain(ev[0], game, depth + 1);
  if (pre === "none") return "none";
  return /^durch Tausch/.test(ev[1]) || pre === "trade" ? "trade" : "evo";
}
function exclusiveTo(n, game){ // Pokémon gibt es nur in der anderen Edition?
  if (!game?.pair || !hasData(game)) return null;
  const other = gameById(game.pair); if (!hasData(other)) return null;
  return obtain(n, game) === "none" && obtain(n, other) !== "none" ? other : null;
}
function howToGet(n){ const ev = LD.data.evo[n]; return ev ? `Entwickle ${D[ev[0]-1]?.de || "?"}: ${ev[1]}` : null; }
const lvText = (a, b) => a === b ? `Lv. ${a}` : `Lv. ${a}–${b}`;
const natCmp = (a, b) => String(a || "").localeCompare(String(b || ""), "de", {numeric: true});
function tradeReason(n, game){ // Grund, warum man es tauschen muss (oder null)
  if (!hasData(game)) return null;
  const ex = exclusiveTo(n, game); if (ex) return `nur in Pokémon ${ex.name}`;
  const o = obtain(n, game);
  if (o === "trade") return "Entwicklung durch Tausch";
  if (o === "none") return "nicht in diesem Spiel zu fangen";
  return null;
}
function evolvable(p){ // fehlende Pokémon, deren Vorstufe schon abgehakt ist
  const have = new Set(p.have), dex = new Set(projDex(p));
  return projDex(p).filter(n => !have.has(n) && LD.data.evo[n] && have.has(LD.data.evo[n][0]) && dex.has(n));
}

/* ---------- Meilensteine ---------- */
function milestones(p){
  const s = projStats(p), steps = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1250].filter(x => x < s.total);
  const list = steps.map(x => ({id: "n" + x, label: `${x} Pokémon`, done: s.got >= x}));
  list.push({id: "half", label: "Halbzeit", done: s.got * 2 >= s.total});
  list.push({id: "full", label: "Komplett!", done: s.got === s.total && s.total > 0});
  if (p.kind === "national" || p.kind === "region" || p.kind === "game") { // Generationen innerhalb des Projekts
    const have = new Set(p.have), entries = projEntries(p);
    for (const g of LD.data.gens) { const inG = entries.filter(k => { const n = entryN(k); return n >= g.dex[0] && n <= g.dex[g.dex.length-1]; });
      if (inG.length >= 10 && inG.length < entries.length) list.push({id: "g" + g.id, label: `Gen ${g.id} komplett`, done: inG.every(k => have.has(k))}); }
  }
  return list;
}
function milestoneHtml(p){
  const ms = milestones(p), done = ms.filter(m => m.done), next = ms.find(m => !m.done && m.id.startsWith("n")) || ms.find(m => !m.done);
  return `<div class="ld-badges">${done.map(m => `<span class="ld-badge on">🏅 ${esc(m.label)}</span>`).join("")}${next ? `<span class="ld-badge">Nächstes Ziel: ${esc(next.label)}</span>` : ""}</div>`;
}
function celebrate(text){
  toast(text);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const c = document.createElement("canvas"); c.className = "confetti"; c.width = innerWidth; c.height = innerHeight; document.body.append(c);
    const g = c.getContext("2d"), cols = ["#d8432f", "#e8a917", "#2f7dd8", "#3a9a4b", "#d0528f", "#8a4fd0"], parts = [];
    for (let i = 0; i < 140; i++) parts.push({x: innerWidth / 2, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 12 - 4, r: Math.random() * 6 + 4, c: cols[i % cols.length], a: Math.random() * 6});
    let t0 = performance.now();
    const step = t => { const dt = Math.min(32, t - t0) / 16; t0 = t; g.clearRect(0, 0, c.width, c.height);
      for (const q of parts) { q.vy += 0.35 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += 0.2 * dt; g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.fillStyle = q.c; g.fillRect(-q.r/2, -q.r/4, q.r, q.r/2); g.restore(); }
      if (parts.some(q => q.y < c.height + 20)) requestAnimationFrame(step); else c.remove(); };
    requestAnimationFrame(step); setTimeout(() => c.remove(), 6000);
  }
  if (useOwnVoice()) profSpeak([text.replace(/[🎉🏅✨]/g, "")]);
}

/* ---------- Übersicht & neues Projekt ---------- */
function viewLiving(){
  const list = LD.projects.map(p => { const s = projStats(p);
    return `<a class="ld-proj" href="#lp-${p.id}"><div class="ld-proj-h"><b>${esc(p.name || projLabel(p))}</b><span class="n">${s.got} / ${s.total}</span></div>
      <div class="eyebrow">${esc(KINDS[p.kind])}${p.name ? " · " + esc(projLabel(p)) : (p.forms || p.shiny ? "" : "")}</div>${ldBar(s.pct)}</a>`; }).join("");
  return `<h1 style="font-size:24px;margin:4px 0 2px">Living Dex</h1>
    <p style="margin:0 0 12px;color:var(--muted)">Fang jedes Pokémon und jede Entwicklungsstufe einmal und hake es hier ab.</p>
    ${list ? `<div class="ld-list">${list}</div>` : `<div class="box"><b>Noch kein Projekt.</b><p style="margin:6px 0 0;color:var(--muted)">Leg los: Wähle ein Spiel, eine Generation oder eine Region.</p></div>`}
    <a class="btn primary" href="#living-neu" style="margin-top:14px">+ Neues Projekt</a>`;
}
let ldNew = {kind: "game", ref: null};
function viewLivingNew(){
  const d = LD.data;
  let opts = "";
  if (ldNew.kind === "game") {
    const byGen = {}; d.games.forEach(g => (byGen[g.gen] = byGen[g.gen] || []).push(g));
    opts = Object.keys(byGen).map(gn => `<optgroup label="Generation ${gn}">${byGen[gn].map(g => `<option value="${g.id}">Pokémon ${esc(g.name)} (${g.dex.length})</option>`).join("")}</optgroup>`).join("");
  } else if (ldNew.kind === "gen") opts = d.gens.map(g => `<option value="${g.id}">${esc(g.name)} (${g.dex.length})</option>`).join("");
  else if (ldNew.kind === "region") opts = d.regions.map(g => `<option value="${g.id}">${esc(g.name)} (${g.dex.length})</option>`).join("");
  return `<a class="back" href="#living">← Living Dex</a>
    <h1 style="font-size:24px;margin:6px 0 12px">Neues Projekt</h1>
    <form id="fLd" class="box newtr" autocomplete="off">
      <div class="eyebrow">Was willst du sammeln?</div>
      <div class="seg" role="group">${Object.entries(KINDS).map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${ldNew.kind===k}">${l}</button>`).join("")}</div>
      ${ldNew.kind !== "national" ? `<label class="eyebrow" for="ldRef">${KINDS[ldNew.kind]} auswählen</label><select id="ldRef">${opts}</select>` : `<p style="margin:0;color:var(--muted)">Alle 1025 Pokémon aus allen Generationen.</p>`}
      <label class="eyebrow" for="ldName">Name (freiwillig)</label><input id="ldName" maxlength="30" placeholder="z. B. Mein Karmesin-Dex">
      <label class="ld-check"><input type="checkbox" id="ldForms"> <span><b>Mit Formen</b> (Formen-Dex): Alola-, Galar-, Hisui- und Paldea-Formen, Weibchen, Icognito, Vivillon …</span></label>
      <label class="ld-check"><input type="checkbox" id="ldShiny"> <span><b>Shiny-Dex</b>: alle als schillernde Pokémon sammeln ✨</span></label>
      <label class="ld-check"><input type="checkbox" id="ldTake" checked> <span>Schon gescannte Pokémon gleich abhaken</span></label>
      <button class="btn primary" type="submit">Projekt anlegen</button>
    </form>`;
}
function bindLivingNew(){
  document.querySelectorAll("[data-kind]").forEach(b => b.onclick = () => { ldNew = {kind: b.dataset.kind, ref: null}; render(); });
  $("#ldShiny").onchange = e => { if (e.target.checked) $("#ldTake").checked = false; };
  $("#fLd").onsubmit = async e => {
    e.preventDefault();
    const ref = ldNew.kind === "national" ? 0 : +$("#ldRef").value;
    const p = {id: "p" + Date.now().toString(36), kind: ldNew.kind, ref, name: $("#ldName").value.trim().slice(0, 30), created: Date.now(), have: [], forms: $("#ldForms").checked, shiny: $("#ldShiny").checked};
    if ($("#ldTake").checked) { const dex = new Set(projDex(p)); p.have = Object.keys(found).map(Number).filter(n => dex.has(n)); }
    LD.projects.push(p); await saveProjects(); location.hash = "lp-" + p.id;
  };
}

/* ---------- Projekt: Liste oder Boxen ---------- */
const ldUi = {show: "all", q: "", mode: "list"};
function viewProject(p){
  const s = projStats(p), g = p.kind === "game" ? projSrc(p) : null;
  const shows = [["all","Alle"],["miss","Fehlen"],["have","Habe ich"],["evo","Entwickelbar"]].concat(hasData(g) ? [["trade","Tausch nötig"]] : []);
  return `<a class="back" href="#living">← Living Dex</a>
    <div class="ld-head box">
      <div class="ld-head-top"><div style="min-width:0"><div class="eyebrow">${esc(KINDS[p.kind])}</div><h1 style="font-size:22px;margin:2px 0 0">${esc(p.name || projLabel(p))}</h1>${p.name ? `<div style="color:var(--muted)">${esc(projLabel(p))}</div>` : (p.forms || p.shiny ? "" : "")}</div>
        <div class="ld-count"><b id="ldGot">${s.got}</b><span>/ ${s.total}</span></div></div>
      <div id="ldBarWrap">${ldBar(s.pct)}</div>
      <div id="ldBadges">${milestoneHtml(p)}</div>
      <div class="ld-actions"><a class="btn primary small" href="#lp-${p.id}-karte">📍 Wo finde ich die fehlenden?</a>
        <button class="btn small" id="ldShare">Fehlliste teilen</button>
        ${p.shiny ? "" : `<button class="btn small" id="ldTake">Gescannte übernehmen</button>`}<button class="btn small" id="ldDel">Projekt löschen</button></div>
      <div id="ldShareBox" hidden></div>
    </div>
    <div class="tools">
      <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="ldQ" type="search" placeholder="Name oder Nummer" value="${esc(ldUi.q)}" autocomplete="off"></label>
      <div class="seg" role="group" aria-label="Ansicht">${[["list","Liste"],["box","Boxen"]].map(([k,l]) => `<button type="button" data-ldmode="${k}" aria-pressed="${ldUi.mode===k}">${l}</button>`).join("")}</div>
      <div class="seg ld-filter" role="group" aria-label="Filter">${shows.map(([k,l]) => `<button type="button" data-ldshow="${k}" aria-pressed="${ldUi.show===k}">${l}</button>`).join("")}</div>
    </div>
    <p class="eyebrow" style="margin:0 0 8px">Tippe ein Pokémon an, um es abzuhaken.${ldUi.mode === "list" ? " Das ⓘ zeigt, wo du es findest." : ""}</p>
    <div id="ldGrid"></div>`;
}
function projFiltered(p){
  const have = new Set(p.have), q = ldUi.q.trim().toLowerCase(), g = p.kind === "game" ? projSrc(p) : null;
  const evo = ldUi.show === "evo" ? new Set(evolvable(p)) : null;
  return projEntries(p).filter(k => { const n = entryN(k), m = D[n-1]; if (!m) return false;
    if (ldUi.show === "miss" && have.has(k)) return false; if (ldUi.show === "have" && !have.has(k)) return false;
    if (evo && !evo.has(k)) return false;
    if (ldUi.show === "trade" && (have.has(k) || typeof k !== "number" || !tradeReason(n, g))) return false;
    return matches(m, q) || (typeof k !== "number" && entryName(k).toLowerCase().includes(q)); });
}
function cardHtml(p, k, h, g){
  const n = entryN(k), ex = !h && g && typeof k === "number" ? exclusiveTo(n, g) : null, note = LD.notes[k];
  const sub = ldUi.show === "evo" ? `<span class="meta ld-sub">${esc(LD.data.evo[n][1])}</span>` : ldUi.show === "trade" ? `<span class="meta ld-sub">${esc(tradeReason(n, g) || "")}</span>` : "";
  return `<div class="card ld-card ${h ? "got" : "sil"}" data-t="${esc(String(k))}" role="checkbox" aria-checked="${h}" tabindex="0"><span class="no">Nr. ${pad(n)}</span>
    ${h ? `<span class="badge">${check}</span>` : ""}${ex ? `<span class="ld-ex" title="nur in Pokémon ${esc(ex.name)}">nur ${esc(ex.name)}</span>` : ""}${note ? `<span class="ld-note" title="${esc(note)}">✎</span>` : ""}
    <a class="ld-info" href="#mon-${n}" aria-label="Infos zu ${esc(entryName(k))}">i</a>${sprK(k, p.shiny)}<span class="nm">${esc(D[n-1].de)}</span>${typeof k !== "number" ? `<span class="meta ld-form">${esc(LD.formByK[k].de)}</span>` : ""}${sub}</div>`;
}
function fillProject(p){
  const have = new Set(p.have), g = p.kind === "game" ? projSrc(p) : null, grid = $("#ldGrid");
  if (ldUi.mode === "box") {
    const all = projEntries(p), q = ldUi.q.trim().toLowerCase(), boxes = [];
    for (let b = 0; b * 30 < all.length; b++) boxes.push(all.slice(b * 30, b * 30 + 30));
    grid.className = "ld-boxes";
    grid.innerHTML = boxes.map((box, b) => { const got = box.filter(k => have.has(k)).length;
      if (ldUi.show === "miss" && got === box.length) return "";
      return `<section class="ld-box"><div class="ld-box-h"><b>Box ${b + 1}</b><span class="meta">${esc(entryName(box[0]).split(" (")[0])} bis ${esc(entryName(box[box.length-1]).split(" (")[0])} · ${got}/${box.length}</span></div>
        <div class="ld-box-g">${box.map((k, i) => { const h = have.has(k), hit = q && matches(D[entryN(k)-1], q);
          return `<button class="ld-slot ${h ? "got" : "sil"} ${hit ? "hit" : ""}" data-t="${esc(String(k))}" aria-pressed="${h}" title="Box ${b+1}, Platz ${i+1}: ${esc(entryName(k))}">${sprK(k, p.shiny)}${h ? `<span class="badge">${check}</span>` : ""}</button>`; }).join("")}</div></section>`; }).join("")
      || `<p class="empty">Alle Boxen sind voll. 🎉</p>`;
    return;
  }
  grid.className = "grid";
  const list = projFiltered(p);
  grid.innerHTML = list.length ? list.map(k => cardHtml(p, k, have.has(k), g)).join("")
    : `<p class="empty" style="grid-column:1/-1">${ldUi.show === "miss" ? "Nichts mehr offen. Du hast alle! 🎉" : ldUi.show === "evo" ? "Gerade kannst du nichts Fehlendes durch Entwicklung bekommen." : ldUi.show === "trade" ? "Keine fehlenden Pokémon, für die du tauschen musst." : "Keine Treffer."}</p>`;
}
function shareText(p){
  const have = new Set(p.have), miss = projEntries(p).filter(k => !have.has(k));
  return `Mir fehlen noch ${miss.length} Pokémon in „${p.name || projLabel(p)}“:\n` + miss.map(k => `#${pad(entryN(k))} ${entryName(k)}`).join("\n");
}
function bindProject(p){
  fillProject(p); ui.proj = p.id;
  $("#ldQ").oninput = e => { ldUi.q = e.target.value; fillProject(p); };
  document.querySelectorAll("[data-ldshow]").forEach(b => b.onclick = () => { ldUi.show = b.dataset.ldshow; if (ldUi.mode === "box" && !["all","miss"].includes(ldUi.show)) ldUi.mode = "list"; render(); });
  document.querySelectorAll("[data-ldmode]").forEach(b => b.onclick = () => { ldUi.mode = b.dataset.ldmode; if (ldUi.mode === "box" && !["all","miss"].includes(ldUi.show)) ldUi.show = "all"; render(); });
  const toggle = async el => {
    const raw = el.dataset.t, k = /^\d+$/.test(raw) ? +raw : raw, i = p.have.indexOf(k);
    const before = new Set(milestones(p).filter(m => m.done).map(m => m.id));
    if (i >= 0) p.have.splice(i, 1); else p.have.push(k);
    const s = projStats(p); $("#ldGot").textContent = s.got; $("#ldBarWrap").innerHTML = ldBar(s.pct); $("#ldBadges").innerHTML = milestoneHtml(p);
    const h = i < 0;
    if (ldUi.mode === "box" || ldUi.show === "all") { el.classList.toggle("got", h); el.classList.toggle("sil", !h); el.setAttribute(el.matches("button") ? "aria-pressed" : "aria-checked", h);
      const bd = el.querySelector(".badge"); if (h && !bd) el.insertAdjacentHTML("beforeend", `<span class="badge">${check}</span>`); if (!h && bd) bd.remove();
      el.querySelector(".ld-ex")?.remove(); }
    else fillProject(p);
    if (h) { const fresh = milestones(p).filter(m => m.done && !before.has(m.id)); const top = fresh.find(m => m.id === "full") || fresh[fresh.length - 1];
      if (top) celebrate(top.id === "full" ? `Wahnsinn, ${activeTrainer()?.name || ""}! Dein Living Dex ist komplett! 🎉` : `Super, ${activeTrainer()?.name || ""}! Neues Abzeichen: ${top.label} 🏅`); }
    await saveProjects();
  };
  $("#ldGrid").onclick = e => { if (e.target.closest(".ld-info")) return; const el = e.target.closest("[data-t]"); if (el) toggle(el); };
  $("#ldGrid").onkeydown = e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("div[data-t]")) { e.preventDefault(); toggle(e.target); } };
  const take = $("#ldTake"); if (take) take.onclick = async () => { const dex = new Set(projDex(p)), before = p.have.length;
    p.have = [...new Set([...p.have, ...Object.keys(found).map(Number).filter(n => dex.has(n))])]; await saveProjects();
    toast(`${p.have.length - before} gescannte Pokémon abgehakt.`); render(); };
  $("#ldShare").onclick = async () => {
    const text = shareText(p);
    try { if (navigator.share) { await navigator.share({title: "Meine Fehlliste", text}); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(text); toast("Fehlliste kopiert. Du kannst sie jetzt in eine Nachricht einfügen."); return; } catch {}
    const box = $("#ldShareBox"); box.hidden = false; box.innerHTML = `<label class="eyebrow" for="ldShareTa">Fehlliste zum Kopieren</label><textarea id="ldShareTa" rows="6" readonly>${esc(text)}</textarea>`;
    const ta = $("#ldShareTa"); ta.focus(); ta.select();
  };
  let armed = false;
  $("#ldDel").onclick = async () => { if (!armed) { armed = true; $("#ldDel").textContent = "Wirklich löschen?"; return; }
    LD.projects = LD.projects.filter(x => x.id !== p.id); await saveProjects(); location.hash = "living"; };
}

/* ---------- Fundorte ("Karte") und Tauschliste ---------- */
function defaultGameFor(p){
  const withData = gamesWithData();
  if (p.kind === "game") return gameById(p.ref);
  if (ldUi.game) { const g = gameById(ldUi.game); if (g) return g; }
  if (p.kind === "region") { const reg = new Set(projSrc(p).dex); const best = withData.slice().sort((a, b) => b.dex.filter(n => reg.has(n)).length - a.dex.filter(n => reg.has(n)).length)[0]; if (best) return best; }
  if (p.kind === "gen") { const g = withData.find(x => x.gen === p.ref); if (g) return g; }
  return withData.find(g => g.id === 33) || withData[withData.length - 1];
}
function viewKarte(p){
  const game = defaultGameFor(p), have = new Set(p.have), F = LD.fund;
  const missing = [...new Set(projEntries(p).filter(k => !have.has(k)).map(entryN))];
  const byLoc = new Map(), noWild = [];
  for (const n of missing) {
    const e = encFor(n, game);
    if (!e.length) { noWild.push(n); continue; }
    for (const [l, mth, a, b] of e) { if (!byLoc.has(l)) byLoc.set(l, new Map()); const m = byLoc.get(l); if (!m.has(n)) m.set(n, []); m.get(n).push(F.methods[mth] + ", " + lvText(a, b)); }
  }
  const locs = [...byLoc.entries()].sort((a, b) => b[1].size - a[1].size || natCmp(F.locs[a[0]], F.locs[b[0]]));
  const trade = hasData(game) ? missing.map(n => [n, tradeReason(n, game)]).filter(x => x[1]) : [];
  const sel = p.kind === "game" ? "" : `<label class="eyebrow" for="ldGame">In welchem Spiel suchst du?</label>
    <select id="ldGame" style="margin:4px 0 12px;width:100%">${gamesWithData().map(g => `<option value="${g.id}" ${g.id===game.id?"selected":""}>Pokémon ${esc(g.name)}</option>`).join("")}</select>`;
  return `<a class="back" href="#lp-${p.id}">← ${esc(p.name || projLabel(p))}</a>
    <h1 style="font-size:22px;margin:6px 0 2px">📍 Fundorte der fehlenden Pokémon</h1>
    <p style="margin:0 0 10px;color:var(--muted)">${missing.length} fehlen noch${game ? ` · Orte aus Pokémon ${esc(game.name)}` : ""}${game?.fb ? ` (Fundorte wie in ${esc(game.fb)})` : ""}. Orte mit den meisten fehlenden Pokémon stehen oben.</p>
    ${sel}
    ${!hasData(game) ? `<div class="box" style="margin-bottom:12px">Für dieses Spiel gibt es leider noch keine Fundort-Daten. Unten steht, wie du die Pokémon durch Entwicklung bekommst.</div>` : ""}
    ${trade.length ? `<details class="ld-loc ld-trade"><summary><span class="pin">🔁</span><b>Tauschliste</b><span class="n">${trade.length}</span><span class="ld-mini">${trade.slice(0, 8).map(([n]) => spr(n)).join("")}</span></summary>
      <ul>${trade.map(([n, why]) => `<li><a href="#mon-${n}">${spr(n)}<span><b>${esc(D[n-1].de)}</b><br><span class="meta">${esc(why)}</span></span></a></li>`).join("")}</ul>
      <button class="btn small" id="ldTradeShare" style="margin-top:8px">Tauschliste teilen</button></details>` : ""}
    <div class="ld-locs">${locs.map(([l, m]) => `<details class="ld-loc"><summary><span class="pin">📍</span><b>${esc(F.locs[l] || "?")}</b><span class="n">${m.size}</span>
        <span class="ld-mini">${[...m.keys()].slice(0, 8).map(n => spr(n)).join("")}</span></summary>
        <ul>${[...m.entries()].map(([n, how]) => `<li><a href="#mon-${n}">${spr(n)}<span><b>${esc(D[n-1].de)}</b><br><span class="meta">${esc([...new Set(how)].join(" · "))}</span></span></a></li>`).join("")}</ul></details>`).join("")}</div>
    ${noWild.length ? `<h2 style="font-size:18px;margin:18px 0 8px">Nicht wild zu finden</h2>
      <div class="ld-nowild">${noWild.map(n => `<a href="#mon-${n}">${spr(n)}<span><b>${esc(D[n-1].de)}</b><br><span class="meta">${esc(howToGet(n) || "Tausch, Ei, Geschenk oder Event, oder aus einem anderen Spiel übertragen")}</span></span></a>`).join("")}</div>` : ""}`;
}
function bindKarte(p){
  const s = $("#ldGame"); if (s) s.onchange = () => { ldUi.game = +s.value; render(); };
  const t = $("#ldTradeShare"); if (t) t.onclick = async () => {
    const game = defaultGameFor(p), have = new Set(p.have);
    const list = [...new Set(projEntries(p).filter(k => !have.has(k)).map(entryN))].map(n => [n, tradeReason(n, game)]).filter(x => x[1]);
    const text = `Ich suche zum Tauschen (Pokémon ${game.name}):\n` + list.map(([n, why]) => `#${pad(n)} ${D[n-1].de} (${why})`).join("\n");
    try { if (navigator.share) { await navigator.share({title: "Tauschliste", text}); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(text); toast("Tauschliste kopiert."); } catch { toast("Kopieren geht hier nicht."); }
  };
}

/* ---------- Pokémon-Seite: Wo finde ich es? + Notiz ---------- */
function whereHtml(n){
  if (!LD.data || !LD.fund) return `<p style="margin:0;color:var(--muted)">Lade Fundorte …</p>`;
  const p = ui.proj && projById(ui.proj), F = LD.fund;
  let out = "";
  if (p && projEntries(p).includes(n)) { const h = p.have.includes(n);
    out += `<button class="btn ${h ? "" : "primary"} small" id="ldMonToggle" style="margin-bottom:10px">${h ? "✓ Im Projekt abgehakt" : "In „" + esc(p.name || projLabel(p)) + "“ abhaken"}</button>`; }
  const how = howToGet(n); if (how) out += `<p style="margin:0 0 8px"><b>Entwicklung:</b> ${esc(how.replace(/^Entwickle /, "aus "))}</p>`;
  const games = LD.data.games.map(g => ({g, e: encFor(n, g).sort((a, b) => natCmp(F.locs[a[0]], F.locs[b[0]]))})).filter(x => x.e.length);
  if (p?.kind === "game") {
    games.sort((a, b) => (b.g.id === p.ref) - (a.g.id === p.ref));
    const pg = projSrc(p), ex = exclusiveTo(n, pg);
    if (ex) out += `<p style="margin:0 0 8px"><b>Achtung:</b> Gibt es nur in Pokémon ${esc(ex.name)}. Tausche es mit jemandem, der diese Edition hat.</p>`;
    else if (pg && !games.some(x => x.g.id === pg.id)) out += `<p style="margin:0 0 8px"><b>In Pokémon ${esc(pg.name)}</b> kommt es nicht wild vor${!hasData(pg) ? " (oder es fehlen Fundort-Daten für dieses Spiel)" : ""}. ${how ? "Entwickle es, tausche es" : "Tausche es"} oder hol es aus einem anderen Spiel.</p>`;
  }
  if (!games.length) out += `<p style="margin:0;color:var(--muted)">Keine wilden Fundorte bekannt. Man bekommt es durch Entwicklung, Tausch, Ei, Geschenk oder Event.</p>`;
  else out += `<div class="ld-where">${games.map(({g, e}, i) => `<details ${i === 0 ? "open" : ""}><summary>Pokémon ${esc(g.name)} <span class="n">${new Set(e.map(x => x[0])).size} Orte</span></summary>
      <ul>${e.slice(0, 12).map(([l, mth, a, b]) => `<li>${esc(F.locs[l] || "?")} <span class="meta">· ${esc(F.methods[mth])}, ${lvText(a, b)}</span></li>`).join("")}${e.length > 12 ? `<li class="meta">… und ${e.length - 12} weitere</li>` : ""}</ul></details>`).join("")}</div>`;
  out += `<label class="eyebrow" for="ldNote" style="display:block;margin-top:12px">Meine Notiz</label>
    <textarea id="ldNote" rows="2" maxlength="300" placeholder="z. B. hat Opa auf seinem Spiel">${esc(LD.notes[n] || "")}</textarea>`;
  return out;
}
function bindWhere(n){
  const fill = () => { const box = $("#whereBox"); if (!box) return; box.innerHTML = whereHtml(n);
    const b = $("#ldMonToggle"); if (b) b.onclick = async () => { const p = projById(ui.proj); const i = p.have.indexOf(n); if (i >= 0) p.have.splice(i, 1); else p.have.push(n); await saveProjects(); fill(); };
    const t = $("#ldNote"); let tm = 0; if (t) t.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { const v = t.value.trim(); if (v) LD.notes[n] = v; else delete LD.notes[n]; saveNotes(); }, 400); }; };
  if (LD.data && LD.fund && LD.forms) fill(); else loadLiving().then(fill).catch(() => { const box = $("#whereBox"); if (box) box.innerHTML = `<p style="margin:0;color:var(--muted)">Fundorte gerade nicht verfügbar.</p>`; });
}

/* ================= Router ================= */
let lastRoute = "";
function render(){
  if (!D) return;
  const h = routeOf(), v = $("#view"), m = /^mon-(\d+)$/.exec(h);
  const noTrainer = !activeTrainer();
  document.body.classList.toggle("onboarding", noTrainer);
  if (noTrainer) { stopCam(); v.innerHTML = viewWelcome();
    $("#bNoName").onclick = async () => { await switchTrainer((await createTrainer("Trainer", newColor || TCOLORS[0])).id); newColor = null; lastRoute = ""; location.hash = "dex"; render(); };
    bindTrainerForms(t => { toast(`Hallo ${t.name}! Viel Spaß beim Sammeln.`); lastRoute = ""; location.hash = "dex"; render(); }); lastRoute = "welcome"; return; }
  const lp = /^lp-(\w+?)(-karte)?$/.exec(h);
  const tab = m ? "dex" : lp || h.startsWith("living") ? "living" : (["scan","sammlung","trainer"].includes(h) ? h : "dex");
  document.querySelectorAll(".tab").forEach(t => { if (t.dataset.tab === tab) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
  if (h !== "scan") stopCam();
  profStop();
  const same = h === lastRoute, y = scrollY;
  if (m) { v.innerHTML = viewMon(+m[1]); bindMon(+m[1]); }
  else if (h === "scan") { v.innerHTML = viewScan(); bindScan(); }
  else if (h === "sammlung") { v.innerHTML = viewStats(); bindStats(); }
  else if (h === "trainer") { v.innerHTML = viewTrainers(); bindTrainers(); }
  else if (h === "living" || h === "living-neu" || lp) {
    if (!ldNeedsData(v)) {
      const p = lp && projById(lp[1]);
      if (lp && !p) { location.hash = "living"; return; }
      if (h === "living") { v.innerHTML = viewLiving(); }
      else if (h === "living-neu") { v.innerHTML = viewLivingNew(); bindLivingNew(); }
      else if (lp[2]) { v.innerHTML = viewKarte(p); bindKarte(p); }
      else { if (same && $("#ldGrid")) { fillProject(p); return; } v.innerHTML = viewProject(p); bindProject(p); }
    }
  }
  else { if (same && $("#grid")) { fillGrid(); return; } v.innerHTML = viewDex(); bindDex(); }
  let sy = 0; try { sy = +sessionStorage.getItem("tdex-y") || 0; } catch {}
  scrollTo(0, same ? y : (h === "dex" ? sy : 0));
  lastRoute = h;
}
addEventListener("scroll", () => { if (routeOf() === "dex") try { sessionStorage.setItem("tdex-y", scrollY); } catch {} }, {passive: true});
addEventListener("hashchange", render);

/* ================= Start ================= */
(async () => {
  // Nichts beim Start darf die App blockieren: Service Worker und Netz laufen nebenher.
  if (!NATIVE && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  const dex = fetch("data/dex.json").then(r => r.json());
  try {
    await store.open(); trainers = (await store.trainers()).sort((a, b) => a.created - b.created);
    let id = null; try { id = localStorage.getItem("tdex-trainer"); } catch {}
    if (!trainers.some(t => t.id === id)) id = await store.getMeta("active").catch(() => null);
    if (!trainers.some(t => t.id === id)) id = trainers[0]?.id || null;
    if (id) await switchTrainer(id);
  } catch { store.useMemory(); trainers = []; }
  try { if (!trainers.length) await mirrorRestore(); } catch {} // Speicher wurde gelöscht? Aus dem Notfall-Gedächtnis zurückholen
  try {
    if (LINK_TRAINER) { // Trainer aus dem Link: anlegen oder wechseln, ohne zu fragen
      const t = trainers.find(x => x.name.toLowerCase() === LINK_TRAINER.toLowerCase()) || await createTrainer(LINK_TRAINER, TCOLORS[trainers.length % TCOLORS.length]);
      if (t.id !== activeId) await switchTrainer(t.id);
    } else if (!trainers.length && store.mem && !navigator.cookieEnabled) { // gar kein Speicher: Fragen bringt nichts, also direkt los
      await switchTrainer((await createTrainer("Trainer", TCOLORS[0])).id);
    }
  } catch {}
  updatePill();
  try { const j = await dex; D = j.mons; TYPES = j.types; render(); window.__tdexStarted = true; }
  catch { $("#view").innerHTML = `<p class="empty">Die Pokémon-Daten konnten nicht geladen werden. Verbinde dich einmal mit dem Internet und öffne die App neu.</p>`; }
  off.current = NATIVE ? await fetch("files.json").then(r => r.json()).catch(() => null) : await off.localManifest().catch(() => null);
  renderSetup();
  if (!off.current && !NATIVE) { try { off.manifest = await off.remoteManifest(); renderSetup(); } catch {} }
  if (location.hash === "#sammlung") render();
})();
})();
