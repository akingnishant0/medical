import { NextRequest, NextResponse } from "next/server";
import { getStore, buildShopStockBriefing } from "@/lib/store";
import { sendWhatsappMessage } from "@/lib/whatsapp/client";
import { safeEqualString, normalizePhone } from "@/lib/security";

function currentIstHHMM(now: Date = new Date()): string {
  const istMinutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  const hh = Math.floor(istMinutes / 60);
  const mm = istMinutes % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

const WINDOW_24H_MS = 24 * 60 * 60 * 1000;

/**
 * Scheduled morning stock briefing sender over WhatsApp.
 * Works even when the shopkeeper's browser/app is closed.
 *
 * WhatsApp Business Cloud API 24-hour rule:
 * - If the shopkeeper sent an inbound message within the last 24h -> free-form text allowed.
 * - Otherwise -> ONLY a Meta-approved template message may be sent.
 * Protected strictly by CRON_SECRET from .env.
 */
export async function POST(req: NextRequest) {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET सर्वर .env में सेट नहीं है।" },
      { status: 503 }
    );
  }
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token || !safeEqualString(token, configuredSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const force = req.nextUrl.searchParams.get("force") === "true";
  const onlyShopId = req.nextUrl.searchParams.get("shopId");
  const nowHHMM = req.nextUrl.searchParams.get("time") || currentIstHHMM();
  const approvedTemplateName = process.env.WHATSAPP_MORNING_TEMPLATE_NAME?.trim() || "morning_stock_briefing";

  const state = getStore();
  const nowMs = Date.now();
  const targets = state.shops.filter(
    (s) =>
      s.status === "active" &&
      s.consentAt !== null &&
      (!onlyShopId || s.id === onlyShopId) &&
      (force || s.morningCheckinTime === nowHHMM)
  );

  const sent: Array<{ shopId: string; phone: string; mode: "text" | "template"; summary: string }> = [];
  for (const shop of targets) {
    const briefing = buildShopStockBriefing(state, shop);
    const normPhone = normalizePhone(shop.phone);
    const hasRecentInbound = state.whatsappMessages.some(
      (m) =>
        m.direction === "inbound" &&
        normalizePhone(m.phone) === normPhone &&
        nowMs - new Date(m.createdAt).getTime() <= WINDOW_24H_MS
    );

    if (hasRecentInbound) {
      await sendWhatsappMessage({ to: shop.phone, body: briefing.summaryHi, messageType: "text" });
      sent.push({ shopId: shop.id, phone: shop.phone, mode: "text", summary: briefing.summaryHi });
    } else {
      await sendWhatsappMessage({
        to: shop.phone,
        body: briefing.summaryHi,
        messageType: "template",
        template: {
          name: approvedTemplateName,
          languageCode: "hi",
          parameters: [
            shop.ownerName.split(" ")[0] || "भैया",
            String(briefing.outOfStock.length),
            String(briefing.lowStock.length),
            briefing.openingTime,
          ],
        },
        metadata: { reason: "outside_24h_whatsapp_window" },
      });
      sent.push({ shopId: shop.id, phone: shop.phone, mode: "template", summary: briefing.summaryHi });
    }
  }

  return NextResponse.json(
    { ok: true, timeIst: nowHHMM, sentCount: sent.length, sent },
    { headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
}
