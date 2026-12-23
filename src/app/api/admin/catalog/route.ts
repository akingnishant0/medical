import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listCatalogItems } from "@/lib/repo";
import { getStore, saveStore, makeId } from "@/lib/store";
import { requireAdminSession } from "@/lib/security";

const createSchema = z.object({
  barcode: z.string().nullable().optional(),
  brand: z.string().default(""),
  nameHi: z.string().min(1),
  nameEn: z.string().min(1),
  category: z.string().min(1),
  sizeValue: z.number().positive(),
  sizeUnit: z.enum(["g", "kg", "ml", "l", "pcs"]),
  mrp: z.number().nonnegative(),
  isLoose: z.boolean().default(false),
  aliases: z.array(z.string()).default([]),
});

export async function GET() {
  const items = await listCatalogItems();
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const session = requireAdminSession(req.cookies.get("dy_admin_session")?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const state = getStore();

  // Merge duplicates by barcode
  if (body?.action === "merge_duplicates") {
    const byBarcode = new Map<string, typeof state.catalogItems>();
    state.catalogItems.forEach((item) => {
      if (!item.barcode) return;
      const group = byBarcode.get(item.barcode) || [];
      group.push(item);
      byBarcode.set(item.barcode, group);
    });

    let mergedCount = 0;
    const toRemove = new Set<string>();
    for (const [, group] of byBarcode) {
      if (group.length < 2) continue;
      const primary = group[0];
      for (let i = 1; i < group.length; i++) {
        const dup = group[i];
        primary.aliases = Array.from(new Set([...primary.aliases, ...dup.aliases]));
        // Re-point references
        state.shopStock.forEach((st) => {
          if (st.catalogItemId === dup.id) st.catalogItemId = primary.id;
        });
        state.fastMovers.forEach((fm) => {
          if (fm.catalogItemId === dup.id) fm.catalogItemId = primary.id;
        });
        state.wholesaleRates.forEach((wr) => {
          if (wr.catalogItemId === dup.id) wr.catalogItemId = primary.id;
        });
        toRemove.add(dup.id);
        mergedCount++;
      }
    }
    state.catalogItems = state.catalogItems.filter((c) => !toRemove.has(c.id));
    saveStore(state);
    return NextResponse.json({ ok: true, mergedCount, total: state.catalogItems.length });
  }

  // Update aliases
  if (body?.action === "update_aliases" && typeof body.id === "string" && Array.isArray(body.aliases)) {
    const item = state.catalogItems.find((c) => c.id === body.id);
    if (!item) return NextResponse.json({ error: "Item not found" }, { status: 404 });
    item.aliases = Array.from(
      new Set((body.aliases as string[]).map((a) => a.trim().toLowerCase()).filter(Boolean))
    );
    item.updatedAt = new Date().toISOString();
    saveStore(state);
    return NextResponse.json({ ok: true, item });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid catalog item", details: parsed.error.flatten() }, { status: 400 });
  }

  const now = new Date().toISOString();
  const created = {
    id: makeId("cat"),
    barcode: parsed.data.barcode || null,
    brand: parsed.data.brand,
    nameHi: parsed.data.nameHi,
    nameEn: parsed.data.nameEn,
    category: parsed.data.category,
    sizeValue: parsed.data.sizeValue,
    sizeUnit: parsed.data.sizeUnit,
    mrp: parsed.data.mrp,
    imageUrl: null,
    isLoose: parsed.data.isLoose,
    aliases: Array.from(
      new Set([
        parsed.data.nameHi.toLowerCase(),
        parsed.data.nameEn.toLowerCase(),
        ...parsed.data.aliases.map((a) => a.trim().toLowerCase()).filter(Boolean),
      ])
    ),
    createdAt: now,
    updatedAt: now,
  };
  state.catalogItems.push(created);
  saveStore(state);
  return NextResponse.json({ ok: true, item: created });
}
