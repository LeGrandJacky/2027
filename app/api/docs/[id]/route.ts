export const dynamic = "force-dynamic";

import { requireIdentity } from "../../../../cursor/identity";
import { sql } from "../../../../lib/db";
import { json, MAX_DOCS, merge, parseDoc, validId } from "../../../../lib/docs";

function ownerOf(identity: { sub: string; stage: string }) {
  return identity.stage === "preview" ? identity.sub + ":preview" : identity.sub;
}

async function readId(params: Promise<{ id: string }>) {
  const { id } = await params;
  const decoded = decodeURIComponent(id);
  return validId(decoded) ? decoded : null;
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const id = await readId(ctx.params);
  if (!id) return json({ error: "invalid_id" }, 400);
  let data: Record<string, unknown>;
  try {
    data = parseDoc(await request.json());
  } catch (error) {
    const status = (error as { status?: number }).status ?? 400;
    return json({ error: status === 413 ? "too_large" : "invalid" }, status);
  }
  const owner = ownerOf(identity);
  const count = await sql<{ n: string }>("select count(*)::text as n from user_docs where owner = $1", [owner]);
  const exists = await sql("select 1 from user_docs where owner = $1 and doc_id = $2", [owner, id]);
  if (!exists.length && Number(count[0]?.n ?? 0) >= MAX_DOCS) return json({ error: "too_large" }, 413);
  await sql(
    `insert into user_docs (owner, doc_id, data, updated_at) values ($1, $2, $3::jsonb, now())
     on conflict (owner, doc_id) do update set data = excluded.data, updated_at = now()`,
    [owner, id, JSON.stringify(data)],
  );
  return json({ ok: true });
}

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const id = await readId(ctx.params);
  if (!id) return json({ error: "invalid_id" }, 400);
  let patch: Record<string, unknown>;
  try {
    patch = parseDoc(await request.json());
  } catch (error) {
    const status = (error as { status?: number }).status ?? 400;
    return json({ error: status === 413 ? "too_large" : "invalid" }, status);
  }
  const owner = ownerOf(identity);
  const rows = await sql<{ data: Record<string, unknown> }>(
    "select data from user_docs where owner = $1 and doc_id = $2",
    [owner, id],
  );
  if (!rows.length) return json({ error: "not_found" }, 404);
  const next = merge(rows[0].data, patch);
  try {
    parseDoc(next);
  } catch (error) {
    const status = (error as { status?: number }).status ?? 400;
    return json({ error: status === 413 ? "too_large" : "invalid" }, status);
  }
  await sql("update user_docs set data = $3::jsonb, updated_at = now() where owner = $1 and doc_id = $2", [
    owner,
    id,
    JSON.stringify(next),
  ]);
  return json({ ok: true });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const id = await readId(ctx.params);
  if (!id) return json({ error: "invalid_id" }, 400);
  await sql("delete from user_docs where owner = $1 and doc_id = $2", [ownerOf(identity), id]);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
}
