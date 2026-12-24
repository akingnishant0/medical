import QRCode from "qrcode";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

/** Generate a crisp PNG buffer for a shop's permanent QR URL. */
export async function generateShopQrPng(permanentUrl: string): Promise<Buffer> {
  return QRCode.toBuffer(permanentUrl, {
    type: "png",
    width: 600,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#1c1917", light: "#ffffff" },
  });
}

/**
 * Generate a printable A5 PDF poster containing the shop name, QR code,
 * and permanent redirect link (ascii-safe heading using Helvetica standard font).
 */
export async function generateShopQrPdf(params: {
  shopName: string;
  permanentUrl: string;
  shopSlug: string;
}): Promise<Uint8Array> {
  const pngBytes = await generateShopQrPng(params.permanentUrl);
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([420, 595]); // A5 portrait (points)
  const { width, height } = page.getSize();

  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);

  // Header band
  page.drawRectangle({
    x: 0,
    y: height - 90,
    width,
    height: 90,
    color: rgb(0.92, 0.35, 0.05),
  });

  // Extract ASCII/English display name so Helvetica renders cleanly (fallback to slug)
  const parenMatch = params.shopName.match(/\(([^)]+)\)/);
  const asciiName =
    (parenMatch?.[1] || params.shopName).replace(/[^\x20-\x7E]/g, "").trim() ||
    params.shopSlug.replace(/-/g, " ").toUpperCase();

  page.drawText("MEDILIST (medilist.in)", {
    x: 32,
    y: height - 36,
    size: 13,
    font: fontBold,
    color: rgb(1, 0.95, 0.85),
  });

  page.drawText(asciiName.slice(0, 34), {
    x: 32,
    y: height - 66,
    size: 20,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  // Embed QR PNG centered
  const qrImage = await pdf.embedPng(pngBytes);
  const qrSize = 270;
  const qrX = (width - qrSize) / 2;
  const qrY = height - 90 - 44 - qrSize;

  page.drawRectangle({
    x: qrX - 14,
    y: qrY - 14,
    width: qrSize + 28,
    height: qrSize + 28,
    borderColor: rgb(0.9, 0.88, 0.85),
    borderWidth: 2,
    color: rgb(1, 1, 1),
  });
  page.drawImage(qrImage, { x: qrX, y: qrY, width: qrSize, height: qrSize });

  page.drawText("Scan to view shop, stock & licenses", {
    x: 84,
    y: qrY - 46,
    size: 13,
    font: fontBold,
    color: rgb(0.11, 0.1, 0.09),
  });

  page.drawText(params.permanentUrl.slice(0, 62), {
    x: 36,
    y: qrY - 72,
    size: 10,
    font: fontRegular,
    color: rgb(0.35, 0.33, 0.31),
  });

  page.drawText("Permanent QR - keeps working even if domain changes", {
    x: 78,
    y: 42,
    size: 9,
    font: fontRegular,
    color: rgb(0.45, 0.43, 0.4),
  });

  return pdf.save();
}
