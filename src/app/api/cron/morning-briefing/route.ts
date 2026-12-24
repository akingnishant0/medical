import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { bill, whatsappMessage } from "@/db/schema";
import { listCatalogItems, listShops, listShopStock } from "@/lib/repo";
import { getStore, buildShopStockBriefing } from "@/lib/store";
import type { DatabaseState } from "@/lib/types";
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

  const now = new Date();
  const nowMs = now.getTime();
  const isSupa = getDataBackend() === "supabase";

  let stateForBriefing: DatabaseState;
  let allShops;
  let recentInboundPhones: Set<string>;

  if (isSupa) {
    const [shops, catalogItems, shopStock] = await Promise.all([
      listShops(),
      listCatalogItems(),
      listShopStock(),
    ]);
    const startToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const startYesterday = new Date(startToday.getTime() - 24 * 60 * 60 * 1000);
    const db = getDb();
    const [yesterdayBillRows, inboundRows] = await Promise.all([
      db.select().from(bill).where(gte(bill.createdAt, startYesterday)),
      db
        .select()
        .from(whatsappMessage)
        .where(
          and(
            eq(whatsappMessage.direction, "inbound"),
            gte(whatsappMessage.createdAt, new Date(nowMs - WINDOW_24H_MS))
          )
        ),
    ]);
    allShops = shops;
    recentInboundPhones = new Set(inboundRows.map((m) => normalizePhone(m.phone)));
    stateForBriefing = {
      shops,
      catalogItems,
      shopStock,
      bills: yesterdayBillRows.map((b) => ({
        id: b.id,
        shopId: b.shopId,
        total: Number(b.total),
        payment: b.payment as "cash" | "upi" | "khata",
        lines: [],
        createdAt: b.createdAt.toISOString(),
      })),
    } as unknown as DatabaseState;
  } else {
    const state = getStore();
    stateForBriefing = state;
    allShops = state.shops;
    recentInboundPhones = new Set(
      state.whatsappMessages
        .filter(
          (m) =>
            m.direction === "inbound" &&
            nowMs - new Date(m.createdAt).getTime() <= WINDOW_24H_MS
        )
        .map((m) => normalizePhone(m.phone))
    );
  }

  const targets = allShops.filter(
    (s) =>
      s.status === "active" &&
      s.consentAt !== null &&
      (!onlyShopId || s.id === onlyShopId) &&
      (force || s.morningCheckinTime === nowHHMM)
  );

  const sent: Array<{ shopId: string; phone: string; mode: "text" | "template"; summary: string }> = [];
  for (const shop of targets) {
    const briefing = buildShopStockBriefing(stateForBriefing, shop);
    const normPhone = normalizePhone(shop.phone);
    const hasRecentInbound = recentInboundPhones.has(normPhone);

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
