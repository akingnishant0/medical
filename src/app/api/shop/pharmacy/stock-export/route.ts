import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedShopSession } from "@/lib/session";
import { withPharmacyState } from "@/lib/repo/pharmacy";
import { buildStockExport } from "@/lib/pharmacy/import-profile";
import { writeCsv, writeXlsx } from "@/lib/pharmacy/spreadsheet";

/**
 * Current stock as a file in the shop's own column layout (the one confirmed on its last
 * upload), so it opens the same way the shop's Marg / Excel file does. ?format=xlsx|csv
 */
export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  if (auth.shop.status === "deleted") return NextResponse.json({ error: "Shop not found" }, { status: 404 });

  const format = req.nextUrl.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const { headers, rows } = await withPharmacyState(auth.shop, (state, shop) => buildStockExport(state, shop.id), {
    save: false,
  });
  const day = new Date().toISOString().slice(0, 10);
  const base = `stock-${(auth.shop.slug || "shop").replace(/[^a-z0-9-]/gi, "")}-${day}`;
  const table = [headers, ...rows];

  if (format === "csv") {
    return new NextResponse(writeCsv(table), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }
  const buf = writeXlsx(table, "Stock");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
