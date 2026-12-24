import { NextRequest, NextResponse } from "next/server";
import { findBillWithShopForPdfRepo } from "@/lib/repo";
import { getAuthenticatedShopSession } from "@/lib/session";
import { generateGstBillPdf } from "@/lib/pharmacy/billing";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || "";
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!id) return NextResponse.json({ error: "Bill id required" }, { status: 400 });

  const found = await findBillWithShopForPdfRepo(id);
  if (!found) return NextResponse.json({ error: "Bill not found" }, { status: 404 });
  const { bill, shop, verifiedLicenseLabels: verifiedLicenses } = found;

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
