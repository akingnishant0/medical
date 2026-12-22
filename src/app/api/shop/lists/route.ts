import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeText } from "@/lib/security";
import { getAuthenticatedShopSession } from "@/lib/session";
import { listShopPackingListsRepo, updatePackingListStatusRepo } from "@/lib/repo";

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

  const lists = await listShopPackingListsRepo(auth.shop.id);
  return NextResponse.json({ lists });
}

const updateSchema = z.object({
  listId: z.string().min(1).max(80),
  status: z.enum(["accepted", "packing", "ready", "completed", "rejected"]),
  shopNote: z.string().max(300).optional(),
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
  const session = { ...auth.session, shopId: auth.shop.id };

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "सही स्टेटस चुनें।" }, { status: 400 });
  }

  const order = await updatePackingListStatusRepo({
    listId: parsed.data.listId,
    shopId: session.shopId,
    status: parsed.data.status,
    shopNote: parsed.data.shopNote !== undefined ? sanitizeText(parsed.data.shopNote, 300) : undefined,
  });
  if (!order) {
    return NextResponse.json({ error: "लिस्ट नहीं मिली।" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, order });
}
