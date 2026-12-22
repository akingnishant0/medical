import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedWholesalerSession } from "@/lib/session";
import { generateShopQrPdf, generateShopQrPng } from "@/lib/qr";

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedWholesalerSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "होलसेलर लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  const ws = auth.wholesaler;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const publicUrl = `${baseUrl}/w/${ws.id}`;
  const format = (req.nextUrl.searchParams.get("format") || "png").toLowerCase();

  if (format === "pdf") {
    const pdfBytes = await generateShopQrPdf({
      shopName: ws.name,
      permanentUrl: publicUrl,
      shopSlug: `wholesaler-${ws.id}`,
    });
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="wholesaler-${ws.id}-qr.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const pngBytes = await generateShopQrPng(publicUrl);
  return new NextResponse(new Uint8Array(pngBytes), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition":
        req.nextUrl.searchParams.get("download") === "1"
          ? `attachment; filename="wholesaler-${ws.id}-qr.png"`
          : "inline",
      "Cache-Control": "no-store",
    },
  });
}
