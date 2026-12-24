import { NextRequest, NextResponse } from "next/server";
import { findShopById, listShopDocumentsRepo } from "@/lib/repo";
import { findPharmacyBillRepo, getPharmacyGstSettingsRepo } from "@/lib/repo/pharmacy";
import { getAuthenticatedShopSession } from "@/lib/session";
import { generateGstBillPdf } from "@/lib/pharmacy/billing";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || "";
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!id) return NextResponse.json({ error: "Bill id required" }, { status: 400 });

  const bill = await findPharmacyBillRepo(id);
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

  const baseShop = await findShopById(bill.shopId);
  if (!baseShop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  const gst = await getPharmacyGstSettingsRepo(baseShop);
  const shop = { ...baseShop, gstin: gst.gstin, state: gst.state, invoicePrefix: gst.invoicePrefix };

  const verifiedLicenses = (await listShopDocumentsRepo(shop.id).catch(() => []))
    .filter((d) => Boolean(d.verifiedAt))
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
