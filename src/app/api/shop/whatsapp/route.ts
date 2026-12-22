import { NextRequest, NextResponse } from "next/server";
import { isModuleAdminDisabledRepo } from "@/lib/repo/controls";
import { getAuthenticatedShopSession } from "@/lib/session";
import { getFeatureFlags } from "@/lib/features";
import {
  countActiveMessageOptinsRepo,
  getMaskedShopWhatsappConfigRepo,
  saveShopWhatsappConfigRepo,
  sendShopWhatsappMessageRepo,
} from "@/lib/repo/whatsapp";

export async function GET(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_WHATSAPP_API) {
    return NextResponse.json(
      { error: "WhatsApp Cloud API फ़ीचर अभी बंद है (FEATURE_WHATSAPP_API=false)।" },
      { status: 403 }
    );
  }
  const auth = await getAuthenticatedShopSession(req).catch(() => null);
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const [config, optinsCount] = await Promise.all([
    getMaskedShopWhatsappConfigRepo(auth.shop.id),
    countActiveMessageOptinsRepo(auth.shop.id),
  ]);
  return NextResponse.json({ config, optinsCount });
}

export async function POST(req: NextRequest) {
  if (!getFeatureFlags().FEATURE_WHATSAPP_API) {
    return NextResponse.json(
      { error: "WhatsApp Cloud API फ़ीचर अभी बंद है (FEATURE_WHATSAPP_API=false)।" },
      { status: 403 }
    );
  }
  const auth = await getAuthenticatedShopSession(req).catch(() => null);
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  if (await isModuleAdminDisabledRepo(auth.shop.id, "whatsapp_api")) {
    return NextResponse.json(
      { error: "इस दुकान के लिए WhatsApp API एडमिन ने बंद किया है। सपोर्ट से बात करें।" },
      { status: 403 }
    );
  }

  let body: { action?: string; phoneNumberId?: string; wabaId?: string; accessToken?: string; toPhone?: string; text?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "अमान्य अनुरोध।" }, { status: 400 });
  }

  if (body.action === "send_confirmation") {
    if (!body.toPhone || !body.text) {
      return NextResponse.json({ error: "फ़ोन और संदेश ज़रूरी हैं।" }, { status: 400 });
    }
    const res = await sendShopWhatsappMessageRepo({
      shopId: auth.shop.id,
      toPhone: body.toPhone,
      text: body.text,
    });
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, reason: res.reason, fallbackWaUrl: res.fallbackWaUrl },
        { status: res.reason === "NO_OPTIN" ? 403 : 200 }
      );
    }
    return NextResponse.json(res);
  }

  if (!body.phoneNumberId?.trim() || !body.wabaId?.trim() || !body.accessToken?.trim()) {
    return NextResponse.json(
      { error: "Phone Number ID, WABA ID और Access Token ज़रूरी हैं।" },
      { status: 400 }
    );
  }

  await saveShopWhatsappConfigRepo({
    shopId: auth.shop.id,
    phoneNumberId: body.phoneNumberId,
    wabaId: body.wabaId,
    accessToken: body.accessToken,
  });

  return NextResponse.json({
    ok: true,
    config: await getMaskedShopWhatsappConfigRepo(auth.shop.id),
  });
}
