import { NextRequest, NextResponse } from "next/server";
import { getStore, saveStore, makeId } from "@/lib/store";
import { sanitizeText, verifySessionToken } from "@/lib/security";
import { getAuthenticatedBuyerSession, getAuthenticatedShopSession } from "@/lib/session";
import { getPrivateStorage } from "@/lib/storage";
import { getFeatureFlags } from "@/lib/features";
import { CLINIC_PHARMACY_RULES } from "@/config/compliance";
import type { PrescriptionUpload } from "@/lib/types";

async function resolveActor(req: NextRequest): Promise<{ role: "buyer" | "shopkeeper" | "admin"; id: string } | null> {
  try {
    const adm = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
    if (adm && (adm.role === "admin" || adm.role === "ops")) {
      return { role: "admin", id: adm.userId };
    }
    const shop = await getAuthenticatedShopSession(req);
    if (shop) {
      return { role: "shopkeeper", id: shop.shop.id };
    }
    const buyer = await getAuthenticatedBuyerSession(req);
    if (buyer) {
      return { role: "buyer", id: buyer.buyer.id };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Prescription upload (DPDP sensitive health data):
 * - Explicit consent (`consent: true`) mandatory.
 * - Stored in private storage (`shop-documents` bucket / private dir).
 */
export async function POST(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_PRESCRIPTIONS) {
    return NextResponse.json(
      { error: "प्रिस्क्रिप्शन अपलोड फ़ीचर अभी बंद है (FEATURE_PRESCRIPTIONS=false)।" },
      { status: 403 }
    );
  }
  const actor = await resolveActor(req);
  if (!actor) {
    return NextResponse.json({ error: "प्रिस्क्रिप्शन अपलोड के लिए लॉगिन ज़रूरी है।" }, { status: 401 });
  }
  const buyerId = actor.role === "buyer" ? actor.id : null;

  let shopId = "";
  let patientName = "";
  let consent = false;
  let fileName = "prescription.jpg";
  let bytes: Uint8Array = new Uint8Array();

  const ct = req.headers.get("content-type") || "";
  if (ct.includes("multipart/form-data")) {
    const fd = await req.formData();
    shopId = String(fd.get("shopId") || "");
    patientName = sanitizeText(String(fd.get("patientName") || ""), 100);
    consent = fd.get("consent") === "true";
    const file = fd.get("file");
    if (file instanceof File) {
      fileName = file.name || fileName;
      bytes = new Uint8Array(await file.arrayBuffer());
    }
  } else {
    let raw: { shopId?: string; patientName?: string; consent?: boolean; fileName?: string; contentBase64?: string };
    try {
      raw = (await req.json()) as typeof raw;
    } catch {
      return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
    }
    shopId = String(raw.shopId || "");
    patientName = sanitizeText(String(raw.patientName || ""), 100);
    consent = raw.consent === true;
    fileName = raw.fileName || fileName;
    bytes = raw.contentBase64 ? Buffer.from(raw.contentBase64, "base64") : Buffer.from("rx-upload");
  }

  if (!consent) {
    return NextResponse.json(
      { error: "प्रिस्क्रिप्शन अपलोड करने के लिए स्पष्ट सहमति (DPDP consent) ज़रूरी है।" },
      { status: 400 }
    );
  }
  if (!shopId || !patientName || bytes.length === 0) {
    return NextResponse.json({ error: "दुकान, मरीज़ का नाम और पर्चा फ़ाइल ज़रूरी है।" }, { status: 400 });
  }

  const state = getStore();
  const shop = state.shops.find((s) => s.id === shopId && s.status !== "deleted");
  if (!shop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });

  const id = makeId("rx");
  const storage = getPrivateStorage();
  const saved = await storage.save({
    namespace: `${shop.id}_rx`,
    originalFileName: fileName,
    bytes,
    bucket: "private",
    objectKey: `${shop.id}/rx/${id}.bin`,
  });

  const now = new Date();
  const exp = new Date(now);
  exp.setUTCDate(exp.getUTCDate() + CLINIC_PHARMACY_RULES.prescriptionRetentionDays);

  if (!state.prescriptionUploads) state.prescriptionUploads = [];
  const rx: PrescriptionUpload = {
    id,
    buyerId,
    shopId: shop.id,
    patientName,
    consentAt: now.toISOString(),
    filePath: saved.key,
    mimeType: saved.mimeType,
    pharmacyConfirmedAt: null,
    pharmacyConfirmedBy: null,
    expiresAt: exp.toISOString(),
    deletedAt: null,
    createdAt: now.toISOString(),
  };
  state.prescriptionUploads.push(rx);
  saveStore(state);

  return NextResponse.json({ ok: true, prescription: rx }, { status: 201 });
}

/**
 * View prescription metadata & log access (strictly owning buyer, target pharmacy, or admin).
 */
export async function GET(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_PRESCRIPTIONS) {
    return NextResponse.json(
      { error: "प्रिस्क्रिप्शन फ़ीचर अभी बंद है (FEATURE_PRESCRIPTIONS=false)।" },
      { status: 403 }
    );
  }
  const actor = await resolveActor(req);
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  const state = getStore();
  if (!state.prescriptionUploads) state.prescriptionUploads = [];
  if (!state.prescriptionAccessLogs) state.prescriptionAccessLogs = [];

  if (id) {
    const rx = state.prescriptionUploads.find((p) => p.id === id && !p.deletedAt);
    if (!rx) return NextResponse.json({ error: "Prescription not found" }, { status: 404 });

    const allowed =
      actor.role === "admin" ||
      (actor.role === "shopkeeper" && rx.shopId === actor.id) ||
      (actor.role === "buyer" && rx.buyerId === actor.id);

    if (!allowed) {
      return NextResponse.json({ error: "यह स्वास्थ्य दस्तावेज़ निजी है।" }, { status: 403 });
    }

    state.prescriptionAccessLogs.push({
      id: makeId("rxlog"),
      prescriptionId: rx.id,
      viewerRole: actor.role,
      viewerId: actor.id,
      action: "view",
      createdAt: new Date().toISOString(),
    });
    saveStore(state);

    const logs = state.prescriptionAccessLogs.filter((l) => l.prescriptionId === rx.id);
    return NextResponse.json({ prescription: rx, accessLogs: logs });
  }

  const visible = state.prescriptionUploads.filter((rx) => {
    if (rx.deletedAt) return false;
    if (actor.role === "admin") return true;
    if (actor.role === "shopkeeper") return rx.shopId === actor.id;
    return rx.buyerId === actor.id;
  });
  return NextResponse.json({ prescriptions: visible });
}

/** DPDP delete option for the customer (or admin). */
export async function DELETE(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_PRESCRIPTIONS) {
    return NextResponse.json(
      { error: "प्रिस्क्रिप्शन फ़ीचर अभी बंद है (FEATURE_PRESCRIPTIONS=false)।" },
      { status: 403 }
    );
  }
  const actor = await resolveActor(req);
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id") || "";
  const state = getStore();
  const rx = (state.prescriptionUploads || []).find((p) => p.id === id && !p.deletedAt);
  if (!rx) return NextResponse.json({ error: "Prescription not found" }, { status: 404 });

  const canDelete =
    actor.role === "admin" || (actor.role === "buyer" && rx.buyerId === actor.id);
  if (!canDelete) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await getPrivateStorage().remove(rx.filePath).catch(() => {});
  const nowIso = new Date().toISOString();
  rx.deletedAt = nowIso;
  if (!state.prescriptionAccessLogs) state.prescriptionAccessLogs = [];
  state.prescriptionAccessLogs.push({
    id: makeId("rxlog"),
    prescriptionId: rx.id,
    viewerRole: actor.role,
    viewerId: actor.id,
    action: "delete",
    createdAt: nowIso,
  });
  saveStore(state);
  return NextResponse.json({ ok: true });
}
