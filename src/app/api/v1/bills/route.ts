import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { bill } from "@/db/schema";
import { isModuleAdminDisabledRepo } from "@/lib/repo/controls";
import { getFeatureFlags } from "@/lib/features";
import { getStore } from "@/lib/store";
import { authenticateShopApiKeyRepo } from "@/lib/repo/shop-api";

export async function GET(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_SHOP_API) {
    return NextResponse.json({ error: "Shop API disabled" }, { status: 403 });
  }
  const auth = await authenticateShopApiKeyRepo(req.headers.get("x-api-key"), "billing:read");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (await isModuleAdminDisabledRepo(auth.record.shopId, "shop_api")) {
    return NextResponse.json({ error: "Shop API disabled by admin for this shop" }, { status: 403 });
  }

  const format = (req.nextUrl.searchParams.get("format") || "json").toLowerCase();

  let bills: Array<{
    id: string;
    invoiceNo: string;
    subtotal: number;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
    payment: string;
    status: string;
    createdAt: string;
  }> = [];

  if (getDataBackend() === "json") {
    bills = (getStore().bills || [])
      .filter((b) => b.shopId === auth.record.shopId)
      .map((b) => ({
        id: b.id,
        invoiceNo: b.invoiceNo || b.id,
        subtotal: b.subtotal ?? b.total,
        cgst: b.cgstTotal ?? 0,
        sgst: b.sgstTotal ?? 0,
        igst: b.igstTotal ?? 0,
        total: b.total,
        payment: b.payment,
        status: b.status || "completed",
        createdAt: b.createdAt,
      }));
  } else {
    const rows = await getDb()
      .select()
      .from(bill)
      .where(eq(bill.shopId, auth.record.shopId))
      .orderBy(desc(bill.createdAt))
      .limit(200);
    bills = rows.map((b) => ({
      id: b.id,
      invoiceNo: b.invoiceNo || b.id,
      subtotal: Number(b.subtotal ?? b.total),
      cgst: Number(b.cgstTotal ?? 0),
      sgst: Number(b.sgstTotal ?? 0),
      igst: Number(b.igstTotal ?? 0),
      total: Number(b.total),
      payment: b.payment,
      status: b.status || "completed",
      createdAt: b.createdAt.toISOString(),
    }));
  }

  if (format === "csv") {
    const header = "invoice_no,date,subtotal,cgst,sgst,igst,total,payment,status";
    const lines = bills.map(
      (b) =>
        `"${b.invoiceNo.replace(/"/g, '""')}",${b.createdAt.slice(0, 10)},${b.subtotal},${b.cgst},${b.sgst},${b.igst},${b.total},${b.payment},${b.status}`
    );
    return new NextResponse([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="marg-gst-bills.csv"`,
      },
    });
  }

  return NextResponse.json({ bills });
}
