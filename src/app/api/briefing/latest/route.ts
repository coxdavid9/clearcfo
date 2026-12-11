import { NextResponse } from "next/server";
import { getActiveCompany, getSyncedCompanyBriefing, requireCurrentCompanyUser } from "../../../../lib/company";

export const runtime = "nodejs";

export async function GET() {
  try {
    const userId = await requireCurrentCompanyUser();
    const company = await getActiveCompany(userId);
    if (!company) {
      return NextResponse.json(
        { error: "No business is configured for this account." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const row = await getSyncedCompanyBriefing(company.id);
    if (!row) {
      return NextResponse.json(
        { error: "No synced briefing yet." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { ok: true, briefing: row.briefing, syncedAt: row.synced_at },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const status = error instanceof Error && error.message === "Unauthorized" ? 401 : 500;
    return NextResponse.json(
      { error: status === 401 ? "Unauthorized" : "Could not load the latest synced briefing." },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
