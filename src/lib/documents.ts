import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { COMPLIANCE_CONFIG } from "@/config/compliance";
import type { ShopDocument } from "./types";

const PRIVATE_DOCS_DIR = path.join(process.cwd(), ".data", "private-docs");

const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".pdf"]);

/**
 * Determine whether a document represents private personal identity data
 * (Aadhaar, PAN, Voter ID, Passport, Bank Account) that must NEVER be public.
 */
export function isPrivateSensitiveDocument(input: {
  docType: string;
  title: string;
  docNumber?: string | null;
}): boolean {
  const dt = input.docType.trim().toLowerCase();
  if (COMPLIANCE_CONFIG.blockedPublicDocTypes.includes(dt)) {
    return true;
  }
  if (COMPLIANCE_CONFIG.blockedPublicTitlePattern.test(input.title)) {
    return true;
  }
  if (input.docNumber) {
    const cleanNum = input.docNumber.trim();
    // PAN card pattern (e.g., ABCDE1234F)
    if (COMPLIANCE_CONFIG.panNumberPattern.test(cleanNum)) {
      return true;
    }
    // 12-digit Aadhaar pattern (avoid flagging FSSAI 14-digit numbers!)
    const digitsOnly = cleanNum.replace(/[\s-]/g, "");
    if (/^\d{12}$/.test(digitsOnly) && !/fssai/i.test(dt)) {
      return true;
    }
  }
  return false;
}

/** Save uploaded document bytes into private (non-public) disk storage. */
export function savePrivateDocumentFile(params: {
  shopId: string;
  originalFileName: string;
  bytes: Uint8Array;
}): { filePath: string; mimeType: string } {
  const ext = path.extname(params.originalFileName || "").toLowerCase();
  const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : ".bin";
  const safeName = `${params.shopId}_${crypto.randomUUID().slice(0, 12)}${safeExt}`;
  fs.mkdirSync(PRIVATE_DOCS_DIR, { recursive: true });
  const fullPath = path.join(PRIVATE_DOCS_DIR, safeName);
  fs.writeFileSync(fullPath, Buffer.from(params.bytes));

  const mimeMap: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
  };
  return {
    filePath: safeName, // Store relative filename only, never arbitrary host path
    mimeType: mimeMap[safeExt] || "application/octet-stream",
  };
}

export function readPrivateDocumentFile(relativeFileName: string): Buffer | null {
  const safe = path.basename(relativeFileName);
  const fullPath = path.join(PRIVATE_DOCS_DIR, safe);
  if (!fullPath.startsWith(PRIVATE_DOCS_DIR) || !fs.existsSync(fullPath)) {
    return null;
  }
  return fs.readFileSync(fullPath);
}

/** Filter & sanitize documents strictly for public shop pages (/s/<slug>). */
export function getPublicDocumentsForShop(docs: ShopDocument[]) {
  return docs
    .filter(
      (d) =>
        d.isPublic &&
        !isPrivateSensitiveDocument({
          docType: d.docType,
          title: d.title,
          docNumber: d.docNumber,
        })
    )
    .map((d) => ({
      id: d.id,
      docType: d.docType,
      title: d.title,
      docNumber: d.docNumber,
      issuingAuthority: d.issuingAuthority,
      issuedOn: d.issuedOn,
      validTill: d.validTill,
      hasFile: Boolean(d.verifiedAt && d.filePath),
      fileUrl: d.verifiedAt && d.filePath ? `/api/documents/${d.id}/file` : null,
      verified: Boolean(d.verifiedAt),
      statusLabelHi: d.verifiedAt ? "सत्यापित" : "दुकानदार द्वारा दिया गया",
      statusLabelEn: d.verifiedAt ? "Verified" : "Submitted by shopkeeper",
    }));
}
