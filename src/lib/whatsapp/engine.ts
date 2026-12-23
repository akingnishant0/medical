import {
  getStore,
  saveStore,
  makeId,
  upsertShopStock,
  createBillAndDecrementStock,
  getFreshWholesaleRates,
} from "../store";
import {
  parseStockUpdate,
  parseBillMessage,
  parseWholesaleRates,
  generateAssistantReply,
  matchCatalogItem,
  resolveWholesaleRateQuery,
} from "../ai";
import { transcribeVoiceNote, hasGarbledEncoding } from "../stt";
import { sendWhatsappMessage, logInboundWhatsappMessage } from "./client";
import { normalizePhone } from "../security";
import type { ConversationState, DatabaseState, Shop, Wholesaler } from "../types";

export interface IncomingWhatsappEvent {
  from: string;
  messageType: "text" | "audio" | "image";
  text?: string;
  audioUrl?: string;
  imageCaption?: string;
  imageOcrText?: string;
}

export interface AssistantTurnResult {
  reply: string;
  intent: string;
  phone: string;
  transcript?: string;
  extraSentMessages?: Array<{ to: string; body: string }>;
}

function getOrCreateState(
  state: DatabaseState,
  phone: string,
  role: ConversationState["role"],
  entityId: string | null
): ConversationState {
  let cs = state.conversationStates.find((c) => c.phone === phone);
  if (!cs) {
    cs = {
      phone,
      role,
      entityId,
      step: "idle",
      pendingPayload: null,
      updatedAt: new Date().toISOString(),
    };
    state.conversationStates.push(cs);
  }
  cs.role = role;
  cs.entityId = entityId;
  cs.updatedAt = new Date().toISOString();
  return cs;
}

export function buildMorningCheckinMessage(state: DatabaseState, shop: Shop): string {
  const movers = state.fastMovers
    .filter((f) => f.shopId === shop.id)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 8)
    .map((f) => state.catalogItems.find((c) => c.id === f.catalogItemId)?.nameHi)
    .filter(Boolean) as string[];

  const itemList = movers.length > 0 ? movers.join(", ") : "मैगी, तेल, आटा, दूध";
  const firstName = shop.ownerName.split(" ")[0];

  // Include cheapest today wholesale tip (only fresh rates <=2 days)
  const freshRates = getFreshWholesaleRates(state);
  const oilItem = state.catalogItems.find((c) => c.barcode === "8906007281151");
  const cheapestOil = oilItem
    ? freshRates.find((r) => r.catalogItemId === oilItem.id)
    : undefined;
  const ws = cheapestOil
    ? state.wholesalers.find((w) => w.id === cheapestOil.wholesalerId)
    : undefined;

  const tip =
    cheapestOil && ws
      ? `\nटिप: आज फॉर्च्यून 15L टिन सबसे सस्ता ${ws.name} पर ₹${cheapestOil.rate} है (${cheapestOil.validOn} का रेट)।`
      : "";

  return `सुप्रभात ${firstName} भैया! आज की छोटी चेक-इन: ${itemList} — इनमें से क्या खत्म या नया आया? बस बोलकर भेज दीजिए।${tip}`;
}

