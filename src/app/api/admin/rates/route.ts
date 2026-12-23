import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, saveStore, makeId } from "@/lib/store";
import { requireAdminSession } from "@/lib/security";

const addRateSchema = z.object({
  wholesalerId: z.string(),
  catalogItemId: z.string(),
  packSize: z.string().min(1),
  rate: z.number().positive(),
  validOn: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const session = requireAdminSession(req.cookies.get("dy_admin_session")?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: Record<string, any>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const state = getStore();

  if (body?.action === "toggle_approve" && typeof body.rateId === "string") {
    const r = state.wholesaleRates.find((x) => x.id === body.rateId);
    if (!r) return NextResponse.json({ error: "Rate not found" }, { status: 404 });
    r.approved = !r.approved;
    saveStore(state);
    return NextResponse.json({ ok: true, rate: r });
  }

  if (body?.action === "update_order_status" && typeof body.orderId === "string") {
    const o = state.wholesaleOrders.find((x) => x.id === body.orderId);
    if (!o) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    if (["sent", "accepted", "delivered"].includes(body.status)) {
      o.status = body.status;
      saveStore(state);
    }
    return NextResponse.json({ ok: true, order: o });
  }

  const parsed = addRateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid rate input" }, { status: 400 });
  }

  const created = {
    id: makeId("wr"),
    wholesalerId: parsed.data.wholesalerId,
    catalogItemId: parsed.data.catalogItemId,
    packSize: parsed.data.packSize,
    rate: parsed.data.rate,
    validOn: parsed.data.validOn || new Date().toISOString().slice(0, 10),
    source: "admin" as const,
    approved: true,
    createdAt: new Date().toISOString(),
  };
  state.wholesaleRates.push(created);
  saveStore(state);
  return NextResponse.json({ ok: true, rate: created });
}
