/* Professor-Stimme: Piper TTS ("Thorsten", CC0) läuft hier im Hintergrund, komplett offline.
   Text -> Laute (espeak-ng, nur Deutsch) -> Sprachmodell -> Audio. */
importScripts("vendor/ort.wasm.min.js", "vendor/piper_phonemize.js");
const base = self.location.href.replace(/[^/]*$/, "");
let sess = null, ph = null, out = [], loading = null;
function init(){
  if (!loading) loading = (async () => {
    ort.env.wasm.wasmPaths = base + "vendor/"; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1; // mehrere Kerne, wenn der Browser es erlaubt
    ph = await createPiperPhonemize({print: l => out.push(l), printErr: () => {}, locateFile: f => base + "vendor/" + f, noInitialRun: true});
    const r = await fetch(base + "voice/thorsten.onnx"); if (!r.ok) throw new Error("Stimme fehlt");
    sess = await ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), {executionProviders: ["wasm"]});
  })();
  loading.catch(() => { loading = null; });
  return loading;
}
onmessage = async e => {
  const m = e.data;
  try {
    await init();
    if (m.type === "init") { postMessage({type: "ready", id: m.id}); return; }
    out = [];
    ph.callMain(["-l", "de", "--input", JSON.stringify([{text: m.text}]), "--espeak_data", "/espeak-ng-data"]);
    const ids = JSON.parse(out[0]).phoneme_ids;
    const r = await sess.run({
      input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
      input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor("float32", Float32Array.from([0.5, m.lengthScale || 1, m.noiseW ?? 0.333]), [3])
    });
    const audio = new Float32Array(r.output.data); // Kopie: das Original kann im WASM-Speicher liegen
    postMessage({type: "audio", id: m.id, audio}, [audio.buffer]);
  } catch (err) { postMessage({type: "error", id: m.id, msg: String(err && err.message || err)}); }
};
