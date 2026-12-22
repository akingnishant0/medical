import { NextRequest, NextResponse } from "next/server";
import { catalogForShop } from "@/lib/catalog/shop-fit";
import { getDataBackend } from "@/db";
import {
  findShopById,
  listCatalogItems,
  listShopStock,
  upsertShopStockRepo,
} from "@/lib/repo";
import {
  getStore,
  saveStore,
  buildShopStockBriefing,
} from "@/lib/store";
import { getAuthenticatedShopSession } from "@/lib/session";
import { hasGarbledEncoding } from "@/lib/stt";
import { matchCatalogItem, parseStockUpdate } from "@/lib/ai";
import {
  parseWholesaleOrderIntent,
  compareWholesalersForOrder,
  createConfirmedWholesaleOrders,
  type WholesaleOrderComparison,
} from "@/lib/wholesale";
import { handleIncomingWhatsappMessage } from "@/lib/whatsapp/engine";

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) {
    return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });
  }
  const session = { ...auth.session, shopId: auth.shop.id };

  const rawText = new TextDecoder("utf-8").decode(await req.arrayBuffer());
  const body = JSON.parse(rawText) as {
    action?: "briefing" | "chat" | "confirm_order" | "pick_option" | "add_catalog_item";
    text?: string;
    mode?: "single" | "split";
    comparison?: WholesaleOrderComparison;
    catalogItemId?: string;
    quantity?: number | null;
  };

  const shop = await findShopById(session.shopId);
  if (!shop || shop.status === "deleted") {
    return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  }

  const [shopStockRows, allCatalogItems] = await Promise.all([
    listShopStock(shop.id),
    listCatalogItems(),
  ]);
  // Only this shop category's catalog (medical sees medicines, kirana sees groceries).
  const catalogItems = catalogForShop(
    shop.categoryId || shop.category,
    allCatalogItems,
    shopStockRows.map((s) => s.catalogItemId)
  );
  const rawState = getStore();
  const state =
    getDataBackend() === "supabase"
      ? {
          ...rawState,
          shops: [shop],
          shopStock: shopStockRows,
          catalogItems,
        }
      : {
          ...rawState,
          catalogItems: catalogForShop(
            shop.categoryId || shop.category,
            rawState.catalogItems,
            rawState.shopStock.filter((s) => s.shopId === shop.id).map((s) => s.catalogItemId)
          ),
        };

  // 1) Stock briefing (app open or scheduled opening time)
  if (body.action === "briefing") {
    const briefing = buildShopStockBriefing(state, shop);
    return NextResponse.json(
      { ok: true, intent: "briefing", reply: briefing.summaryHi, briefing },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // 2) Add chosen catalog item directly to shop stock
  if (body.action === "add_catalog_item" && body.catalogItemId) {
    const cat = state.catalogItems.find((c) => c.id === body.catalogItemId);
    if (!cat) return NextResponse.json({ error: "Item not found" }, { status: 404 });
    const qty = body.quantity === undefined ? null : body.quantity;
    await upsertShopStockRepo({
      shopId: shop.id,
      catalogItemId: cat.id,
      quantity: qty,
      source: "voice",
    });
    return NextResponse.json(
      {
        ok: true,
        intent: "stock_added_from_catalog",
        reply: `जोड़ दिया गया: ${cat.nameHi} (${cat.sizeValue} ${cat.sizeUnit})।`,
      },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // 3) Confirm & create wholesale order(s) — ONLY on explicit shopkeeper confirmation!
  if (body.action === "confirm_order" && body.comparison && body.mode) {
    const created = createConfirmedWholesaleOrders(state, shop.id, body.mode, body.comparison);
    saveStore(state);
    const total = created.reduce((s, o) => s + o.total, 0);
    return NextResponse.json(
      {
        ok: true,
        intent: "order_confirmed",
        orders: created,
        reply: `${created.length} ऑर्डर होलसेलर डैशबोर्ड पर भेज दिए गए हैं (कुल ₹${total})। कोई ऑटो-पेमेंट नहीं किया गया है।`,
      },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // 4) Natural Hindi/Hinglish chat message
  const text = (body.text || "").normalize("NFC").trim();
  if (!text) {
    return NextResponse.json({ error: "Empty message" }, { status: 400 });
  }
  if (hasGarbledEncoding(text)) {
    return NextResponse.json(
      {
        ok: true,
        intent: "encoding_error",
        reply: "आवाज़ साफ़ (UTF-8 हिंदी) नहीं मिली भैया — कृपया दोबारा बोलकर या लिखकर भेजें।",
      },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // 4a) "मेरे पास ये सामान है" — search master catalog and let shopkeeper add (or manual add fallback)
  if (/(मेरे पास ये|मेरे पास यह|स्टॉक में जोड़ो|दुकान में जोड़|मेरे यहाँ मिलता|mere paas)/i.test(text)) {
    const query = text
      .replace(/(मेरे पास ये सामान है|मेरे पास यह सामान है|मेरे पास|स्टॉक में जोड़ो|दुकान में जोड़ो|मिलता है|है|mere paas|add karo)/gi, " ")
      .replace(/[।,:;-]+/g, " ")
      .trim();
    const { best, candidates } = matchCatalogItem(query || text, state.catalogItems);
    if (!best) {
      return NextResponse.json(
        {
          ok: true,
          intent: "catalog_not_found",
          suggestManualAdd: true,
          reply: `"${query || text}" मास्टर कैटलॉग में नहीं मिला। ऊपर 'सामान जोड़ें' फ़ॉर्म से इसे हाथ से जोड़ सकते हैं।`,
        },
        { headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }
    const opts = (candidates.length > 0 ? candidates : [best]).slice(0, 3).map((c) => ({
      catalogItemId: c.id,
      label: `${c.nameHi} (${c.sizeValue} ${c.sizeUnit}${c.brand ? ` • ${c.brand}` : ""})`,
    }));
    return NextResponse.json(
      {
        ok: true,
        intent: "catalog_pick_to_add",
        catalogOptions: opts,
        reply: "मास्टर कैटलॉग में ये सामान मिले — जिसे आपकी दुकान में जोड़ना हो, उस पर टैप करें (या न मिले तो हाथ से जोड़ें):",
      },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // 4b) Wholesale ordering & rate comparison ("चीनी 50 किलो और फ़ॉर्च्यून तेल 2 टिन मँगा दो")
  if (/(मँगा दो|मंगा दो|मंगवा दो|ऑर्डर कर|ऑर्डर भेज|manga do|mangwa do|order kar|order karo|तुलना|सस्ता होलसेलर)/i.test(text)) {
    const parsedItems = parseWholesaleOrderIntent(text, state.catalogItems);
    const ambiguous = parsedItems.filter((p) => p.ambiguous && p.options.length >= 2);
    if (ambiguous.length > 0) {
      return NextResponse.json(
        {
          ok: true,
          intent: "order_disambiguation",
          ambiguousItems: ambiguous,
          resolvedSoFar: parsedItems.filter((p) => p.catalogItemId).map((p) => ({
            catalogItemId: p.catalogItemId!,
            quantity: p.quantity,
            nameHi: p.nameHi,
          })),
          reply: `"${ambiguous[0].raw}" के लिए कौन-सा पैक मँगाना है भैया? नीचे दिए विकल्पों में से चुनें:`,
        },
        { headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    const matched = parsedItems
      .filter((p) => p.catalogItemId !== null)
      .map((p) => ({ catalogItemId: p.catalogItemId!, quantity: p.quantity }));

    if (matched.length === 0) {
      return NextResponse.json(
        {
          ok: true,
          intent: "order_no_match",
          reply: "पता नहीं — ये सामान कैटलॉग में समझ नहीं आए। जैसे बोलें: \"चीनी 50 किलो और फ़ॉर्च्यून 15 लीटर टिन 2 टिन मँगा दो\"।",
        },
        { headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    const comparison = compareWholesalersForOrder(state, shop, matched);
    const parts: string[] = [];
    if (comparison.singleOption) {
      parts.push(`1 होलसेलर से कुल ₹${comparison.singleOption.total} (${comparison.singleOption.wholesalerName})`);
    }
    if (comparison.splitGroups.length > 0) {
      parts.push(`बँटा हुआ सबसे सस्ता ऑर्डर कुल ₹${comparison.splitTotal}`);
    }
    if (comparison.savingsVsSingle > 0) {
      parts.push(`₹${comparison.savingsVsSingle} की बचत!`);
    }
    if (comparison.missingItems.length > 0) {
      parts.push(`नोट: ${comparison.missingItems.map((m) => m.nameHi).join(", ")} का 2 दिन से ताज़ा रेट नहीं मिला।`);
    }

    return NextResponse.json(
      {
        ok: true,
        intent: "order_comparison",
        comparison,
        reply: `मैंने पास के होलसेलरों के ताज़ा रेट (पिछले 2 दिन) जाँचे: ${parts.join(" | ")}। आपकी हाँ के बाद ही ऑर्डर भेजा जाएगा।`,
      },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // 4c) Stock briefing query
  if (/(स्टॉक बताओ|क्या कम है|क्या खत्म|briefing|stock status)/i.test(text)) {
    const briefing = buildShopStockBriefing(state, shop);
    return NextResponse.json(
      { ok: true, intent: "briefing", reply: briefing.summaryHi, briefing },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // 4d) Reuse shared WhatsApp assistant engine for billing/khata/wholesale rate queries/stock updates
  if (/(उधार|udhar|khata|खाता|बिल|bill|वाला|रुपये|थोक रेट|सबसे सस्ता|रेट बताओ)/i.test(text)) {
    const engineRes = await handleIncomingWhatsappMessage({
      from: shop.phone,
      messageType: "text",
      text,
    });
    return NextResponse.json(
      { ok: true, intent: engineRes.intent, reply: engineRes.reply },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  // 4e) Stock update ("चीनी 5 किलो", "मैगी खत्म")
  const updates = await parseStockUpdate(text, state.catalogItems);
  if (updates.length > 0) {
    const firstAmbig = updates.find((u) => u.ambiguous && u.options.length >= 2);
    if (firstAmbig) {
      return NextResponse.json(
        {
          ok: true,
          intent: "catalog_pick_to_add",
          catalogOptions: firstAmbig.options.map((o) => ({
            catalogItemId: o.catalogItemId,
            label: o.label,
            quantity: o.quantity,
          })),
          reply: `कौन-सा वाला बता रहे हैं भैया? कृपया चुनें:`,
        },
        { headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    const updatedLabels: string[] = [];
    for (const u of updates) {
      if (!u.catalogItemId) continue;
      await upsertShopStockRepo({
        shopId: shop.id,
        catalogItemId: u.catalogItemId,
        quantity: u.newQuantity,
        source: "voice",
      });
      updatedLabels.push(
        `${u.itemName}: ${u.newQuantity === 0 ? "खत्म" : u.newQuantity === null ? "उपलब्ध" : u.newQuantity}`
      );
    }
    return NextResponse.json(
      {
        ok: true,
        intent: "stock_updated",
        reply: `अपडेट हो गया — ${updatedLabels.join(", ")}।`,
      },
      { headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      intent: "fallback",
      reply:
        "बोलें या लिखें: \"चीनी 50 किलो और फ़ॉर्च्यून 15 लीटर टिन 2 मँगा दो\", \"मेरे पास ये सामान है पारले-जी\", \"चीनी 5 किलो\", या \"स्टॉक बताओ\"।",
    },
    { headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
}
