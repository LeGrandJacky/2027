export const dynamic = "force-dynamic";

import { requireIdentity } from "../../../cursor/identity";
import { sql } from "../../../lib/db";
import { json, MAX_DOCS, parseDoc, validId } from "../../../lib/docs";

function ownerOf(identity: { sub: string; stage: string }) {
  return identity.stage === "preview" ? identity.sub + ":preview" : identity.sub;
}

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const rows = await sql<{ doc_id: string; data: Record<string, unknown> }>(
    "select doc_id, data from user_docs where owner = $1",
    [ownerOf(identity)],
  );
  const docs: Record<string, unknown> = {};
  for (const row of rows) docs[row.doc_id] = row.data;
  return json({ docs });
}

export async function PUT(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid" }, 400);
  }
  const docs = body && typeof body === "object" && !Array.isArray(body) ? (body as { docs?: unknown }).docs : null;
  if (!docs || typeof docs !== "object" || Array.isArray(docs)) return json({ error: "invalid" }, 400);
  const entries = Object.entries(docs as Record<string, unknown>);
  if (entries.length > MAX_DOCS) return json({ error: "too_large" }, 413);
  const owner = ownerOf(identity);
  const parsed: [string, Record<string, unknown>][] = [];
  try {
    for (const [id, data] of entries) {
      if (!validId(id)) return json({ error: "invalid_id" }, 400);
      parsed.push([id, parseDoc(data)]);
    }
  } catch (error) {
    const status = (error as { status?: number }).status ?? 400;
    return json({ error: status === 413 ? "too_large" : "invalid" }, status);
  }
  for (const [id, data] of parsed) {
    await sql(
      `insert into user_docs (owner, doc_id, data, updated_at) values ($1, $2, $3::jsonb, now())
       on conflict (owner, doc_id) do update set data = excluded.data, updated_at = now()`,
      [owner, id, JSON.stringify(data)],
    );
  }
  const keep = parsed.map(([id]) => id);
  if (keep.length === 0) {
    await sql("delete from user_docs where owner = $1", [owner]);
  } else {
    await sql("delete from user_docs where owner = $1 and not (doc_id = any($2::text[]))", [owner, keep]);
  }
  return json({ ok: true, count: parsed.length });
}
