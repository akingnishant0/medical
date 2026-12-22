import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { getAuthenticatedShopSession } from "@/lib/session";
import { generateGstBillPdf } from "@/lib/pharmacy/billing";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || "";
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!id) return NextResponse.json({ error: "Bill id required" }, { status: 400 });

  const state = getStore();
  const bill = state.bills.find((b) => b.id === id);
  if (!bill) return NextResponse.json({ error: "Bill not found" }, { status: 404 });

  let allowed = Boolean(token && bill.shareToken && token === bill.shareToken);
  if (!allowed) {
    try {
      const auth = await getAuthenticatedShopSession(req);
      if (auth && auth.shop.id === bill.shopId) allowed = true;
    } catch {
      allowed = false;
    }
  }
  if (!allowed) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const shop = state.shops.find((s) => s.id === bill.shopId);
  if (!shop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

  const verifiedLicenses = (state.shopDocuments || [])
    .filter((d) => d.shopId === shop.id && Boolean(d.verifiedAt))
    .map((d) => `${d.title}: ${d.docNumber}`);

  const pdfBytes = await generateGstBillPdf({
    bill,
    shop,
    verifiedLicenseLabels: verifiedLicenses,
  });

  return new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="bill-${bill.invoiceNo || bill.id}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
