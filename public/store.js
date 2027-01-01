const KEY = "mr-docs";
const QKEY = "mr-queue";

const merge = (a, b) => {
  const o = { ...(a && typeof a === "object" && !Array.isArray(a) ? a : {}) };
  for (const k in b) {
    o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? merge(o[k] || {}, b[k]) : b[k];
  }
  return o;
};

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    const err = new Error("quota");
    err.code = "quota_exceeded";
    throw err;
  }
}

function fail(code, message) {
  const err = new Error(message || code);
  err.code = code;
  return err;
}

async function api(path, opt = {}) {
  let res;
  try {
    res = await fetch(path, { credentials: "same-origin", cache: "no-store", ...opt });
  } catch {
    throw fail("unavailable");
  }
  if (res.status === 401 || res.status === 403) throw fail("unauthenticated");
  if (res.status === 413) throw fail("quota_exceeded");
  if (res.status === 404) throw fail("not-found");
  if (!res.ok) throw fail("unavailable");
  if (res.status === 204) return null;
  return res.json();
}

export function openStore() {
  let docs = load(KEY, {});
  if (!docs || typeof docs !== "object" || Array.isArray(docs)) docs = {};
  let queue = load(QKEY, []);
  if (!Array.isArray(queue)) queue = [];
  let fromCache = true;
  let chain = Promise.resolve();
  const listeners = [];

  const persist = () => {
    save(KEY, docs);
    save(QKEY, queue);
  };

  const snap = (cached = fromCache) => ({
    size: Object.keys(docs).length,
    metadata: { fromCache: cached },
    docs: Object.keys(docs).map((id) => ({
      id,
      data: () => clone(docs[id]),
    })),
  });

  const emit = (cached) => {
    const s = snap(cached);
    for (const [ok] of listeners) ok(s);
  };

  const enqueue = (op) => {
    queue.push(op);
    persist();
    flush().catch(() => {});
  };

  async function send(op) {
    const id = encodeURIComponent(op.id);
    if (op.t === "set") {
      await api("/api/docs/" + id, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(op.data),
      });
    } else if (op.t === "upd") {
      await api("/api/docs/" + id, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(op.data),
      });
    } else if (op.t === "del") {
      await api("/api/docs/" + id, { method: "DELETE" });
    }
  }

  function flush() {
    chain = chain.then(async () => {
      while (queue.length) {
        const op = queue[0];
        try {
          await send(op);
        } catch (e) {
          if (e?.code === "not-found" && op.t === "upd") {
            queue.shift();
            persist();
            continue;
          }
          throw e;
        }
        queue.shift();
        persist();
      }
    });
    return chain;
  }

  async function pull() {
    await flush();
    const data = await api("/api/docs");
    const remote = data?.docs && typeof data.docs === "object" ? data.docs : {};
    docs = remote;
    fromCache = false;
    persist();
    emit(false);
  }

  const col = {
    onSnapshot(ok, err) {
      listeners.push([ok, err]);
      ok(snap(true));
      pull().catch((e) => {
        if (e?.code === "unauthenticated") {
          err?.(e);
          return;
        }
        fromCache = false;
        emit(false);
      });
      return () => {};
    },
    doc(id) {
      const nid = id || crypto.randomUUID().replace(/-/g, "").slice(0, 20);
      return {
        id: nid,
        async get() {
          const exists = Object.prototype.hasOwnProperty.call(docs, nid);
          return {
            exists,
            data: () => (exists ? clone(docs[nid]) : undefined),
            metadata: { fromCache },
          };
        },
        async set(data) {
          docs[nid] = clone(data);
          persist();
          emit(fromCache);
          enqueue({ t: "set", id: nid, data: clone(docs[nid]) });
        },
        async update(data) {
          if (!Object.prototype.hasOwnProperty.call(docs, nid)) throw fail("not-found");
          docs[nid] = merge(docs[nid], data);
          persist();
          emit(fromCache);
          enqueue({ t: "upd", id: nid, data: clone(data) });
        },
        async delete() {
          delete docs[nid];
          persist();
          emit(fromCache);
          enqueue({ t: "del", id: nid });
        },
      };
    },
  };

  addEventListener("online", () => {
    pull().catch(() => {});
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) pull().catch(() => {});
  });

  return col;
}

export function readLocalDocs() {
  const docs = load(KEY, {});
  return docs && typeof docs === "object" && !Array.isArray(docs) ? docs : {};
}

export async function replaceAllDocs(next) {
  if (!next || typeof next !== "object" || Array.isArray(next)) throw fail("invalid");
  const ids = Object.keys(next);
  if (ids.length > 4000) throw fail("quota_exceeded");
  await api("/api/docs", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ docs: next }),
  });
  save(KEY, next);
  save(QKEY, []);
}

export function downloadBackup() {
  const payload = {
    app: "Mes résolutions",
    v: 1,
    exportedAt: new Date().toISOString(),
    docs: readLocalDocs(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "mes-resolutions-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
