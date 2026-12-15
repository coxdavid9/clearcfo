import { authRateLimit, checkRateLimit } from "../../../lib/rate-limit";

export const runtime = "nodejs";
const origins = new Set([
  "https://clearrootsbookkeeping.com",
  "https://www.clearrootsbookkeeping.com",
  "https://clear-roots.onrender.com",
]);

function cors(request: Request) {
  const origin = request.headers.get("origin") || "";
  if (!origins.has(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
}

export function OPTIONS(request: Request) {
  const headers = cors(request);
  return new Response(null, { status: headers ? 204 : 403, headers: headers || undefined });
}

async function parse(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");
  const decoder = new TextDecoder();
  let size = 0;
  let content = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 24576) {
      await reader.cancel();
      throw new Error("Body too large");
    }
    content += decoder.decode(value, { stream: true });
  }
  return JSON.parse(content + decoder.decode());
}

export async function POST(request: Request) {
  const headers = cors(request);
  if (!headers) return Response.json({ error: "Origin not allowed." }, { status: 403 });
  const json = (body: object, status = 200) => Response.json(body, { status, headers });
  if (checkRateLimit(request, { ...authRateLimit, label: "Clear Roots inquiries" })) {
    return json({ error: "Please wait before sending another inquiry." }, 429);
  }
  const body = await parse(request).catch(() => null);
  const get = (field: string) => typeof body?.[field] === "string" ? body[field].trim() : "";
  if (get("website")) return json({ ok: true });
  const inquiry = {
    id: get("id"), name: get("name"), email: get("email"),
    business: get("business"), phone: get("phone"), service: get("service"), message: get("message"),
  };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(inquiry.id) ||
      !inquiry.name || inquiry.name.length > 120 ||
      inquiry.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inquiry.email) ||
      inquiry.business.length > 180 || inquiry.phone.length > 60 ||
      inquiry.service.length > 160 || !inquiry.message || inquiry.message.length > 5000) {
    return json({ error: "Please enter a valid name, email address and message." }, 400);
  }
  const base = process.env.SUPABASE_URL?.trim()?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!base || !key) return json({ error: "The contact form is temporarily unavailable." }, 503);
  const table = base + "/rest/v1/clear_roots_inquiries";
  const dbHeaders = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
  try {
    const stored = await fetch(table + "?on_conflict=id&select=id", {
      method: "POST",
      headers: { ...dbHeaders, Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify(inquiry),
      signal: AbortSignal.timeout(8000),
    });
    if (!stored.ok) throw new Error("Unable to save inquiry");
    const rows = await stored.json();
    if (!Array.isArray(rows)) throw new Error("Invalid storage response");
    if (!rows.length) return json({ ok: true });
    if (rows[0]?.id !== inquiry.id) throw new Error("Unverified write");
  } catch {
    console.error("[Clear Roots contact] Inquiry storage failed");
    return json({ error: "We couldn't save your message. Please try again or email us directly." }, 503);
  }

  let notificationId: string | null = null;
  try {
    const resend = process.env.RESEND_API_KEY?.trim();
    if (!resend) throw new Error("Missing Resend configuration");
    const sender = process.env.CONTACT_FROM_EMAIL?.trim() || "contact@theclearcfo.com";
    const email = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + resend,
        "Content-Type": "application/json",
        "Idempotency-Key": "clear-roots-inquiry/" + inquiry.id,
      },
      body: JSON.stringify({
        from: "Clear Roots Bookkeeping <" + sender + ">",
        to: ["david.cox@theclearcfo.com"],
        reply_to: inquiry.email,
        subject: "New Clear Roots Bookkeeping inquiry",
        text: [
          "Name: " + inquiry.name, "Email: " + inquiry.email,
          "Business: " + inquiry.business, "Phone: " + inquiry.phone,
          "Service: " + inquiry.service, "", inquiry.message,
          "", "Inquiry ID: " + inquiry.id,
        ].join("\n"),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!email.ok) throw new Error("Resend rejected notification");
    const payload = await email.json();
    if (typeof payload?.id === "string" && payload.id) notificationId = payload.id;
  } catch {
    console.error("[Clear Roots contact] Notification failed for saved inquiry", inquiry.id);
  }
  try {
    const updated = await fetch(table + "?id=eq." + inquiry.id, {
      method: "PATCH",
      headers: dbHeaders,
      body: JSON.stringify({
        notification_status: notificationId ? "accepted" : "failed",
        notification_id: notificationId,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!updated.ok) throw new Error("Status update rejected");
  } catch {
    console.error("[Clear Roots contact] Notification status write failed", inquiry.id);
  }
  return json({ ok: true });
}
