import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/security";
import { getAuthenticatedShopSession } from "@/lib/session";
import { isPrivateSensitiveDocument, readPrivateDocumentFile } from "@/lib/documents";
import { evaluateShopVisibility } from "@/lib/compliance";
import { findShopById, findShopDocumentById } from "@/lib/repo";
import { getPrivateStorage } from "@/lib/storage";

function inferImageMimeType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return "image/jpeg";
}

async function checkPrivileged(req: NextRequest, targetShopId: string): Promise<boolean> {
  try {
    const adminSession = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
    if (adminSession && (adminSession.role === "admin" || adminSession.role === "ops")) {
      return true;
    }
    const auth = await getAuthenticatedShopSession(req);
    if (auth && auth.shop.id === targetShopId) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Gated private document & pharmacist photo file server.
 * Access rules:
 * - Admin/ops session: allowed
 * - Owning shopkeeper session: allowed
 * - Public:
 *   - For shop documents: allowed ONLY if doc.isPublic === true AND doc.verifiedAt is set AND NOT sensitive (Aadhaar/PAN/etc.)
 *   - For pharmacist photo (${shopId}_pharmacist): allowed ONLY if shop is publicly visible (live)
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const storage = getPrivateStorage();

  if (id.endsWith("_pharmacist")) {
    const shopId = id.slice(0, -"_pharmacist".length);
    const shop = await findShopById(shopId);
    if (!shop || shop.status === "deleted" || !shop.pharmacistPhotoPath) {
      return NextResponse.json({ error: "Pharmacist photo not found" }, { status: 404 });
    }

    const isPrivileged = await checkPrivileged(req, shop.id);
    const publicAllowed = evaluateShopVisibility(shop).publiclyVisible;
    if (!isPrivileged && !publicAllowed) {
      return NextResponse.json({ error: "यह फ़ोटो अभी सार्वजनिक नहीं है।" }, { status: 403 });
    }

    if (storage.name === "supabase") {
      const signedUrl = await storage.createSignedUrl(shop.pharmacistPhotoPath, 120);
      if (!signedUrl) {
        return NextResponse.json({ error: "Signed URL generation failed" }, { status: 404 });
      }
      return NextResponse.redirect(signedUrl, {
        status: 302,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    const bytes = (await storage.read(shop.pharmacistPhotoPath)) || readPrivateDocumentFile(shop.pharmacistPhotoPath);
    if (!bytes) {
      return NextResponse.json({ error: "File missing on disk" }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": inferImageMimeType(shop.pharmacistPhotoPath),
        "Cache-Control": publicAllowed ? "public, max-age=300" : "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const doc = await findShopDocumentById(id);
  if (!doc || !doc.filePath) {
    return NextResponse.json({ error: "Document file not found" }, { status: 404 });
  }

  const sensitive = isPrivateSensitiveDocument({
    docType: doc.docType,
    title: doc.title,
    docNumber: doc.docNumber,
  });

  const isPrivileged = await checkPrivileged(req, doc.shopId);
  const ownerShop = isPrivileged ? null : await findShopById(doc.shopId);
  const shopPublic = ownerShop ? evaluateShopVisibility(ownerShop).publiclyVisible : false;
  const publicAllowed = doc.isPublic && Boolean(doc.verifiedAt) && !sensitive && shopPublic;
  if (!isPrivileged && !publicAllowed) {
    return NextResponse.json({ error: "यह दस्तावेज़ निजी है।" }, { status: 403 });
  }

  if (storage.name === "supabase") {
    const signedUrl = await storage.createSignedUrl(doc.filePath, 120);
    if (!signedUrl) {
      return NextResponse.json({ error: "Signed URL generation failed" }, { status: 404 });
    }
    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const bytes = (await storage.read(doc.filePath)) || readPrivateDocumentFile(doc.filePath);
  if (!bytes) {
    return NextResponse.json({ error: "File missing on disk" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": doc.mimeType || "application/octet-stream",
      "Cache-Control": publicAllowed ? "public, max-age=300" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
