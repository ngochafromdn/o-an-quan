// Web Worker that runs the Python game package in the browser (Pyodide), for
// hosting without a server (GitHub Pages). Running it here, off the main
// thread, keeps animations smooth while the Hard bot searches.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const FILES = ["__init__.py", "engine.py", "bots.py", "session.py", "tutorial.py", "web.py"];

importScripts(PYODIDE + "pyodide.js");

const ready = (async () => {
  const [py, sources] = await Promise.all([
    loadPyodide({ indexURL: PYODIDE }),
    Promise.all(FILES.map(async (f) => {
      const res = await fetch(new URL(`../py/oanquan/${f}`, self.location.href));
      if (!res.ok) throw new Error(`could not load ${f} (${res.status})`);
      return [f, await res.text()];
    })),
  ]);
  py.FS.mkdirTree("/home/pyodide/oanquan");
  for (const [f, text] of sources) py.FS.writeFile(`/home/pyodide/oanquan/${f}`, text);
  py.runPython("import sys; sys.path.insert(0, '/home/pyodide')");
  return py.pyimport("oanquan.web").handle;
})();

ready.then(() => postMessage({ ready: true }), (e) => postMessage({ ready: false, error: String(e) }));

onmessage = async ({ data: { id, method, path, body } }) => {
  try {
    const handle = await ready;
    postMessage({ id, reply: handle(method, path, body ? JSON.stringify(body) : "") });
  } catch (e) {
    postMessage({ id, error: String(e) });
  }
};
