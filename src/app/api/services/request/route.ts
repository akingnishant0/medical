import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, normalizePhone, sanitizeText, verifySessionToken } from "@/lib/security";
import { createServiceRequestRepo, listServiceRequestsRepo } from "@/lib/repo";

const requestSchema = z.object({
  serviceId: z.string().min(1).max(60),
  providerId: z.string().max(60).optional(),
  customerName: z.string().min(2).max(100),
  customerPhone: z.string().min(10).max(16),
  district: z.string().min(2).max(80),
  locality: z.string().min(2).max(120),
  preferredTime: z.string().max(60).optional(),
  notes: z.string().max(400).optional(),
});

function requireAdmin(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  if (!session || (session.role !== "admin" && session.role !== "ops")) return null;
  return session;
}

export async function GET(req: NextRequest) {
  let session;
  try {
    session = requireAdmin(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const requests = await listServiceRequestsRepo();
  return NextResponse.json({
    count: requests.length,
    requests,
  });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  const rl = checkRateLimit(`srvreq:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "बहुत ज़्यादा अनुरोध — कृपया थोड़ी देर बाद कोशिश करें।" }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "कृपया नाम, मोबाइल नंबर और पता सही भरें।" }, { status: 400 });
  }

  const phone = normalizePhone(parsed.data.customerPhone);
  if (phone.length < 10 || phone.length > 15) {
    return NextResponse.json({ error: "सही 10 अंकों का मोबाइल नंबर डालें।" }, { status: 400 });
  }

  const record = await createServiceRequestRepo({
    serviceId: sanitizeText(parsed.data.serviceId, 60),
    providerId: parsed.data.providerId ? sanitizeText(parsed.data.providerId, 60) : null,
    customerName: sanitizeText(parsed.data.customerName, 100),
    customerPhone: phone,
    district: sanitizeText(parsed.data.district, 80),
    locality: sanitizeText(parsed.data.locality, 120),
    preferredTime: sanitizeText(parsed.data.preferredTime || "आज जल्दी से जल्दी", 60),
    notes: sanitizeText(parsed.data.notes || "", 400),
  });

  return NextResponse.json(
    {
      ok: true,
      request: {
        id: record.id,
        serviceId: record.serviceId,
        district: record.district,
        locality: record.locality,
        preferredTime: record.preferredTime,
        status: record.status,
        createdAt: record.createdAt,
      },
      messageHi: "आपकी सर्विस रिक्वेस्ट दर्ज हो गई है। नज़दीकी उपलब्ध कारीगर जल्द संपर्क करेंगे।",
      messageEn: "Your service request has been submitted. A nearby provider will contact you soon.",
    },
    { status: 201 }
  );
}
