import { NextRequest, NextResponse } from "next/server";
import {
  listAllShopDocumentsRepo,
  listShops,
  findShopDocumentById,
  recordAdminAuditLogRepo,
  updateShopDocumentRepo,
} from "@/lib/repo";
import { verifySessionToken } from "@/lib/security";
import { isPrivateSensitiveDocument } from "@/lib/documents";
import type { ShopDocument } from "@/lib/types";

function getAdminSession(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  if (!session || (session.role !== "admin" && session.role !== "ops")) return null;
  return session;
}

function sanitizeDoc(d: ShopDocument) {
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
  };
}

export async function GET(req: NextRequest) {
  let session;
  try {
    session = getAdminSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [allDocs, allShops] = await Promise.all([listAllShopDocumentsRepo(), listShops(true)]);
  const shopNameById = new Map(allShops.map((s) => [s.id, s.name]));

  const docs = allDocs.map((d) => ({
    ...sanitizeDoc(d),
    shopName: shopNameById.get(d.shopId) || d.shopId,
  }));

  return NextResponse.json({ documents: docs });
}

export async function POST(req: NextRequest) {
  let session;
  try {
    session = getAdminSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin") {
    return NextResponse.json({ error: "केवल एडमिन ही दस्तावेज़ सत्यापित कर सकते हैं।" }, { status: 403 });
  }

  const { docId, verified } = (await req.json()) as { docId?: string; verified?: boolean };
  if (!docId) return NextResponse.json({ error: "Missing docId" }, { status: 400 });

  const existing = await findShopDocumentById(docId);
  if (!existing) return NextResponse.json({ error: "Document not found" }, { status: 404 });

  const updated = await updateShopDocumentRepo(docId, {
    verifiedAt: verified ? new Date().toISOString() : null,
    verifiedBy: verified ? session.name : null,
  });
  await recordAdminAuditLogRepo({
    adminId: session.userId,
    action: verified ? "document_verify" : "document_unverify",
    targetType: "shop_document",
    targetId: docId,
    meta: {
      adminEmail: session.email,
      adminName: session.name,
      shopId: existing.shopId,
      docType: existing.docType,
      title: existing.title,
    },
  });

  return NextResponse.json({ ok: true, document: updated ? sanitizeDoc(updated) : null });
}