export async function handleIncomingWhatsappMessage(
  event: IncomingWhatsappEvent
): Promise<AssistantTurnResult> {
  const phone = normalizePhone(event.from);
  const state = getStore();
  let transcript: string | undefined;

  let text = (event.text || "").trim();
  if (event.messageType === "audio") {
    const stt = await transcribeVoiceNote({
      audioUrl: event.audioUrl,
      mockTranscript: event.text,
      languageHint: "hi-IN",
    });
    text = stt.transcript;
    transcript = stt.transcript;
  } else if (event.messageType === "image") {
    text = event.imageOcrText || event.imageCaption || "";
  }

  if (hasGarbledEncoding(text)) {
    const msg =
      "आपका हिंदी वॉइस नोट / टेक्स्ट सही से (UTF-8 में) नहीं मिला — कृपया दोबारा बोलकर या साफ़ हिंदी में भेजें भैया।";
    await sendWhatsappMessage({ to: phone, body: msg });
    return { reply: msg, intent: "encoding_error", phone, transcript };
  }

  logInboundWhatsappMessage(phone, text || `[${event.messageType}]`, event.messageType, {
    transcript,
  });

  const shop = state.shops.find((s) => normalizePhone(s.phone) === phone && s.status !== "deleted");
  const wholesaler = state.wholesalers.find((w) => normalizePhone(w.phone) === phone);
  const extraSentMessages: Array<{ to: string; body: string }> = [];

  if (!shop && !wholesaler) {
    const msg =
      "नमस्ते! आप अभी मेडिकल से जुड़े नहीं हैं। जुड़ने के लिए हमारे फ़ील्ड एजेंट से संपर्क करें या अपने इलाके का नाम बताएं।";
    await sendWhatsappMessage({ to: phone, body: msg });
    return { reply: msg, intent: "unknown_user", phone, transcript };
  }

  const cs = getOrCreateState(
    state,
    phone,
    shop ? "shopkeeper" : "wholesaler",
    shop ? shop.id : wholesaler!.id
  );

  // --- DPDP Act: Delete My Data flow ---
  if (/(मेरा डेटा हटाओ|delete my data|डेटा डिलीट)/i.test(text)) {
    cs.step = "awaiting_delete_confirm";
    saveStore(state);
    const msg =
      "क्या आप पक्का अपना डेटा (स्टॉक/बिल/खाता/संपर्क जानकारी) हटाना चाहते हैं? पुष्टि के लिए 'हाँ हटाओ' लिखें।";
    await sendWhatsappMessage({ to: phone, body: msg });
    return { reply: msg, intent: "delete_confirm_prompt", phone, transcript };
  }

  if (cs.step === "awaiting_delete_confirm") {
    if (/(हाँ हटाओ|हां हटाओ|yes delete|confirm delete)/i.test(text)) {
      if (shop) {
        shop.status = "deleted";
        shop.consentAt = null;
        state.shopStock = state.shopStock.filter((s) => s.shopId !== shop.id);
        state.bills = state.bills.filter((b) => b.shopId !== shop.id);
        state.khataEntries = state.khataEntries.filter((k) => k.shopId !== shop.id);
      } else if (wholesaler) {
        wholesaler.consentAt = null;
        state.wholesaleRates = state.wholesaleRates.filter((r) => r.wholesalerId !== wholesaler.id);
      }
      state.deletionRequests.push({
        id: makeId("del"),
        userType: shop ? "shopkeeper" : "wholesaler",
        identifier: phone,
        status: "completed",
        createdAt: new Date().toISOString(),
      });
      cs.step = "idle";
      cs.pendingPayload = null;
      saveStore(state);
      const msg = "आपका डेटा DPDP नियम के अनुसार हटा दिया गया है। धन्यवाद।";
      await sendWhatsappMessage({ to: phone, body: msg });
      return { reply: msg, intent: "data_deleted", phone, transcript };
    }
    cs.step = "idle";
    saveStore(state);
    const msg = "ठीक है, आपका डेटा सुरक्षित है — कुछ भी नहीं हटाया गया।";
    await sendWhatsappMessage({ to: phone, body: msg });
    return { reply: msg, intent: "delete_cancelled", phone, transcript };
  }

  // ===================== WHOLESALER FLOW =====================
  if (wholesaler) {
    return handleWholesalerMessage(state, wholesaler, cs, text, event.messageType, transcript);
  }

  // ===================== SHOPKEEPER FLOW =====================
  return handleShopkeeperMessage(state, shop!, cs, text, transcript, extraSentMessages);
}

