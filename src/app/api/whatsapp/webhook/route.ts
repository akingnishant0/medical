import { NextRequest, NextResponse } from "next/server";
import { verifyWhatsappSignature, checkRateLimit } from "@/lib/security";
import { handleIncomingWhatsappMessage } from "@/lib/whatsapp/engine";

/** Meta WhatsApp Business Cloud API webhook verification handshake. */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expected && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Webhook verification not configured" }, { status: 503 });
  }
  const verifyToken = expected || "medical-verify-token";

  if (mode === "subscribe" && token === verifyToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

/** Incoming WhatsApp message webhook (HMAC validated + rate limited). */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`wa:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const rawBytes = await req.arrayBuffer();
  const rawBody = new TextDecoder("utf-8").decode(rawBytes);
  const signature = req.headers.get("x-hub-signature-256");
  if (!verifyWhatsappSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  // Parse Meta Cloud API shape
  const entries = (payload.entry as Array<{
    changes?: Array<{
      value?: {
        messages?: Array<{
          from: string;
          type: string;
          text?: { body?: string };
          audio?: { id?: string; link?: string };
          image?: { id?: string; caption?: string };
        }>;
      };
    }>;
  }>) || [];

  const replies: Array<{ phone: string; intent: string; reply: string }> = [];
  for (const entry of entries) {
    for (const change of entry.changes || []) {
      for (const msg of change.value?.messages || []) {
        const messageType =
          msg.type === "audio" ? "audio" : msg.type === "image" ? "image" : "text";
        const res = await handleIncomingWhatsappMessage({
          from: msg.from,
          messageType,
          text: msg.text?.body,
          audioUrl: msg.audio?.link,
          imageCaption: msg.image?.caption,
        });
        replies.push({ phone: res.phone, intent: res.intent, reply: res.reply });
      }
    }
  }

  return NextResponse.json(
    { ok: true, processed: replies.length, replies },
    { headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
}
