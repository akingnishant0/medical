import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore, saveStore, makeId, getFreshWholesaleRates } from "@/lib/store";
import { getAuthenticatedWholesalerSession } from "@/lib/session";
import {
  listCatalogItems,
  listShops,
  updateWholesalerComplianceRepo,
  updateWholesalerDeliveryRepo,
  updateWholesalerLocationRepo,
  updateWholesalerUiThemeRepo,
} from "@/lib/repo";
import { SHOP_THEME_IDS, normalizeTemplateId } from "@/lib/shop-themes";
import {
  emptyWholesalerCompliance,
  missingComplianceItems,
  normaliseComplianceInput,
  wholesalerDealsInMedicine,
} from "@/lib/wholesaler-compliance";
import { parseCsvRecords } from "@/lib/csv";
import { matchCatalogItem } from "@/lib/ai";

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedWholesalerSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "होलसेलर लॉगिन ज़रूरी है।" }, { status: 401 });
  }
  const state = getStore();
  // The wholesaler record comes from the repo (Supabase or JSON), never only from the
  // file store: on Supabase the file store has no wholesalers, which used to return 404
  // and made the page fall back to an old phone + PIN form.
  const w = auth.wholesaler;
  const ws = {
    id: w.id,
    name: w.name,
    area: w.area,
    phone: w.phone,
    categories: w.categories || ["Kirana"],
    minOrder: w.minOrder ?? 0,
    delivers: w.delivers ?? true,
    publicShopUrl: `/w/${w.id}`,
    uiTheme: normalizeTemplateId(w.uiTheme, "wholesaler"),
    qrUrl: `/api/wholesaler/qr`,
  };

  const [allCatalog, allShops] = await Promise.all([
    listCatalogItems().catch(() => state.catalogItems),
    listShops().catch(() => state.shops),
  ]);

  const freshIds = new Set(getFreshWholesaleRates(state).map((r) => r.id));

  // Privacy: ONLY return orders & rates belonging to THIS wholesaler (never other shops' private stock/khata/sales)
  const orders = state.wholesaleOrders
    .filter((o) => o.wholesalerId === ws.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((o) => {
      const shop = allShops.find((s) => s.id === o.shopId);
      return {
        ...o,
        shopName: shop?.name || o.shopId,
        shopArea: shop?.area || "",
        shopPhone: shop?.phone || "",
      };
    });

  const rates = state.wholesaleRates
    .filter((r) => r.wholesalerId === ws.id)
    .sort((a, b) => b.validOn.localeCompare(a.validOn) || b.createdAt.localeCompare(a.createdAt))
    .map((r) => {
      const cat = allCatalog.find((c) => c.id === r.catalogItemId);
      return {
        ...r,
        itemName: cat?.nameHi || r.catalogItemId,
        isFresh: freshIds.has(r.id),
      };
    });

  const catalog = allCatalog.map((c) => ({
    id: c.id,
    nameHi: c.nameHi,
    nameEn: c.nameEn,
    sizeValue: c.sizeValue,
    sizeUnit: c.sizeUnit,
    barcode: c.barcode,
  }));

  const nearbyShops = allShops
    .filter((s) => s.status !== "deleted" && s.status !== "unclaimed")
    .slice(0, 12)
    .map((s) => ({
      id: s.id,
      slug: s.slug || s.id,
      name: s.name,
      category: s.category,
      area: s.area,
      address: s.address,
    }));

  const c = w.compliance || emptyWholesalerCompliance();
  const medicine = wholesalerDealsInMedicine(w.categories);
  const compliance = {
    ...c,
    // Photo keys stay server-side; the page gets gated file URLs instead.
    vendorPhotoPath: undefined,
    licencePhotoPath: undefined,
    hasVendorPhoto: Boolean(c.vendorPhotoPath),
    hasLicencePhoto: Boolean(c.licencePhotoPath),
    vendorPhotoUrl: c.vendorPhotoPath ? `/api/wholesaler/photo/${encodeURIComponent(w.id)}/vendor` : null,
    licencePhotoUrl: c.licencePhotoPath ? `/api/wholesaler/photo/${encodeURIComponent(w.id)}/licence` : null,
    medicine,
    missing: missingComplianceItems(c, medicine),
  };

  return NextResponse.json(
    { wholesaler: ws, orders, rates, catalog, nearbyShops, compliance },
    { headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
}

const decideOrderSchema = z.object({
  action: z.literal("decide_order"),
  orderId: z.string(),
  decision: z.enum(["accepted", "rejected", "delivered"]),
  reason: z.string().max(200).optional(),
});

const updateLocationSchema = z.object({
  action: z.literal("update_location"),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  area: z.string().min(2).max(100).optional(),
  categories: z.array(z.string().min(1).max(80)).max(10).optional(),
});

const updateDeliverySchema = z.object({
  action: z.literal("update_delivery"),
  delivers: z.boolean(),
});

const updateUiThemeSchema = z.object({
  action: z.literal("update_ui_theme"),
  uiTheme: z.enum(SHOP_THEME_IDS),
});

const optText = (max: number) => z.string().max(max).nullable().optional();
const saveComplianceSchema = z.object({
  action: z.literal("save_compliance"),
  drugLicense20b: optText(60),
  drugLicense21b: optText(60),
  drugLicenseValidTill: optText(10),
  gstin: optText(20),
  licenceHolderName: optText(120),
  pharmacistName: optText(120),
  pharmacistRegNo: optText(60),
  address: optText(300),
  pincode: optText(10),
});

const upsertRateSchema = z.object({
  action: z.literal("upsert_rate"),
  catalogItemId: z.string(),
  packSize: z.string().min(1).max(60),
  rate: z.number().positive(),
  validOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedWholesalerSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "होलसेलर लॉगिन ज़रूरी है।" }, { status: 401 });
  }
  const session = { ...auth.session, wholesalerId: auth.wholesaler.id };

  const rawText = new TextDecoder("utf-8").decode(await req.arrayBuffer());
  const body = JSON.parse(rawText) as Record<string, unknown>;

  // 0a) Drug licence / GSTIN / licence holder (goes to the admin queue; never self-verified).
  if (body.action === "save_compliance") {
    const parsed = saveComplianceSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "फ़ॉर्म की जानकारी सही नहीं है।" }, { status: 400 });
    const norm = normaliseComplianceInput(parsed.data, {
      medicine: wholesalerDealsInMedicine(auth.wholesaler.categories),
    });
    if (!norm.ok) return NextResponse.json({ error: norm.error }, { status: 400 });
    try {
      await updateWholesalerComplianceRepo(auth.wholesaler.id, norm.value);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (/column .* does not exist/i.test(msg)) {
        return NextResponse.json(
          { error: "डेटाबेस में लाइसेंस वाले कॉलम अभी नहीं हैं। एडमिन को wholesaler-compliance.sql चलानी होगी।" },
          { status: 503 }
        );
      }
      throw e;
    }
    return NextResponse.json({ ok: true });
  }

  // 0) Save the firm's GPS pin (map and directions use it) and its categories.
  if (body.action === "update_location") {
    const parsed = updateLocationSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "सही लोकेशन नहीं मिली।" }, { status: 400 });
    await updateWholesalerLocationRepo(auth.wholesaler.id, parsed.data);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "update_delivery") {
    const parsed = updateDeliverySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "सही विकल्प चुनें।" }, { status: 400 });
    await updateWholesalerDeliveryRepo(auth.wholesaler.id, parsed.data.delivers);
    return NextResponse.json({ ok: true, delivers: parsed.data.delivers });
  }

  if (body.action === "update_ui_theme") {
    const parsed = updateUiThemeSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "सही डिज़ाइन चुनें।" }, { status: 400 });
    const saved = await updateWholesalerUiThemeRepo(auth.wholesaler.id, parsed.data.uiTheme);
    if (!saved) {
      return NextResponse.json(
        { error: "डिज़ाइन अभी सेव नहीं हो सकता। Supabase में wholesaler_ui_theme_10 वाली SQL फ़ाइल चलानी है।" },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: true, uiTheme: parsed.data.uiTheme });
  }

  const state = getStore();
  const wsId = session.wholesalerId!;

  // 1) Accept / Reject / Deliver incoming order
  if (body.action === "decide_order") {
    const parsed = decideOrderSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid decision" }, { status: 400 });

    const order = state.wholesaleOrders.find(
      (o) => o.id === parsed.data.orderId && o.wholesalerId === wsId
    );
    if (!order) {
      return NextResponse.json({ error: "ऑर्डर नहीं मिला।" }, { status: 404 });
    }
    order.status = parsed.data.decision;
    if (parsed.data.decision === "rejected") {
      order.rejectionReason = parsed.data.reason || "होलसेलर ने मना किया";
    }
    saveStore(state);
    return NextResponse.json({ ok: true, order });
  }

  // 2) Add / update single rate via form
  if (body.action === "upsert_rate") {
    const parsed = upsertRateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid rate" }, { status: 400 });
    const today = parsed.data.validOn || new Date().toISOString().slice(0, 10);
    const existing = state.wholesaleRates.find(
      (r) =>
        r.wholesalerId === wsId &&
        r.catalogItemId === parsed.data.catalogItemId &&
        r.packSize === parsed.data.packSize
    );
    if (existing) {
      existing.rate = parsed.data.rate;
      existing.validOn = today;
      existing.approved = true;
      existing.source = "admin";
      saveStore(state);
      return NextResponse.json({ ok: true, rate: existing });
    }
    const created = {
      id: makeId("wr"),
      wholesalerId: wsId,
      catalogItemId: parsed.data.catalogItemId,
      packSize: parsed.data.packSize,
      rate: parsed.data.rate,
      validOn: today,
      source: "admin" as const,
      approved: true,
      createdAt: new Date().toISOString(),
    };
    state.wholesaleRates.push(created);
    saveStore(state);
    return NextResponse.json({ ok: true, rate: created });
  }

  // 3) Bulk CSV rate upload (columns: barcode or item_name, pack_size, rate, valid_on?)
  if (body.action === "import_rates_csv" && typeof body.csvText === "string") {
    const rows = parseCsvRecords(body.csvText);
    if (rows.length < 2) {
      return NextResponse.json({ error: "CSV खाली है या हेडर के बाद कोई पंक्ति नहीं है।" }, { status: 400 });
    }
    const header = rows[0].map((h) => h.toLowerCase().trim());
    const idx = (name: string) => header.indexOf(name);
    const rateIdx = idx("rate");
    if (rateIdx === -1) {
      return NextResponse.json({ error: "CSV में 'rate' कॉलम ज़रूरी है।" }, { status: 400 });
    }
    const today = new Date().toISOString().slice(0, 10);
    let added = 0;
    let updated = 0;
    const skipped: string[] = [];

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const rateVal = Number.parseFloat(r[rateIdx] || "");
      if (!Number.isFinite(rateVal) || rateVal <= 0) {
        skipped.push(`Line ${i + 1}: invalid rate`);
        continue;
      }
      const barcode = idx("barcode") >= 0 ? r[idx("barcode")]?.trim() : "";
      const name = (idx("item_name") >= 0 ? r[idx("item_name")] : idx("name") >= 0 ? r[idx("name")] : "")?.trim();
      const cat =
        (barcode ? state.catalogItems.find((c) => c.barcode === barcode) : undefined) ||
        (name ? matchCatalogItem(name, state.catalogItems).best : null);

      if (!cat) {
        skipped.push(`Line ${i + 1}: item not matched (${barcode || name})`);
        continue;
      }
      const packSize = (idx("pack_size") >= 0 ? r[idx("pack_size")]?.trim() : "") || `${cat.sizeValue} ${cat.sizeUnit}`;
      const validOn = (idx("valid_on") >= 0 ? r[idx("valid_on")]?.trim() : "") || today;

      const existing = state.wholesaleRates.find(
        (x) => x.wholesalerId === wsId && x.catalogItemId === cat.id && x.packSize === packSize
      );
      if (existing) {
        existing.rate = rateVal;
        existing.validOn = validOn;
        existing.approved = true;
        updated++;
      } else {
        state.wholesaleRates.push({
          id: makeId("wr"),
          wholesalerId: wsId,
          catalogItemId: cat.id,
          packSize,
          rate: rateVal,
          validOn,
          source: "admin",
          approved: true,
          createdAt: new Date().toISOString(),
        });
        added++;
      }
    }

    saveStore(state);
    return NextResponse.json({ ok: true, added, updated, skipped });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
