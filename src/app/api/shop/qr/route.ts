import { NextRequest, NextResponse } from "next/server";
import { findShopById, updateShop } from "@/lib/repo";
import { getPermanentQrUrl } from "@/lib/store";
import { getAuthenticatedShopSession } from "@/lib/session";
import { generateShopQrPng, generateShopQrPdf } from "@/lib/qr";

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  const shop = auth.shop;

  const slug = shop.slug || shop.id;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const permanentUrl = getPermanentQrUrl(shop.id, baseUrl);
  const format = (req.nextUrl.searchParams.get("format") || "png").toLowerCase();

  if (format === "pdf") {
    const pdfBytes = await generateShopQrPdf({
      shopName: shop.name,
      permanentUrl,
      shopSlug: slug,
    });
    await updateShop(shop.id, {
      onboardingChecklist: { ...shop.onboardingChecklist, qrPrinted: true },
    });
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${slug}-qr.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const pngBytes = await generateShopQrPng(permanentUrl);
  return new NextResponse(new Uint8Array(pngBytes), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition":
        req.nextUrl.searchParams.get("download") === "1"
          ? `attachment; filename="${slug}-qr.png"`
          : "inline",
      "Cache-Control": "no-store",
    },
  });
}
