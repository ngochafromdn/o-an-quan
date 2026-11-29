// Thin, typed-by-convention client for the Python backend.
const BASE = "/api";

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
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

export const api = {
  levels: () => call("GET", "/levels"),
  tutorial: () => call("GET", "/tutorial"),
  newGame: (level, humanFirst) => call("POST", "/games", { level, human_first: humanFirst }),
  getGame: (id) => call("GET", `/games/${id}`),
  move: (id, pit, direction) => call("POST", `/games/${id}/moves`, { pit, direction }),
  botMove: (id) => call("POST", `/games/${id}/bot-move`),
  quit: (id) => call("DELETE", `/games/${id}`),
};
