import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedShopSession } from "@/lib/session";
import { listShopInquiriesRepo, updateShopInquiryStatusRepo } from "@/lib/repo";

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

  const inquiries = await listShopInquiriesRepo(auth.shop.id);
  return NextResponse.json({ inquiries });
}

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["new", "contacted", "closed"]),
});

export async function PATCH(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "अमान्य स्टेटस।" }, { status: 400 });
  }

  const updated = await updateShopInquiryStatusRepo(auth.shop.id, parsed.data.id, parsed.data.status);
  if (!updated) {
    return NextResponse.json({ error: "पूछताछ नहीं मिली।" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, inquiry: updated });
}
