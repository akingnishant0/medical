import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/security";
import { getAuthenticatedWholesalerSession } from "@/lib/session";
import { findWholesalerByIdRepo, setWholesalerCompliancePhotoRepo } from "@/lib/repo";
import { getPrivateStorage } from "@/lib/storage";

type Kind = "vendor" | "licence";

function parseKind(v: string): Kind | null {
  return v === "vendor" || v === "licence" ? v : null;
}

function mimeOf(key: string): string {
  const k = key.toLowerCase();
  if (k.endsWith(".png")) return "image/png";
  if (k.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function isAdmin(req: NextRequest): boolean {
  try {
    const s = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
    return Boolean(s && ["admin", "ops", "owner", "reviewer"].includes(s.role));
  } catch {
    return false;
  }
}

/**
 * Wholesaler vendor / licence photo.
 * - Admin and the wholesaler itself: always.
 * - Public: only after an admin has verified the wholesaler's compliance.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; kind: string }> }
) {
  const { id, kind: rawKind } = await context.params;
  const kind = parseKind(rawKind);
  if (!kind) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const ws = await findWholesalerByIdRepo(id);
  const key = kind === "vendor" ? ws?.compliance?.vendorPhotoPath : ws?.compliance?.licencePhotoPath;
  if (!ws || !key) return NextResponse.json({ error: "फ़ोटो नहीं मिली।" }, { status: 404 });

  let allowed = ws.compliance?.status === "verified" || isAdmin(req);
  if (!allowed) {
    const auth = await getAuthenticatedWholesalerSession(req).catch(() => null);
    allowed = Boolean(auth && auth.wholesaler.id === ws.id);
  }
  if (!allowed) return NextResponse.json({ error: "यह फ़ोटो अभी सार्वजनिक नहीं है।" }, { status: 403 });

  const storage = getPrivateStorage();
  if (storage.name === "supabase") {
    const url = await storage.createSignedUrl(key, 120);
    if (!url) return NextResponse.json({ error: "फ़ोटो नहीं मिली।" }, { status: 404 });
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
  }
  const bytes = await storage.read(key);
  if (!bytes) return NextResponse.json({ error: "फ़ोटो नहीं मिली।" }, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: { "Content-Type": mimeOf(key), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

/** The logged-in wholesaler uploads its own vendor or licence photo (JPG/PNG/WebP, max 2 MB). */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; kind: string }> }
) {
  const { id, kind: rawKind } = await context.params;
  const kind = parseKind(rawKind);
  if (!kind) return NextResponse.json({ error: "Not found" }, { status: 404 });
  let auth;
  try {
    auth = await getAuthenticatedWholesalerSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth || auth.wholesaler.id !== id) {
    return NextResponse.json({ error: "होलसेलर लॉगिन ज़रूरी है।" }, { status: 401 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (!file || !(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "कृपया फ़ोटो चुनें।" }, { status: 400 });
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return NextResponse.json({ error: "केवल JPG, PNG या WebP फ़ोटो अपलोड की जा सकती है।" }, { status: 400 });
  }
  if (file.size > 2 * 1024 * 1024) {
    return NextResponse.json({ error: "फ़ोटो 2 MB से छोटी रखें।" }, { status: 400 });
  }
  const storage = getPrivateStorage();
  const saved = await storage.save({
    namespace: `wholesaler_${id}`,
    originalFileName: file.name || `${kind}.jpg`,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  const oldKey =
    kind === "vendor" ? auth.wholesaler.compliance?.vendorPhotoPath : auth.wholesaler.compliance?.licencePhotoPath;
  try {
    await setWholesalerCompliancePhotoRepo(id, kind, saved.key);
  } catch (e) {
    await storage.remove(saved.key).catch(() => {});
    const msg = e instanceof Error ? e.message : "";
    if (/column .* does not exist/i.test(msg)) {
      return NextResponse.json(
        { error: "डेटाबेस में फ़ोटो वाले कॉलम अभी नहीं हैं। एडमिन को wholesaler-compliance.sql चलानी होगी।" },
        { status: 503 }
      );
    }
    throw e;
  }
  if (oldKey && oldKey !== saved.key) await storage.remove(oldKey).catch(() => {});
  return NextResponse.json({ ok: true, url: `/api/wholesaler/photo/${encodeURIComponent(id)}/${kind}` });
}
