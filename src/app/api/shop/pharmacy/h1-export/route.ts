import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { verifySessionToken } from "@/lib/security";
import { getFeatureFlags } from "@/lib/features";
import { getAuthenticatedShopSession } from "@/lib/session";

export async function GET(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_H1_REGISTER) {
    return NextResponse.json(
      { error: "Schedule H1 रजिस्टर फ़ीचर अभी बंद है (FEATURE_H1_REGISTER=false)।" },
      { status: 403 }
    );
  }
  let shopId: string | null = null;
  let isAdmin = false;
  try {
    const shopAuth = await getAuthenticatedShopSession(req);
    if (shopAuth) shopId = shopAuth.shop.id;
    const admSess = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
    if (admSess && (admSess.role === "admin" || admSess.role === "ops")) isAdmin = true;
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }

  if (!shopId && !isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const state = getStore();
  const rows = (state.scheduleH1Register || []).filter((r) => (shopId ? r.shopId === shopId : true));
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const header = "id,dispensed_on,medicine_name,patient_name,doctor_name,doctor_reg_no,quantity,bill_id,retain_until";
  const body = rows
    .map((r) =>
      [
        r.id,
        r.dispensedOn,
        r.medicineName,
        r.patientName,
        r.doctorName,
        r.doctorRegNo,
        r.quantity,
        r.billId,
        r.retainUntil,
      ]
        .map(esc)
        .join(",")
    )
    .join("\n");

  return new NextResponse(`\uFEFF${header}\n${body}`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="schedule-h1-register.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
