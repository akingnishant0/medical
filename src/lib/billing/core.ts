import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Bill, Shop } from "@/lib/types";

export function amountInWordsEn(num: number): string {
  const n = Math.round(Math.max(0, num));
  if (n === 0) return "Rupees Zero Only";
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const twoDigits = (x: number): string =>
    x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`;
  const threeDigits = (x: number): string => {
    if (x < 100) return twoDigits(x);
    return `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? " " + twoDigits(x % 100) : ""}`;
  };

  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `Rupees ${parts.join(" ")} Only`;
}

export function computeGstSplit(params: {
  lineTotal: number;
  gstRate: number;
  shopState: string;
  customerState?: string | null;
}): { taxable: number; cgst: number; sgst: number; igst: number } {
  const rate = Math.max(0, params.gstRate || 0);
  if (rate === 0) {
    return { taxable: Number(params.lineTotal.toFixed(2)), cgst: 0, sgst: 0, igst: 0 };
  }
  const taxable = params.lineTotal / (1 + rate / 100);
  const tax = params.lineTotal - taxable;
  const isInterState =
    Boolean(params.customerState?.trim()) &&
    params.customerState!.trim().toLowerCase() !== params.shopState.trim().toLowerCase();

  if (isInterState) {
    return {
      taxable: Number(taxable.toFixed(2)),
      cgst: 0,
      sgst: 0,
      igst: Number(tax.toFixed(2)),
    };
  }
  const half = Number((tax / 2).toFixed(2));
  return {
    taxable: Number(taxable.toFixed(2)),
    cgst: half,
    sgst: Number((tax - half).toFixed(2)),
    igst: 0,
  };
}

export function buildNextInvoiceNumber(params: {
  prefix?: string | null;
  existingCount: number;
  dateIso?: string;
}): string {
  const prefix = (params.prefix || "DY").trim() || "DY";
  const ymd = (params.dateIso || new Date().toISOString().slice(0, 10)).replace(/-/g, "");
  return `${prefix}-${ymd}-${String(params.existingCount + 1).padStart(4, "0")}`;
}

export async function generateGenericBillPdf(params: {
  bill: Bill;
  shop: Shop;
  verifiedLicenseLabels?: string[];
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let y = 795;
  const draw = (text: string, size = 10, isBold = false, x = 44) => {
    const safe = text.replace(/[^\x20-\x7E]/g, " ");
    page.drawText(safe, {
      x,
      y,
      size,
      font: isBold ? bold : regular,
      color: rgb(0.08, 0.14, 0.3),
    });
    y -= size + 6;
  };

  const hasGstin = Boolean(params.shop.gstin && params.shop.gstin.trim().length > 0);
  draw(hasGstin ? "TAX INVOICE / GST BILL" : "BILL / RECEIPT", 16, true);
  draw(`${params.shop.name} (${params.shop.state || "Uttar Pradesh"})`, 12, true);
  draw(`Address: ${params.shop.address}`, 9);
  if (hasGstin) draw(`GSTIN: ${params.shop.gstin}`, 9, true);
  if ((params.verifiedLicenseLabels || []).length > 0) {
    draw(`Verified Licences: ${params.verifiedLicenseLabels!.join(" | ")}`, 8);
  }
  y -= 6;
  draw(`Invoice No: ${params.bill.invoiceNo || params.bill.id}   Date: ${params.bill.createdAt.slice(0, 10)}`, 10, true);
  if (params.bill.customerName) {
    draw(`Customer: ${params.bill.customerName}`, 9);
  }
  y -= 8;
  draw("Item | Qty | Rate | GST% | Total", 9, true);

  for (const l of params.bill.lines) {
    draw(
      `${l.itemName} | ${l.quantity} | Rs.${l.unitPrice} | ${hasGstin ? `${l.gstRate ?? 0}%` : "-"} | Rs.${l.lineTotal}`,
      8.5
    );
  }

  y -= 10;
  if (params.bill.discountAmount && params.bill.discountAmount > 0) {
    draw(`Discount: -Rs.${params.bill.discountAmount}`, 9);
  }
  if (params.bill.serviceCharge && params.bill.serviceCharge > 0) {
    draw(`Service Charge: Rs.${params.bill.serviceCharge}`, 9);
  }
  if (hasGstin) {
    draw(`Taxable Subtotal: Rs.${params.bill.subtotal ?? params.bill.total}`, 10);
    draw(`CGST: Rs.${params.bill.cgstTotal ?? 0}   SGST: Rs.${params.bill.sgstTotal ?? 0}   IGST: Rs.${params.bill.igstTotal ?? 0}`, 10);
  }
  draw(`Grand Total: Rs.${params.bill.total} (${params.bill.payment.toUpperCase()})`, 12, true);
  if (params.bill.totalInWords) {
    draw(`In Words: ${params.bill.totalInWords}`, 9, true);
  }

  return doc.save();
}
