import { createHash, timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
const fields = "id,created_at,name,email,business,phone,service,message,notification_status,lead_status,follow_up_on,lead_updated_at";
const statuses = new Set(["new", "replied", "follow_up", "closed"]);
const keyHash = (key: string) => createHash("sha256").update(key).digest();
const json = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { "Cache-Control": "private, no-store" },
});

function connection(request: Request) {
  const key = process.env.CLEAR_ROOTS_QUEUE_TOKEN;
  const supplied = request.headers.get("authorization") || "";
  if (!key || key.length < 32 || !timingSafeEqual(keyHash(supplied), keyHash("Bearer " + key))) return null;
  const base = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!base || !secret) return null;
  return {
    table: base + "/rest/v1/clear_roots_inquiries",
    headers: { apikey: secret, Authorization: "Bearer " + secret, "Content-Type": "application/json" },
  };
}

export async function GET(request: Request) {
  const db = connection(request);
  if (!db) return json({ error: "Unauthorized." }, 401);
  const url = new URL(db.table);
  const offset = Number(new URL(request.url).searchParams.get("offset") || 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) return json({ error: "Invalid offset." }, 400);
  url.search = new URLSearchParams({
    select: fields, is_test: "eq.false", order: "created_at.desc,id.desc", limit: "51", offset: String(offset),
  }).toString();
  try {
    const result = await fetch(url, { headers: db.headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!result.ok) return json({ error: "Inquiry queue unavailable." }, 503);
    const rows = await result.json();
    return json({ inquiries: rows.slice(0, 50), nextOffset: rows.length > 50 ? offset + 50 : null });
  } catch {
    return json({ error: "Inquiry queue unavailable." }, 503);
  }
}

export async function PATCH(request: Request) {
  const db = connection(request);
  if (!db) return json({ error: "Unauthorized." }, 401);
  const body = await request.json().catch(() => null);
  const id = body?.id;
  const status = body?.status;
  const due = body?.followUpOn;
  const version = body?.version;
  if (typeof id !== "string" || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ||
      !statuses.has(status) || typeof version !== "string" || !Number.isFinite(Date.parse(version)) ||
      (status === "follow_up" && (typeof due !== "string" || !/^20\d\d-\d\d-\d\d$/.test(due) ||
        !Number.isFinite(Date.parse(due)) || new Date(due).toISOString().slice(0, 10) !== due))) {
    return json({ error: "Choose a valid status and follow-up date." }, 400);
  }
  const url = new URL(db.table);
  url.search = new URLSearchParams({
    id: "eq." + id, is_test: "eq.false", lead_updated_at: "eq." + version, select: fields,
  }).toString();
  try {
    const result = await fetch(url, {
      method: "PATCH",
      headers: { ...db.headers, Prefer: "return=representation" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        lead_status: status, follow_up_on: status === "follow_up" ? due : null, lead_updated_at: new Date().toISOString(),
      }),
    });
    if (!result.ok) return json({ error: "Could not save inquiry status." }, 503);
    const [row] = await result.json();
    if (!row) return json({ error: "This inquiry changed. Refresh and try again." }, 409);
    return json({ inquiry: row });
  } catch {
    return json({ error: "Could not save inquiry status." }, 503);
  }
}
