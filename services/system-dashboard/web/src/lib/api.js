async function get(path) {
  const r = await fetch(path, { cache: "no-store" });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r;
}

export const getJSON = async (path) => (await get(path)).json();
export const getText = async (path) => (await get(path)).text();

/** Logs, start, stop or restart. The server refuses it unless the site is open on the machine itself or through a tunnel. */
export async function operate({ scope, name }, action) {
  const r = await fetch("/api/service", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope, name, action }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(text);
  return text;
}
