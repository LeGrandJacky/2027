const KEY = "mr-docs";
const DB_NAME = "mes-resolutions";
const DB_STORE = "docs";
const DB_KEY = "all";

const merge = (a, b) => {
  const o = { ...(a && typeof a === "object" && !Array.isArray(a) ? a : {}) };
  for (const k in b) {
    o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? merge(o[k] || {}, b[k]) : b[k];
  }
  return o;
};

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

function fail(code, message) {
  const err = new Error(message || code);
  err.code = code;
  return err;
}

function readMirror() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

function writeMirror(docs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(docs));
    return true;
  } catch {
    return false;
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(fail("unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || fail("unavailable"));
  });
}

function idbGet(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readonly");
    const req = tx.objectStore(DB_STORE).get(DB_KEY);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || fail("unavailable"));
  });
}

function idbPut(db, docs) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).put(docs, DB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || fail("unavailable"));
    tx.onabort = () => reject(tx.error || fail("quota_exceeded"));
  });
}

let dbPromise = null;
function db() {
  dbPromise ??= openDb().catch((error) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

let memory = null;
let chain = Promise.resolve();

function enqueue(task) {
  const run = chain.then(task, task);
  chain = run.catch(() => {});
  return run;
}

async function loadDocs() {
  const mirror = readMirror();
  try {
    const stored = await idbGet(await db());
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
      memory = stored;
      writeMirror(memory);
      return memory;
    }
    memory = mirror;
    if (Object.keys(mirror).length) await idbPut(await db(), mirror);
    return memory;
  } catch {
    memory = mirror;
    return memory;
  }
}

async function saveDocs(next) {
  memory = next;
  const mirrored = writeMirror(next);
  try {
    await idbPut(await db(), next);
  } catch (error) {
    if (!mirrored) {
      const err = fail(error?.name === "QuotaExceededError" ? "quota_exceeded" : "unavailable");
      throw err;
    }
  }
}

export function requestPersistentStorage() {
  if (!navigator.storage?.persist) return Promise.resolve(false);
  return navigator.storage.persist().catch(() => false);
}

export function openStore() {
  let docs = {};
  let loaded = false;
  const listeners = [];

  const snap = () => ({
    size: Object.keys(docs).length,
    metadata: { fromCache: !loaded },
    docs: Object.keys(docs).map((id) => ({
      id,
      data: () => clone(docs[id]),
    })),
  });

  const emit = () => {
    const s = snap();
    for (const [ok] of listeners) ok(s);
  };

  const ready = loadDocs().then((stored) => {
    docs = stored && typeof stored === "object" ? stored : {};
    loaded = true;
    emit();
  });

  const persist = () =>
    enqueue(async () => {
      await saveDocs(clone(docs));
    });

  const col = {
    onSnapshot(ok, err) {
      listeners.push([ok, err]);
      if (loaded) ok(snap());
      ready.catch((e) => err?.(e));
      return () => {};
    },
    doc(id) {
      const nid = id || crypto.randomUUID().replace(/-/g, "").slice(0, 20);
      return {
        id: nid,
        async get() {
          await ready;
          const exists = Object.prototype.hasOwnProperty.call(docs, nid);
          return {
            exists,
            data: () => (exists ? clone(docs[nid]) : undefined),
            metadata: { fromCache: false },
          };
        },
        async set(data) {
          await ready;
          docs[nid] = clone(data);
          emit();
          await persist();
        },
        async update(data) {
          await ready;
          if (!Object.prototype.hasOwnProperty.call(docs, nid)) throw fail("not-found");
          docs[nid] = merge(docs[nid], data);
          emit();
          await persist();
        },
        async delete() {
          await ready;
          delete docs[nid];
          emit();
          await persist();
        },
      };
    },
  };

  return col;
}

export function readLocalDocs() {
  if (memory && typeof memory === "object" && !Array.isArray(memory)) return clone(memory);
  return readMirror();
}

export async function replaceAllDocs(next) {
  if (!next || typeof next !== "object" || Array.isArray(next)) throw fail("invalid");
  const ids = Object.keys(next);
  if (ids.length > 4000) throw fail("quota_exceeded");
  const clean = {};
  for (const id of ids) {
    const data = next[id];
    if (!data || typeof data !== "object" || Array.isArray(data)) throw fail("invalid");
    clean[id] = clone(data);
  }
  await enqueue(async () => {
    await saveDocs(clean);
  });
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
