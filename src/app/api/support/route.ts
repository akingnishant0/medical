import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimitDistributed,
  RATE_LIMIT_POLICIES,
  normalizeClientIp,
  normalizePhone,
  sanitizeText,
  verifySessionToken,
} from "@/lib/security";
import {
  createServiceRequestRepo,
  listServiceRequestsRepo,
  updateServiceRequestStatusRepo,
} from "@/lib/repo";

const supportSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(10).max(16),
  role: z.string().min(2).max(60).default("customer"),
  topic: z.string().min(2).max(100).default("General"),
  message: z.string().min(5).max(800),
});

const patchSchema = z.object({
  id: z.string().min(1).max(80),
  status: z.enum(["requested", "assigned", "completed", "cancelled"]),
});

function requireAdmin(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get("dy_admin_session")?.value);
  if (
    !session ||
    (session.role !== "admin" &&
      session.role !== "ops" &&
      session.role !== "owner" &&
      session.role !== "reviewer")
  ) {
    return null;
  }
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

  const all = await listServiceRequestsRepo();
  const tickets = all
    .filter((r) => r.serviceId === "support_ticket")
    .map((r) => ({
      id: r.id,
      name: r.customerName,
      phone: r.customerPhone,
      role: r.district,
      topic: r.locality,
      message: r.notes,
      status: r.status,
      createdAt: r.createdAt,
    }));

  return NextResponse.json({ count: tickets.length, tickets });
}

export async function POST(req: NextRequest) {
  const ip = normalizeClientIp(req.headers);
  const rl = await checkRateLimitDistributed(
    `support:${ip}`,
    RATE_LIMIT_POLICIES.support.limit,
    RATE_LIMIT_POLICIES.support.windowMs
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "बहुत ज़्यादा अनुरोध — कृपया थोड़ी देर बाद कोशिश करें।" },
      { status: 429 }
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "अमान्य JSON अनुरोध।" }, { status: 400 });
  }

  const parsed = supportSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "कृपया नाम, 10 अंकों का मोबाइल नंबर और कम से कम 5 अक्षर का संदेश लिखें।" },
      { status: 400 }
    );
  }

  const phone = normalizePhone(parsed.data.phone);
  if (phone.length < 10 || phone.length > 15) {
    return NextResponse.json({ error: "सही 10 अंकों का मोबाइल नंबर डालें।" }, { status: 400 });
  }

  const record = await createServiceRequestRepo({
    serviceId: "support_ticket",
    providerId: null,
    customerName: sanitizeText(parsed.data.name, 100),
    customerPhone: phone,
    district: sanitizeText(parsed.data.role, 60),
    locality: sanitizeText(parsed.data.topic, 100),
    preferredTime: "Support",
    notes: sanitizeText(parsed.data.message, 800),
  });

  return NextResponse.json(
    {
      ok: true,
      ticketId: record.id,
      messageHi: "आपकी सहायता रिक्वेस्ट एडमिन टीम को भेज दी गई है। हम जल्द आपसे संपर्क करेंगे।",
      messageEn: "Your support request has been sent to our admin team. We will contact you soon.",
    },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  let session;
  try {
    session = requireAdmin(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid ticket status" }, { status: 400 });
  }

  const ok = await updateServiceRequestStatusRepo(parsed.data.id, parsed.data.status);
  if (!ok) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
