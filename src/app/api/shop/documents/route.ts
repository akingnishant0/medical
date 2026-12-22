import { NextRequest, NextResponse } from "next/server";
import {
  findShopById,
  updateShop,
  listShopDocumentsRepo,
  findShopDocumentById,
  createShopDocumentRepo,
  updateShopDocumentRepo,
  deleteShopDocumentRepo,
  listShopStock,
} from "@/lib/repo";
import { getAuthenticatedShopSession } from "@/lib/session";
import {
  COMPLIANCE_CONFIG,
  getSuggestedLicensesForCategory,
  isMedicalShopCategory,
} from "@/config/compliance";
import { validateGstin, validateFssai } from "@/lib/compliance";
import { isPrivateSensitiveDocument } from "@/lib/documents";
import { getPrivateStorage } from "@/lib/storage";
import type { Shop, ShopDocument, ShopStock } from "@/lib/types";

function sanitizeDocForClient(d: ShopDocument) {
  const { filePath, ...rest } = d;
  return {
    ...rest,
    hasFile: Boolean(filePath),
    isSensitivePrivate: isPrivateSensitiveDocument({
      docType: d.docType,
      title: d.title,
      docNumber: d.docNumber,
    }),
    fileUrl: filePath ? `/api/documents/${d.id}/file` : null,
    statusLabelHi: d.verifiedAt ? "सत्यापित" : "दुकानदार द्वारा दिया गया",
  };
}

