// Thin client for the Python game API.
//
// Two ways to reach the same Python code:
//  * "server": the FastAPI backend (uvicorn, Codespaces), over HTTP at api/...
//  * "browser": no server (GitHub Pages). The Python package runs in this tab
//    in a Web Worker (js/pyworker.js) and answers the same routes.
// The mode is picked once, by asking the server for api/health.

let mode = null;

async function detect() {
  if (location.hostname.endsWith("github.io")) return "browser"; // Pages never has a server
  try {
    const res = await fetch("api/health", { cache: "no-store" });
    const type = res.headers.get("content-type") || "";
    if (res.ok && type.includes("json")) return "server";
  } catch { /* no server */ }
  return "browser";
}

// ------------------------------------------------------------ server mode
async function overHttp(method, path, body) {
  const res = await fetch("api" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = typeof data.detail === "string" ? data.detail : res.statusText;
    throw Object.assign(new Error(detail), { status: res.status });
  }
  return data;
}

// ----------------------------------------------------------- browser mode
let worker = null;
let nextId = 0;
const pending = new Map();

function loadingBadge(show, text) {
  let b = document.getElementById("engine-loading");
  if (!show) { b?.remove(); return; }
  if (!b) {
    b = document.createElement("div");
    b.id = "engine-loading";
    b.setAttribute("role", "status");
    document.body.append(b);
  }
  b.innerHTML = `<span class="spin" aria-hidden="true"></span>${text}`;
}

function startWorker() {
  worker = new Worker(new URL("./pyworker.js", import.meta.url));
  loadingBadge(true, "Loading the game engine…");
  const fail = (why) => {
    loadingBadge(true, "Could not load the game engine. Check your connection and reload.");
    for (const p of pending.values()) p.reject(new Error(why));
    pending.clear();
  };
  worker.onerror = (e) => fail(e.message || "the game engine failed to start");
  worker.onmessage = ({ data }) => {
    if ("ready" in data) {
      if (data.ready) loadingBadge(false);
      else fail(data.error);
      return;
    }
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    if (data.error) return p.reject(new Error(data.error));
    const out = JSON.parse(data.reply);
    if (out.status >= 400) p.reject(Object.assign(new Error(out.detail), { status: out.status }));
    else p.resolve(out.data ?? null);
  };
}

function inBrowser(method, path, body) {
  if (!worker) startWorker();
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, method, path, body });
  });
}

// ------------------------------------------------------------------ calls
const modeReady = detect().then((m) => {
  mode = m;
  if (m === "browser") startWorker(); // start downloading Python right away
  return m;
});

async function call(method, path, body) {
  await modeReady;
  return mode === "server" ? overHttp(method, path, body) : inBrowser(method, path, body);
}

export const api = {
  levels: () => call("GET", "/levels"),
  tutorial: () => call("GET", "/tutorial"),
  newGame: (level, humanFirst) => call("POST", "/games", { level, human_first: humanFirst }),
  getGame: (id) => call("GET", `/games/${id}`),
  move: (id, pit, direction) => call("POST", `/games/${id}/moves`, { pit, direction }),
  botMove: (id) => call("POST", `/games/${id}/bot-move`),
  quit: (id) => call("DELETE", `/games/${id}`),
};