async function handleWholesalerMessage(
  state: DatabaseState,
  wholesaler: Wholesaler,
  cs: ConversationState,
  text: string,
  messageType: "text" | "audio" | "image",
  transcript?: string
): Promise<AssistantTurnResult> {
  // Confirm pending rate publish
  if (cs.step === "awaiting_rate_confirm" && cs.pendingPayload) {
    if (/(हाँ|हां|ok|ठीक|confirm|सही|पक्का|yes|publish)/i.test(text)) {
      const pending = (cs.pendingPayload.rates as Array<{
        catalogItemId: string;
        itemName: string;
        packSize: string;
        rate: number;
      }>) || [];
      const today = new Date().toISOString().slice(0, 10);
      const source = (cs.pendingPayload.source as "voice" | "photo" | "admin") || "voice";
      for (const r of pending) {
        state.wholesaleRates.push({
          id: makeId("wr"),
          wholesalerId: wholesaler.id,
          catalogItemId: r.catalogItemId,
          packSize: r.packSize,
          rate: r.rate,
          validOn: today,
          source,
          approved: true,
          createdAt: new Date().toISOString(),
        });
      }
      cs.step = "idle";
      cs.pendingPayload = null;
      saveStore(state);
      const msg = `${pending.length} रेट प्रकाशित हो गए (${today})। धन्यवाद ${wholesaler.name}!`;
      await sendWhatsappMessage({ to: wholesaler.phone, body: msg });
      return { reply: msg, intent: "wholesaler_rates_published", phone: wholesaler.phone, transcript };
    }
    if (/(नहीं|गलत|cancel|रद्द|no)/i.test(text)) {
      cs.step = "idle";
      cs.pendingPayload = null;
      saveStore(state);
      const msg = "ठीक है, रेट प्रकाशित नहीं किए गए। सही रेट दोबारा भेज दें।";
      await sendWhatsappMessage({ to: wholesaler.phone, body: msg });
      return { reply: msg, intent: "wholesaler_rates_cancelled", phone: wholesaler.phone, transcript };
    }
  }

  // Parse incoming rate list (voice / text / photo)
  const parsedRates = await parseWholesaleRates(text, state.catalogItems);
  if (parsedRates.length === 0) {
    const msg =
      "आज के रेट लिखें या वॉइस नोट/फोटो भेजें। उदाहरण: \"फॉर्च्यून 15 लीटर टिन 1980, मैगी पेटी 1110, चीनी बोरी 2020\"";
    await sendWhatsappMessage({ to: wholesaler.phone, body: msg });
    return { reply: msg, intent: "wholesaler_rate_help", phone: wholesaler.phone, transcript };
  }

  cs.step = "awaiting_rate_confirm";
  cs.pendingPayload = {
    source: messageType === "image" ? "photo" : "voice",
    rates: parsedRates,
  };
  saveStore(state);

  const summary = parsedRates
    .map((r, i) => `${i + 1}) ${r.itemName} (${r.packSize}): ₹${r.rate}`)
    .join("\n");
  const msg = `कृपया रेट की पुष्टि करें (प्रकाशित करने के लिए 'हाँ' लिखें):\n${summary}`;
  await sendWhatsappMessage({ to: wholesaler.phone, body: msg });
  return { reply: msg, intent: "wholesaler_rate_preview", phone: wholesaler.phone, transcript };
}