function computeComplianceReminders(
  shop: Shop,
  docs: ShopDocument[],
  stocks: ShopStock[]
) {
  const now = Date.now();
  const reminderWindowDays = COMPLIANCE_CONFIG.expiryReminderDays;
  const expiringDocs: { id: string; title: string; validTill: string; daysLeft: number }[] = [];
  const expiredDocs: { id: string; title: string; validTill: string }[] = [];
  const messagesHi: string[] = [];

  for (const d of docs) {
    if (!d.validTill) continue;
    const expiryMs = new Date(`${d.validTill}T23:59:59Z`).getTime();
    if (!Number.isFinite(expiryMs)) continue;
    const daysLeft = Math.ceil((expiryMs - now) / (1000 * 60 * 60 * 24));
    if (daysLeft < 0) {
      expiredDocs.push({ id: d.id, title: d.title, validTill: d.validTill });
      messagesHi.push(`चेतावनी: आपका "${d.title}" ${d.validTill} को समाप्त हो चुका है। कृपया नवीनीकरण अपडेट करें।`);
    } else if (daysLeft <= reminderWindowDays) {
      expiringDocs.push({ id: d.id, title: d.title, validTill: d.validTill, daysLeft });
      messagesHi.push(`रिमाइंडर: आपका "${d.title}" ${daysLeft} दिन में समाप्त हो रहा है (${d.validTill})।`);
    }
  }

  const isMedical = isMedicalShopCategory(shop.category);
  let medicalStockStale = false;
  let medicalStockDaysOld: number | null = null;
  if (isMedical) {
    const latestMs =
      stocks.length > 0
        ? Math.max(...stocks.map((s) => new Date(s.updatedAt).getTime()))
        : new Date(shop.updatedAt).getTime();
    medicalStockDaysOld = Math.max(0, Math.floor((now - latestMs) / (1000 * 60 * 60 * 24)));
    if (medicalStockDaysOld >= COMPLIANCE_CONFIG.medicalRules.weeklyStockMaxAgeDays) {
      medicalStockStale = true;
      messagesHi.push(COMPLIANCE_CONFIG.medicalRules.reminderMessageHi(medicalStockDaysOld));
    }
  }

  return {
    expiringDocs,
    expiredDocs,
    isMedical,
    medicalStockStale,
    medicalStockDaysOld,
    messagesHi,
  };
}

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const shop = auth.shop;

  const rawDocs = await listShopDocumentsRepo(shop.id);
  const docs = rawDocs.map(sanitizeDocForClient);
  const stocks = isMedicalShopCategory(shop.category) ? await listShopStock(shop.id) : [];

  return NextResponse.json({
    suggestions: getSuggestedLicensesForCategory(shop.category),
    isMedical: isMedicalShopCategory(shop.category),
    pharmacistName: shop.pharmacistName || "",
    pharmacistRegNo: shop.pharmacistRegNo || "",
    pharmacistPhotoUrl: shop.pharmacistPhotoPath ? `/api/documents/${shop.id}_pharmacist/file` : null,
    documents: docs,
    reminders: computeComplianceReminders(shop, rawDocs, stocks),
  });
}

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const shop = auth.shop;

  const contentType = req.headers.get("content-type") || "";

  // Multipart form upload (either pharmacist photo or shop licence document)
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const formAction = String(form.get("action") || "").trim();
    const pharmacistPhoto = form.get("pharmacistPhoto");

    if (formAction === "upload_pharmacist_photo" || (pharmacistPhoto && pharmacistPhoto instanceof File)) {
      if (!pharmacistPhoto || !(pharmacistPhoto instanceof File) || pharmacistPhoto.size === 0) {
        return NextResponse.json({ error: "कृपया फ़ार्मासिस्ट की फ़ोटो चुनें।" }, { status: 400 });
      }
      const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
      if (!allowedTypes.has(pharmacistPhoto.type)) {
        return NextResponse.json(
          { error: "केवल JPG, PNG या WebP फ़ोटो अपलोड की जा सकती है।" },
          { status: 400 }
        );
      }
      if (pharmacistPhoto.size > 2 * 1024 * 1024) {
        return NextResponse.json({ error: "फ़ोटो 2 MB से छोटी रखें।" }, { status: 400 });
      }
      const saved = await getPrivateStorage().save({
        namespace: shop.id,
        originalFileName: pharmacistPhoto.name || "pharmacist.jpg",
        bytes: new Uint8Array(await pharmacistPhoto.arrayBuffer()),
      });
      if (shop.pharmacistPhotoPath && shop.pharmacistPhotoPath !== saved.key) {
        await getPrivateStorage().remove(shop.pharmacistPhotoPath).catch(() => {});
      }
      await updateShop(shop.id, { pharmacistPhotoPath: saved.key });
      return NextResponse.json({
        ok: true,
        pharmacistPhotoUrl: `/api/documents/${shop.id}_pharmacist/file`,
      });
    }

    const docType = String(form.get("docType") || "other").trim();
    const title = String(form.get("title") || "").trim();
    const docNumber = String(form.get("docNumber") || "").trim();
    const issuingAuthority = String(form.get("issuingAuthority") || "").trim();
    const issuedOn = String(form.get("issuedOn") || "").trim() || null;
    const validTill = String(form.get("validTill") || "").trim() || null;
    const requestedPublic = String(form.get("isPublic") || "false") === "true";

    if (!title || !docNumber) {
      return NextResponse.json({ error: "दस्तावेज़ का नाम और नंबर ज़रूरी हैं।" }, { status: 400 });
    }
    if (docType === "gst" && !validateGstin(docNumber)) {
      return NextResponse.json({ error: "GSTIN सही 15 अक्षरों का होना चाहिए।" }, { status: 400 });
    }
    if (docType === "fssai" && !validateFssai(docNumber)) {
      return NextResponse.json({ error: "FSSAI नंबर सही 14 अंकों का होना चाहिए।" }, { status: 400 });
    }
    const fssaiTypeRaw = String(form.get("fssaiType") || "").trim();
    const fssaiType =
      docType === "fssai" && ["basic", "state", "central"].includes(fssaiTypeRaw)
        ? (fssaiTypeRaw as "basic" | "state" | "central")
        : null;

    const sensitive = isPrivateSensitiveDocument({ docType, title, docNumber });
    // Hard privacy rule: Aadhaar/PAN/etc. can NEVER be public!
    const isPublic = sensitive ? false : requestedPublic;

    let filePath: string | null = null;
    let mimeType: string | null = null;
    const file = form.get("file");
    if (file && file instanceof File && file.size > 0) {
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "फ़ाइल 5 MB से छोटी रखें।" }, { status: 400 });
      }
      const saved = await getPrivateStorage().save({
        namespace: shop.id,
        originalFileName: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
      filePath = saved.key;
      mimeType = saved.mimeType;
    }

    const doc = await createShopDocumentRepo({
      shopId: shop.id,
      docType,
      fssaiType,
      title,
      docNumber,
      issuingAuthority,
      issuedOn,
      validTill,
      filePath,
      mimeType,
      isPublic,
      verifiedAt: null, // Never verified until Admin checks it!
      verifiedBy: null,
    });
    return NextResponse.json({
      ok: true,
      document: sanitizeDocForClient(doc),
      blockedPublicReason:
        sensitive && requestedPublic
          ? "आधार/PAN जैसे निजी दस्तावेज़ पब्लिक पेज पर नहीं दिखाए जा सकते — इसे निजी रखा गया है।"
          : null,
    });
  }

  // JSON actions (toggle public, delete, update pharmacist details)
  const body = (await req.json()) as {
    action: "toggle_public" | "delete" | "update_pharmacist";
    docId?: string;
    isPublic?: boolean;
    pharmacistName?: string;
    pharmacistRegNo?: string;
  };

  if (body.action === "update_pharmacist") {
    await updateShop(shop.id, {
      pharmacistName: (body.pharmacistName || "").trim() || null,
      pharmacistRegNo: (body.pharmacistRegNo || "").trim() || null,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "toggle_public" && body.docId) {
    const doc = await findShopDocumentById(body.docId);
    if (!doc || doc.shopId !== shop.id) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    const sensitive = isPrivateSensitiveDocument({
      docType: doc.docType,
      title: doc.title,
      docNumber: doc.docNumber,
    });
    if (sensitive && body.isPublic) {
      return NextResponse.json(
        { error: "आधार/PAN जैसे निजी दस्तावेज़ कभी पब्लिक नहीं किए जा सकते।" },
        { status: 400 }
      );
    }
    const updated = await updateShopDocumentRepo(doc.id, { isPublic: Boolean(body.isPublic) });
    return NextResponse.json({ ok: true, document: updated ? sanitizeDocForClient(updated) : null });
  }

  if (body.action === "delete" && body.docId) {
    const deleted = await deleteShopDocumentRepo(body.docId, shop.id);
    if (!deleted) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
