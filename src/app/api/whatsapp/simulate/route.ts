import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, saveStore } from "@/lib/store";
import {
  handleIncomingWhatsappMessage,
  buildMorningCheckinMessage,
} from "@/lib/whatsapp/engine";
import { sendWhatsappMessage } from "@/lib/whatsapp/client";
import { checkRateLimit, normalizePhone, requireAdminSession } from "@/lib/security";

const simulateSchema = z.object({
  from: z.string().min(8).max(20),
  messageType: z.enum(["text", "audio", "image"]).default("text"),
  text: z.string().max(1000).optional(),
  imageOcrText: z.string().max(1500).optional(),
});

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!requireAdminSession(req.cookies.get("dy_admin_session")?.value)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const phone = req.nextUrl.searchParams.get("phone");
  const state = getStore();
  const normalized = phone ? normalizePhone(phone) : null;

  const messages = normalized
    ? state.whatsappMessages.filter((m) => normalizePhone(m.phone) === normalized)
    : state.whatsappMessages.slice(-80);

  return NextResponse.json({
    shops: state.shops
      .filter((s) => s.status !== "deleted")
      .map((s) => ({
        id: s.id,
        name: s.name,
        ownerName: s.ownerName,
        phone: s.phone,
        status: s.status,
        consentAt: s.consentAt,
        morningCheckinTime: s.morningCheckinTime,
      })),
    wholesalers: state.wholesalers.map((w) => ({
      id: w.id,
      name: w.name,
      phone: w.phone,
      area: w.area,
    })),
    messages: messages.slice(-50),
    personaPrompt: state.assistantConfig.personaPrompt,
    recentBills: normalized
      ? state.bills.filter((b) => {
          const shop = state.shops.find((s) => s.id === b.shopId);
          return shop && normalizePhone(shop.phone) === normalized;
        }).slice(-10)
      : [],
    recentKhata: normalized
      ? state.khataEntries.filter((k) => {
          const shop = state.shops.find((s) => s.id === k.shopId);
          return shop && normalizePhone(shop.phone) === normalized;
        }).slice(-10)
      : [],
    recentOrders: state.wholesaleOrders.slice(-10),
  });
}

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!requireAdminSession(req.cookies.get("dy_admin_session")?.value)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`sim:${ip}`, 90, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const rawBytes = await req.arrayBuffer();
  const rawText = new TextDecoder("utf-8").decode(rawBytes);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid UTF-8 JSON payload" },
      { status: 400, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // Trigger morning check-in helper action
  if (body.action === "morning_checkin" && typeof body.shopId === "string") {
    const state = getStore();
    const shop = state.shops.find((s) => s.id === body.shopId);
    if (!shop) {
      return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    }
    const text = buildMorningCheckinMessage(state, shop);
    await sendWhatsappMessage({ to: shop.phone, body: text });
    saveStore(state);
    return NextResponse.json(
      { ok: true, reply: text, intent: "morning_checkin" },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  const parsed = simulateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", details: parsed.error.flatten() }, { status: 400 });
  }

  const result = await handleIncomingWhatsappMessage({
    from: parsed.data.from,
    messageType: parsed.data.messageType,
    text: parsed.data.text,
    imageOcrText: parsed.data.imageOcrText,
  });

  return NextResponse.json(
    { ok: true, ...result },
    { headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
}
