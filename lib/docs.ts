const ID = /^[A-Za-z0-9._:-]{1,80}$/;
const MAX_DOC = 200_000;
const MAX_DOCS = 4000;

export function validId(id: string): boolean {
  return ID.test(id);
}

export function merge(a: unknown, b: unknown): unknown {
  if (!b || typeof b !== "object" || Array.isArray(b)) return b;
  const base = a && typeof a === "object" && !Array.isArray(a) ? { ...(a as Record<string, unknown>) } : {};
  for (const [k, v] of Object.entries(b as Record<string, unknown>)) {
    base[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(base[k], v) : v;
  }
  return base;
}

export function parseDoc(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw Object.assign(new Error("invalid"), { status: 400 });
  }
  const raw = JSON.stringify(data);
  if (raw.length > MAX_DOC) throw Object.assign(new Error("too_large"), { status: 413 });
  return data as Record<string, unknown>;
}

export { MAX_DOCS };

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}