async function handleShopkeeperMessage(
  state: DatabaseState,
  shop: Shop,
  cs: ConversationState,
  text: string,
  transcript: string | undefined,
  extraSentMessages: Array<{ to: string; body: string }>
): Promise<AssistantTurnResult> {
  // 1) Onboarding consent step
  if (!shop.consentAt || cs.step === "awaiting_consent") {
    if (/(हाँ|हां|agree|ok|सहमति|yes|मंजूर|ठीक)/i.test(text)) {
      shop.consentAt = new Date().toISOString();
      shop.onboardingChecklist.consent = true;
      cs.step = "awaiting_fast_movers";
      saveStore(state);
      const msg =
        "बहुत धन्यवाद भैया! अब बताएं आपकी दुकान में सबसे ज़्यादा क्या बिकता है (जैसे: मैगी, तेल, आटा, दूध, बिस्किट)?";
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "consent_accepted", phone: shop.phone, transcript };
    }
    cs.step = "awaiting_consent";
    saveStore(state);
    const msg = `नमस्ते ${shop.ownerName} जी! मैं MediList का सहायक हूँ। क्या आप सहमति देते हैं कि हम WhatsApp से आपका स्टॉक अपडेट लेकर पास के ग्राहकों को उपलब्धता दिखा सकें? (आपका हिसाब-किताब बिल्कुल निजी रहेगा। 'हाँ' लिखकर सहमति दें।)`;
    await sendWhatsappMessage({ to: shop.phone, body: msg });
    return { reply: msg, intent: "consent_prompt", phone: shop.phone, transcript };
  }

  // 2) Onboarding fast movers setup
  if (cs.step === "awaiting_fast_movers") {
    const tokens = text.split(/[,।\n]| और /).map((s) => s.trim()).filter(Boolean);
    const matchedIds: string[] = [];
    for (const tok of tokens) {
      const { best } = matchCatalogItem(tok, state.catalogItems);
      if (best && !matchedIds.includes(best.id)) matchedIds.push(best.id);
    }
    if (matchedIds.length > 0) {
      state.fastMovers = state.fastMovers.filter((f) => f.shopId !== shop.id);
      matchedIds.forEach((cid, i) => {
        state.fastMovers.push({ id: makeId("fm"), shopId: shop.id, catalogItemId: cid, rank: i + 1 });
      });
      shop.onboardingChecklist.fastMovers = true;
      shop.status = "active";
      cs.step = "idle";
      saveStore(state);
      const names = matchedIds
        .map((id) => state.catalogItems.find((c) => c.id === id)?.nameHi)
        .filter(Boolean)
        .join(", ");
      const msg = await generateAssistantReply({
        personaPrompt: state.assistantConfig.personaPrompt,
        tone: "friendly",
        ownerName: shop.ownerName,
        coreMessage: `बढ़िया! रोज़ सुबह सिर्फ़ इन चीज़ों के बारे में पूछूँगा: ${names}।`,
      });
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "fast_movers_saved", phone: shop.phone, transcript };
    }
  }

  // 3) Pending disambiguation confirmation (user replies 1, 2, or 3)
  if (cs.step === "awaiting_disambiguation" && cs.pendingPayload) {
    const options = (cs.pendingPayload.options as Array<{
      catalogItemId: string;
      label: string;
      quantity: number | null;
    }>) || [];
    const pickMatch = text.match(/^[1-3]|एक|दो|तीन/);
    const idxMap: Record<string, number> = { "1": 0, एक: 0, "2": 1, दो: 1, "3": 2, तीन: 2 };
    const chosenIdx = pickMatch ? idxMap[pickMatch[0]] : -1;
    if (chosenIdx >= 0 && options[chosenIdx]) {
      const opt = options[chosenIdx];
      upsertShopStock(state, shop.id, opt.catalogItemId, opt.quantity, "voice");
      shop.updatedAt = new Date().toISOString();
      shop.onboardingChecklist.firstStockUpdate = true;
      cs.step = "idle";
      cs.pendingPayload = null;
      saveStore(state);
      const qtyText = opt.quantity === 0 ? "खत्म" : opt.quantity === null ? "उपलब्ध" : `${opt.quantity} अपडेट`;
      const msg = await generateAssistantReply({
        personaPrompt: state.assistantConfig.personaPrompt,
        tone: "friendly",
        ownerName: shop.ownerName,
        coreMessage: `अपडेट हो गया: ${opt.label} → ${qtyText}।`,
      });
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "disambiguation_resolved", phone: shop.phone, transcript };
    }
  }

  // 3b) Pending wholesale rate disambiguation (user replies 1, 2, or 3)
  if (cs.step === "awaiting_rate_disambiguation" && cs.pendingPayload) {
    const options = (cs.pendingPayload.options as Array<{ catalogItemId: string; label: string }>) || [];
    const pickMatch = text.match(/^[1-3]|एक|दो|तीन/);
    const idxMap: Record<string, number> = { "1": 0, एक: 0, "2": 1, दो: 1, "3": 2, तीन: 2 };
    const chosenIdx = pickMatch ? idxMap[pickMatch[0]] : -1;
    if (chosenIdx >= 0 && options[chosenIdx]) {
      const opt = options[chosenIdx];
      cs.step = "idle";
      cs.pendingPayload = null;
      saveStore(state);
      const itemRates = getFreshWholesaleRates(state, opt.catalogItemId);
      if (itemRates.length === 0) {
        const msg = `पता नहीं — ${opt.label} का ताज़ा थोक रेट (पिछले 2 दिन का) अभी उपलब्ध नहीं है।`;
        await sendWhatsappMessage({ to: shop.phone, body: msg });
        return { reply: msg, intent: "wholesale_rate_missing", phone: shop.phone, transcript };
      }
      const cheapest = itemRates[0];
      const ws = state.wholesalers.find((w) => w.id === cheapest.wholesalerId);
      const msg = `आज ${opt.label} (${cheapest.packSize}) सबसे सस्ता ${ws?.name || "पता नहीं"} पर ₹${cheapest.rate} है (${cheapest.validOn} का रेट)। ऑर्डर करना हो तो लिखें: "ऑर्डर कर दो 2 ${cheapest.packSize}"।`;
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "wholesale_rate_reply", phone: shop.phone, transcript };
    }
  }

  // 4) Pending wholesale order confirmation (strict exact tone — no jokes!)
  if (cs.step === "awaiting_wholesale_order_confirm" && cs.pendingPayload) {
    if (/(हाँ|हां|confirm|पक्का|भेज दो|yes|ok)/i.test(text)) {
      const p = cs.pendingPayload as {
        wholesalerId: string;
        wholesalerName: string;
        wholesalerPhone: string;
        catalogItemId: string;
        itemName: string;
        packSize: string;
        quantity: number;
        rate: number;
      };
      const total = p.quantity * p.rate;
      const order = {
        id: makeId("wo"),
        shopId: shop.id,
        wholesalerId: p.wholesalerId,
        lines: [
          {
            catalogItemId: p.catalogItemId,
            itemName: p.itemName,
            packSize: p.packSize,
            quantity: p.quantity,
            rate: p.rate,
          },
        ],
        total,
        status: "sent" as const,
        createdAt: new Date().toISOString(),
      };
      state.wholesaleOrders.push(order);
      cs.step = "idle";
      cs.pendingPayload = null;
      saveStore(state);

      // Notify wholesaler on WhatsApp
      const wsBody = `नया थोक ऑर्डर #${order.id}\nदुकान: ${shop.name} (${shop.area})\nसामान: ${p.itemName} (${p.packSize}) × ${p.quantity}\nकुल राशि: ₹${total}\nफ़ोन: ${shop.phone}`;
      await sendWhatsappMessage({ to: p.wholesalerPhone, body: wsBody });
      extraSentMessages.push({ to: p.wholesalerPhone, body: wsBody });

      const msg = `ऑर्डर #${order.id} भेज दिया गया: ${p.wholesalerName} को ${p.quantity} × ${p.itemName} (${p.packSize}), कुल ₹${total}।`;
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return {
        reply: msg,
        intent: "wholesale_order_sent",
        phone: shop.phone,
        transcript,
        extraSentMessages,
      };
    }
    cs.step = "idle";
    cs.pendingPayload = null;
    saveStore(state);
    const msg = "ऑर्डर रद्द कर दिया गया।";
    await sendWhatsappMessage({ to: shop.phone, body: msg });
    return { reply: msg, intent: "wholesale_order_cancelled", phone: shop.phone, transcript };
  }

  // 5) Morning check-in trigger
  if (/(सुबह की चेक|morning checkin|चेक-इन)/i.test(text)) {
    const msg = buildMorningCheckinMessage(state, shop);
    await sendWhatsappMessage({ to: shop.phone, body: msg });
    return { reply: msg, intent: "morning_checkin", phone: shop.phone, transcript };
  }

  // 6) Wholesale order request ("ऑर्डर कर दो 2 टिन")
  if (/(ऑर्डर कर दो|order kar do|order karo|ऑर्डर भेजो)/i.test(text)) {
    const freshRates = getFreshWholesaleRates(state);
    const qtyMatch = text.match(/(\d+|एक|दो|तीन|चार|पांच|ek|do|teen|char|panch)/i);
    const mapNum: Record<string, number> = { एक: 1, ek: 1, दो: 2, do: 2, तीन: 3, teen: 3, चार: 4, char: 4, पांच: 5, panch: 5 };
    const qty = qtyMatch ? (Number(qtyMatch[1]) || mapNum[qtyMatch[1].toLowerCase()] || 1) : 1;

    // Pick matched item or default to last quoted item or fortune tin
    const { best } = matchCatalogItem(text, state.catalogItems);
    const targetRate =
      (best ? freshRates.find((r) => r.catalogItemId === best.id) : null) ||
      freshRates.find((r) => r.packSize.toLowerCase().includes("tin")) ||
      freshRates[0];

    if (!targetRate) {
      const msg = "पता नहीं — आज का कोई ताज़ा थोक रेट उपलब्ध नहीं है।";
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "wholesale_rate_missing", phone: shop.phone, transcript };
    }

    const ws = state.wholesalers.find((w) => w.id === targetRate.wholesalerId)!;
    const item = state.catalogItems.find((c) => c.id === targetRate.catalogItemId)!;
    const total = qty * targetRate.rate;

    cs.step = "awaiting_wholesale_order_confirm";
    cs.pendingPayload = {
      wholesalerId: ws.id,
      wholesalerName: ws.name,
      wholesalerPhone: ws.phone,
      catalogItemId: item.id,
      itemName: item.nameHi,
      packSize: targetRate.packSize,
      quantity: qty,
      rate: targetRate.rate,
    };
    saveStore(state);

    const msg = `ऑर्डर पुष्टि करें: ${ws.name} से ${qty} × ${item.nameHi} (${targetRate.packSize}) @ ₹${targetRate.rate} (रेट तारीख: ${targetRate.validOn})। कुल ₹${total}। भेजने के लिए 'हाँ' लिखें।`;
    await sendWhatsappMessage({ to: shop.phone, body: msg });
    return { reply: msg, intent: "wholesale_order_confirm_prompt", phone: shop.phone, transcript };
  }

  // 7) Wholesale rate query ("थोक रेट", "सबसे सस्ता", "रेट बताओ")
  if (/(थोक|wholesale|सबसे सस्ता|रेट बताओ|aaj ka rate|आज का रेट|का रेट|का भाव)/i.test(text)) {
    const freshAll = getFreshWholesaleRates(state);
    const lookup = resolveWholesaleRateQuery(text, state.catalogItems);

    // If ambiguous (e.g., Fortune Soyabean Oil -> 1L vs 15L Tin), ask 2-3 numbered options — never show wrong rate!
    if (lookup.ambiguous && lookup.options.length >= 2) {
      const opts = lookup.options.slice(0, 3).map((c) => ({
        catalogItemId: c.id,
        label: `${c.nameHi} (${c.sizeValue} ${c.sizeUnit})`,
      }));
      cs.step = "awaiting_rate_disambiguation";
      cs.pendingPayload = { options: opts };
      saveStore(state);
      const optsText = opts.map((o, i) => `${i + 1}) ${o.label}`).join("  ");
      const msg = `किस पैक का थोक रेट चाहिए भैया? गलत रेट न दिखे इसलिए कृपया चुनें: ${optsText}`;
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "wholesale_rate_disambiguation", phone: shop.phone, transcript };
    }

    if (!lookup.confidentItem) {
      // Never fall back to unrelated items like Maggi!
      const msg = lookup.query
        ? `पता नहीं — "${lookup.query}" का पक्का मिलान नहीं मिला। कृपया सही नाम व साइज़ लिखें (जैसे "फॉर्च्यून 15 लीटर टिन का रेट")।`
        : "किस सामान का थोक रेट चाहिए भैया? कृपया नाम और पैक साइज़ लिखें (जैसे \"फॉर्च्यून 15 लीटर टिन का रेट\")।";
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "wholesale_rate_missing", phone: shop.phone, transcript };
    }

    const rates = freshAll.filter((r) => r.catalogItemId === lookup.confidentItem!.id);
    if (rates.length === 0) {
      const msg = `पता नहीं — ${lookup.confidentItem.nameHi} (${lookup.confidentItem.sizeValue} ${lookup.confidentItem.sizeUnit}) का ताज़ा थोक रेट (पिछले 2 दिन का) अभी उपलब्ध नहीं है।`;
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "wholesale_rate_missing", phone: shop.phone, transcript };
    }
    const cheapest = rates[0];
    const ws = state.wholesalers.find((w) => w.id === cheapest.wholesalerId);
    const msg = `आज ${lookup.confidentItem.nameHi} (${cheapest.packSize}) सबसे सस्ता ${ws?.name || "पता नहीं"} पर ₹${cheapest.rate} है (${cheapest.validOn} का रेट)। ऑर्डर करना हो तो लिखें: "ऑर्डर कर दो 2 ${cheapest.packSize}"।`;
    await sendWhatsappMessage({ to: shop.phone, body: msg });
    return { reply: msg, intent: "wholesale_rate_reply", phone: shop.phone, transcript };
  }

  // 8) Voice billing + Khata ("बिल", "उधार में लिखो", "रुपये वाला बिस्किट")
  const looksLikeBill =
    /(उधार|udhar|khata|खाता|बिल बनाओ|bill|वाला|रुपये|rupaye|upi)/i.test(text) &&
    !/(खत्म|ख़त्म|khatam|आए|आया|डिब्बे)/i.test(text);

  if (looksLikeBill) {
    const priceMap = new Map<string, number | null>();
    state.shopStock
      .filter((s) => s.shopId === shop.id)
      .forEach((s) => priceMap.set(s.catalogItemId, s.price));

    const parsedBill = await parseBillMessage(text, state.catalogItems, priceMap);
    if (parsedBill.lines.length === 0) {
      const msg = "पता नहीं — बिल के सामान साफ समझ नहीं आए। जैसे बोलें: \"दो मैगी, एक तेल, बीस रुपये वाला बिस्किट\"";
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "bill_parse_failed", phone: shop.phone, transcript };
    }

    const { bill, khataEntry } = createBillAndDecrementStock(state, {
      shopId: shop.id,
      customerName: parsedBill.customerName,
      customerPhone: parsedBill.customerPhone,
      payment: parsedBill.payment,
      lines: parsedBill.lines,
    });
    saveStore(state);

    const linesSummary = bill.lines
      .map((l) => `${l.itemName} × ${l.quantity} = ₹${l.lineTotal}`)
      .join("\n");
    const khataNote = khataEntry
      ? `\nखाता (उधार) में दर्ज: ${khataEntry.customerName} — ₹${khataEntry.amount}`
      : `\nभुगतान: ${bill.payment.toUpperCase()}`;
    const msg = `बिल #${bill.id} बन गया:\n${linesSummary}\nकुल: ₹${bill.total}${khataNote}\n(स्टॉक अपने-आप कम कर दिया गया है।)`;

    if (bill.customerPhone) {
      const custMsg = `${shop.name} — बिल #${bill.id}\n${linesSummary}\nकुल: ₹${bill.total}${bill.payment === "khata" ? " (उधार)" : ""}\nधन्यवाद!`;
      await sendWhatsappMessage({ to: bill.customerPhone, body: custMsg });
      extraSentMessages.push({ to: bill.customerPhone, body: custMsg });
    }

    await sendWhatsappMessage({ to: shop.phone, body: msg });
    return {
      reply: msg,
      intent: bill.payment === "khata" ? "bill_khata_created" : "bill_created",
      phone: shop.phone,
      transcript,
      extraSentMessages,
    };
  }

  // 9) Default: Stock update parsing ("मैगी खत्म, फॉर्च्यून तेल दस डिब्बे आए")
  const updates = await parseStockUpdate(text, state.catalogItems);
  if (updates.length > 0) {
    const confirmedSummary: string[] = [];
    let pendingDisambig: (typeof updates)[0] | null = null;

    for (const u of updates) {
      if (u.ambiguous && u.options.length >= 2) {
        pendingDisambig = u;
        continue;
      }
      if (u.catalogItemId) {
        upsertShopStock(state, shop.id, u.catalogItemId, u.newQuantity, "voice");
        const label =
          u.newQuantity === 0
            ? `${u.itemName}: खत्म`
            : u.newQuantity === null
              ? `${u.itemName}: उपलब्ध`
              : `${u.itemName}: ${u.newQuantity}`;
        confirmedSummary.push(label);
      }
    }

    shop.updatedAt = new Date().toISOString();
    shop.onboardingChecklist.firstStockUpdate = true;
    shop.status = "active";

    if (pendingDisambig) {
      cs.step = "awaiting_disambiguation";
      cs.pendingPayload = { options: pendingDisambig.options };
      saveStore(state);
      const optsText = pendingDisambig.options.map((o, i) => `${i + 1}) ${o.label}`).join("  ");
      const prefix = confirmedSummary.length > 0 ? `हो गया: ${confirmedSummary.join(", ")}। ` : "";
      const msg = `${prefix}कौन-सा वाला बता रहे हैं भैया? ${optsText}`;
      await sendWhatsappMessage({ to: shop.phone, body: msg });
      return { reply: msg, intent: "stock_disambiguation", phone: shop.phone, transcript };
    }

    saveStore(state);
    const msg = await generateAssistantReply({
      personaPrompt: state.assistantConfig.personaPrompt,
      tone: "friendly",
      ownerName: shop.ownerName,
      coreMessage: `अपडेट हो गया — ${confirmedSummary.join(", ")}।`,
    });
    await sendWhatsappMessage({ to: shop.phone, body: msg });
    return { reply: msg, intent: "stock_updated", phone: shop.phone, transcript };
  }

  // Fallback
  const msg =
    "समझ नहीं आया भैया। स्टॉक बताने के लिए बोलें: \"मैगी खत्म, फॉर्च्यून तेल 10 डिब्बे आए\", बिल के लिए \"दो मैगी, बीस रुपये वाला बिस्किट\", या थोक रेट के लिए \"आज का रेट\"।";
  await sendWhatsappMessage({ to: shop.phone, body: msg });
  return { reply: msg, intent: "fallback_help", phone: shop.phone, transcript };
}
