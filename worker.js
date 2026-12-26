// Python'u arka planda çalıştırır; veritabanı telefonda IndexedDB'de kalıcıdır.
import { loadPyodide } from './pyodide/pyodide.mjs';

let FS;
const sync = (populate) => new Promise((ok, fail) => FS.syncfs(populate, (e) => (e ? fail(e) : ok())));

async function boot() {
  const py = await loadPyodide({ indexURL: new URL('./pyodide/', import.meta.url).href });
  FS = py.FS;
  FS.mkdirTree('/data');
  FS.mount(FS.filesystems.IDBFS, {}, '/data');
  await sync(true);
  const bundle = await (await fetch(new URL('./app.zip', import.meta.url))).arrayBuffer();
  py.unpackArchive(bundle, 'zip', { extractDir: '/program' });
  py.runPython(`
import os, sys
os.environ["ALTAY_DATA_DIR"] = "/data"
sys.path.insert(0, "/program")
import bridge
bridge.start()
`);
  await sync(false);
  return py.pyimport('bridge');
}

const ready = boot();
let queue = ready.then(() => postMessage({ ready: true }), (e) => postMessage({ failed: String(e) }));

// İstekler sırayla işlenir; yazma işlemi diske geçmeden cevap verilmez.
onmessage = ({ data }) => {
  queue = queue.then(async () => {
    const { id, path, body } = data;
    try {
      const bridge = await ready;
      const [status, result] = JSON.parse(bridge.call(path, body));
      if (body || path.startsWith('lesson/')) await sync(false);
      postMessage({ id, status, result });
    } catch (e) {
      postMessage({ id, status: 500, result: { error: 'Kaydedilemedi: ' + e } });
    }
  });
};
