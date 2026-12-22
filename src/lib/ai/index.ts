import type { CatalogItem, ParsedShoppingItem, PaymentMethod } from "../types";

const HINDI_NUMBER_WORDS: Record<string, number> = {
  एक: 1,
  ek: 1,
  one: 1,
  दो: 2,
  do: 2,
  two: 2,
  तीन: 3,
  teen: 3,
  three: 3,
  चार: 4,
  char: 4,
  chaar: 4,
  four: 4,
  पांच: 5,
  पाँच: 5,
  panch: 5,
  paanch: 5,
  five: 5,
  छह: 6,
  छे: 6,
  chhe: 6,
  six: 6,
  सात: 7,
  saat: 7,
  seven: 7,
  आठ: 8,
  aath: 8,
  eight: 8,
  नौ: 9,
  nau: 9,
  nine: 9,
  दस: 10,
  das: 10,
  ten: 10,
  बारह: 12,
  barah: 12,
  पंद्रह: 15,
  pandrah: 15,
  बीस: 20,
  bees: 20,
  आधा: 0.5,
  aadha: 0.5,
  half: 0.5,
  डेढ़: 1.5,
  dedh: 1.5,
};

function normalizePhrase(text: string): string {
  return text
    .toLowerCase()
    .replace(/[।,;\n]+/g, " ")
    .replace(/\baata\b/g, "atta")
    .replace(/\s+/g, " ")
    .trim();
}

/** Extract quantity, unit, and optional rupee price hint (e.g., "बीस रुपये वाला बिस्किट"). */
export function extractQtyAndPrice(segment: string): {
  quantity: number;
  unit: string | null;
  priceHint: number | null;
  cleaned: string;
} {
  let s = segment.trim();
  let priceHint: number | null = null;
  let quantity = 1;
  let unit: string | null = null;

  // Match "बीस रुपये वाला" or "20 rs wala" or "₹20 wala"
  const priceWordsPattern =
    /(?:₹\s*)?(\d+|बीस|दस|पांच|पाँच|तीस|पचास|bees|das|panch)\s*(?:रुपये|रुपए|rupaye|rs\.?|rupees)?\s*(?:वाला|वाली|wale|wala|ka|की)/i;
  const priceMatch = s.match(priceWordsPattern);
  if (priceMatch) {
    const rawNum = priceMatch[1].toLowerCase();
    const val = Number.isFinite(Number(rawNum))
      ? Number(rawNum)
      : HINDI_NUMBER_WORDS[rawNum] || (rawNum === "तीस" ? 30 : rawNum === "पचास" ? 50 : null);
    if (val) {
      priceHint = val;
      s = s.replace(priceMatch[0], " ").trim();
    }
  }

  // Match explicit unit with number (e.g., "5kg", "500g", "15 liter", "2 tin", "10 डिब्बे")
  const qtyUnitRegex =
    /(^|\s)(\d+(?:\.\d+)?|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|बारह|पंद्रह|बीस|आधा|डेढ़|ek|do|teen|char|chaar|panch|paanch|chhe|saat|aath|nau|das|bees|aadha|dedh)\s*(kg|किलो|kilo|g|gm|gram|ग्राम|l|ltr|liter|litre|लीटर|ml|एमएल|pcs|pc|pack|पैक|डिब्बा|डिब्बे|dibbe|dibba|टिन|tin|बोरी|bori|पेटी|peti|बोतल|bottle|पैकेट|packet)?(?=\s|$)/i;
  const qm = s.match(qtyUnitRegex);
  if (qm) {
    const rawQ = qm[2].toLowerCase();
    const parsedQ = Number.isFinite(Number(rawQ))
      ? Number(rawQ)
      : HINDI_NUMBER_WORDS[rawQ] ?? 1;
    quantity = parsedQ;
    if (qm[3]) {
      const u = qm[3].toLowerCase();
      if (["किलो", "kilo", "kg"].includes(u)) unit = "kg";
      else if (["ग्राम", "gm", "gram", "g"].includes(u)) unit = "g";
      else if (["लीटर", "ltr", "liter", "litre", "l"].includes(u)) unit = "l";
      else if (["एमएल", "ml"].includes(u)) unit = "ml";
      else unit = qm[3];
    }
    s = (s.slice(0, qm.index || 0) + " " + s.slice((qm.index || 0) + qm[0].length)).trim();
  }

  return {
    quantity,
    unit,
    priceHint,
    cleaned: s
      .replace(/\b(आया|आए|आई|आए हैं|मिला|स्टॉक|stock|khatam|खत्म|ख़त्म|nahi|नहीं|hai|हैं|चाहिए|chahiye|de do|दे दो|dena|देना|aur|और|bhi|भी|aur|and|wala|वाला|वाली)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim(),
  };
}

function scoreCatalogMatch(
  query: string,
  item: CatalogItem,
  priceHint: number | null,
  unitHint: string | null,
  qtyHint: number | null = null
): number {
  const q = normalizePhrase(query);
  if (!q) return 0;

  let score = 0;
  const nameEn = item.nameEn.toLowerCase();
  const nameHi = item.nameHi.toLowerCase();
  const brand = item.brand.toLowerCase();

  if (nameHi === q || nameEn === q) score += 100;
  if (item.aliases.some((a) => a.toLowerCase() === q)) score += 95;

  // Substring / token match on aliases
  for (const alias of item.aliases) {
    const a = alias.toLowerCase();
    if (a.length >= 2 && (q.includes(a) || a.includes(q))) {
      score = Math.max(score, 65 + Math.min(20, a.length * 2));
    }
  }

  if (nameHi.includes(q) || nameEn.includes(q)) score = Math.max(score, 70);
  if (brand && brand.length >= 3 && q.includes(brand)) score += 18;

  // Token overlap bonus
  const qTokens = q.split(" ").filter((t) => t.length >= 2);
  const itemText = `${nameEn} ${nameHi} ${brand} ${item.aliases.join(" ")}`.toLowerCase();
  for (const tok of qTokens) {
    if (itemText.includes(tok)) score += 14;
  }

  // Price hint bonus (e.g., "बीस रुपये वाला बिस्किट" => Parle-G ₹20 or Good Day ₹20)
  if (priceHint !== null && item.mrp !== null) {
    if (Math.round(item.mrp) === Math.round(priceHint)) score += 35;
    else if (Math.abs(item.mrp - priceHint) > 5) score -= 25;
  }

  // Size/unit bonus (e.g., "5kg aata" strongly prefers 5kg Atta pack over 1kg loose)
  if (unitHint) {
    if (unitHint === item.sizeUnit) score += 10;
    if (qtyHint !== null && unitHint === item.sizeUnit && Math.abs(qtyHint - item.sizeValue) < 0.01) {
      score += 45;
    }
    if (unitHint === "टिन" || unitHint === "tin") {
      if (item.sizeValue >= 10 && item.sizeUnit === "l") score += 45;
    }
  }

  return Math.max(0, score);
}

export function matchCatalogItem(
  query: string,
  catalog: CatalogItem[],
  priceHint: number | null = null,
  unitHint: string | null = null,
  qtyHint: number | null = null
): { best: CatalogItem | null; score: number; candidates: CatalogItem[] } {
  const ranked = catalog
    .map((item) => ({ item, score: scoreCatalogMatch(query, item, priceHint, unitHint, qtyHint) }))
    .filter((r) => r.score >= 30)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    return { best: null, score: 0, candidates: [] };
  }

  const topScore = ranked[0].score;
  const close = ranked.filter((r) => r.score >= topScore - 18).slice(0, 3).map((r) => r.item);

  return {
    best: ranked[0].item,
    score: topScore,
    candidates: close,
  };
}

/** Optional external LLM helper (only called if AI_PROVIDER is gemini/openai and AI_API_KEY is set). */
async function callExternalLlm(systemPrompt: string, userPrompt: string): Promise<string | null> {
  const provider = (process.env.AI_PROVIDER || "mock").toLowerCase();
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey || provider === "mock") return null;

  try {
    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: process.env.AI_MODEL || "gpt-4o-mini",
          temperature: 0.2,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content?.trim() || null;
    }

    if (provider === "gemini") {
      const model = process.env.AI_MODEL || "gemini-2.0-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts: [{ text: userPrompt }] }],
          }),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}

function splitListSegments(rawText: string): string[] {
  return rawText
    .replace(/\s+(और|aur|and|tatha|एवं)\s+/gi, ",")
    .split(/[,\n।;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

/** Parse a Hindi/Hinglish buyer shopping list into structured items. */
export async function parseShoppingList(
  rawText: string,
  catalog: CatalogItem[]
): Promise<ParsedShoppingItem[]> {
  const segments = splitListSegments(rawText);
  return segments.map((seg) => {
    const { quantity, unit, priceHint, cleaned } = extractQtyAndPrice(seg);
    const { best, score, candidates } = matchCatalogItem(cleaned || seg, catalog, priceHint, unit, quantity);
    if (!best) {
      return {
        raw: seg,
        catalogItemId: null,
        nameHi: cleaned || seg,
        nameEn: cleaned || seg,
        quantity,
        unit,
        packSize: null,
        priceHint,
        confidence: 0,
      };
    }
    return {
      raw: seg,
      catalogItemId: best.id,
      nameHi: best.nameHi,
      nameEn: best.nameEn,
      quantity,
      unit, // Keep explicit unit spoken by buyer ONLY (never fall back to best.sizeUnit so "1 Maggi" != "1 g")
      packSize: `${best.sizeValue} ${best.sizeUnit}`,
      priceHint,
      confidence: Math.min(1, Number((score / 100).toFixed(2))),
      candidates:
        candidates.length > 1
          ? candidates.map((c) => ({
              catalogItemId: c.id,
              label: `${c.nameHi} (${c.sizeValue} ${c.sizeUnit}${c.mrp !== null ? `, ₹${c.mrp}` : ""})`,
            }))
          : undefined,
    };
  });
}

export interface WholesaleRateLookupResult {
  query: string;
  confidentItem: CatalogItem | null;
  ambiguous: boolean;
  options: CatalogItem[];
}

/**
 * Resolve a wholesale rate query strictly:
 * - Never guesses an unrelated item (like Maggi for Fortune oil).
 * - If multiple variants match (e.g., 1L pouch vs 15L tin), asks 2-3 options.
 */
export function resolveWholesaleRateQuery(
  rawText: string,
  catalog: CatalogItem[]
): WholesaleRateLookupResult {
  const query = rawText
    .replace(
      /(आज|कल|का|की|के|सबसे|सस्ता|सस्ते|थोक|रेट|भाव|दाम|बताओ|बताइए|क्या|है|हैं|मुझे|वाला|वाली|wholesale|cheapest|today|rate|rates|price|batao|aaj|ka|ki|ke|please)/gi,
      " "
    )
    .replace(/[?,।!]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!query) {
    return { query: "", confidentItem: null, ambiguous: false, options: [] };
  }

  const hasExplicitSize =
    /(15\s*l|15\s*लीटर|15l|टिन|tin|1\s*l|1\s*लीटर|1l|500\s*g|5\s*kg|10\s*kg|70\s*g|100\s*g|250\s*g|पेटी|peti|बोरी|bori|pack of 4|4 pack|सरसों|sarso)/i.test(
      rawText
    );

  const ranked = catalog
    .map((item) => {
      const q = normalizePhrase(query);
      let score = scoreCatalogMatch(q, item, null, hasExplicitSize && /(टिन|tin)/i.test(rawText) ? "tin" : null);
      // Require strong token overlap for multi-word queries (e.g. "फॉर्च्यून सोयाबीन तेल")
      const tokens = q.split(" ").filter((t) => t.length >= 2);
      const haystack = `${item.brand} ${item.nameHi} ${item.nameEn} ${item.aliases.join(" ")}`.toLowerCase();
      const matchedTokens = tokens.filter((t) => haystack.includes(t)).length;
      if (tokens.length > 0 && matchedTokens === 0) score = 0;
      else if (tokens.length >= 2 && matchedTokens >= 2) score += matchedTokens * 18;
      // Extra boost when "15" / "tin" / "टिन" matches big tin
      if (/(15|टिन|tin)/i.test(rawText) && item.sizeValue >= 10 && item.sizeUnit === "l") {
        score += 45;
      }
      // Extra boost when "सोयाबीन" / "soyabean" matches soyabean items
      if (/(सोयाबीन|soyabean|soybean|soya)/i.test(q) && /(सोयाबीन|soyabean)/i.test(haystack)) {
        score += 30;
      }
      if (/(सरसों|sarso|mustard)/i.test(q) && /(सरसों|mustard)/i.test(haystack)) {
        score += 35;
      }
      return { item, score };
    })
    .filter((r) => r.score >= 55)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    return { query, confidentItem: null, ambiguous: false, options: [] };
  }

  const top = ranked[0];
  const closeVariants = ranked
    .filter((r) => r.score >= top.score - 22 && r.item.brand === top.item.brand && r.item.category === top.item.category)
    .map((r) => r.item);

  // If multiple sizes/variants match closely and user didn't specify size (e.g., 1L vs 15L Tin), ask options!
  if (!hasExplicitSize && closeVariants.length >= 2) {
    return {
      query,
      confidentItem: null,
      ambiguous: true,
      options: closeVariants.slice(0, 3),
    };
  }

  return {
    query,
    confidentItem: top.item,
    ambiguous: false,
    options: ranked.slice(0, 3).map((r) => r.item),
  };
}

export interface ParsedStockUpdate {
  raw: string;
  catalogItemId: string | null;
  itemName: string;
  newQuantity: number | null; // 0 for "खत्म"
  ambiguous: boolean;
  options: Array<{ catalogItemId: string; label: string; quantity: number | null }>;
}

/** Parse shopkeeper stock update message like "मैगी खत्म, फॉर्च्यून तेल दस डिब्बे आए". */
export async function parseStockUpdate(
  rawText: string,
  catalog: CatalogItem[]
): Promise<ParsedStockUpdate[]> {
  const segments = splitListSegments(rawText);
  const updates: ParsedStockUpdate[] = [];

  for (const seg of segments) {
    const isOutOfStock = /(खत्म|ख़त्म|khatam|finish|nil|zero|0|नहीं है|nahi hai|out of stock)/i.test(
      seg
    );
    const isInStockOnly = /(है|उपलब्ध|available|hain)/i.test(seg) && !/\d|आए|आया|एक|दो|तीन|चार|पांच|पाँच|दस|ek|do|teen|das/i.test(seg);
    const { quantity, unit, priceHint, cleaned } = extractQtyAndPrice(seg);
    const qty = isOutOfStock ? 0 : isInStockOnly ? null : quantity;

    const { best, candidates } = matchCatalogItem(cleaned || seg, catalog, priceHint, unit, quantity);
    if (!best) continue;

    // Ambiguous when multiple sizes/variants share the same brand & category and user didn't specify size
    const sameBrandVariants = catalog.filter(
      (c) => best.brand && c.brand === best.brand && c.category === best.category
    );
    const sizeOrVariantSpecified =
      /(15\s*l|15\s*लीटर|1\s*l|1\s*लीटर|टिन|tin|बड़ी|badi|family|pack of 4|4 pack|सरसों|sarso|20|बीस|10kg|5kg|70g)/i.test(
        seg
      );
    const ambiguous = !sizeOrVariantSpecified && sameBrandVariants.length >= 2;
    const finalOptions = ambiguous ? sameBrandVariants.slice(0, 3) : candidates.slice(0, 3);

    updates.push({
      raw: seg,
      catalogItemId: best.id,
      itemName: `${best.nameHi} (${best.sizeValue}${best.sizeUnit})`,
      newQuantity: qty,
      ambiguous,
      options: finalOptions.map((c) => ({
        catalogItemId: c.id,
        label: `${c.nameHi} ${c.sizeValue}${c.sizeUnit}`,
        quantity: qty,
      })),
    });
  }

  return updates;
}

export interface ParsedBillResult {
  isKhata: boolean;
  payment: PaymentMethod;
  customerName: string | null;
  customerPhone: string | null;
  lines: Array<{
    catalogItemId: string | null;
    itemName: string;
    quantity: number;
    unitPrice: number;
  }>;
}

/** Parse voice billing messages like "दो मैगी, एक तेल, बीस रुपये वाला बिस्किट, उधार में लिखो रमेश जी". */
export async function parseBillMessage(
  rawText: string,
  catalog: CatalogItem[],
  stockPriceByItemId: Map<string, number | null> = new Map()
): Promise<ParsedBillResult> {
  const isKhata = /(उधार|udhar|udhaar|khata|खाता|खाते में)/i.test(rawText);
  const isUpi = /(upi|यूपीआई|phonepe|gpay|paytm|online|ऑनलाइन)/i.test(rawText);
  const payment: PaymentMethod = isKhata ? "khata" : isUpi ? "upi" : "cash";

  let customerName: string | null = null;
  const nameMatch = rawText.match(
    /(?:उधार(?: में)? लिखो|खाते में लिखो|udhar(?: mein)? likho)\s+([^\d,।]+?)(?:\s+9\d{9}|$)/i
  );
  if (nameMatch?.[1]) {
    customerName = nameMatch[1].replace(/(का|के|की|नाम)\s*$/g, "").trim();
  }

  const phoneMatch = rawText.match(/(?:\+?91[-\s]?)?([6-9]\d{9})/);
  const customerPhone = phoneMatch ? `91${phoneMatch[1]}` : null;

  // Strip khata phrase & phone before item parsing
  const cleanedText = rawText
    .replace(/(?:उधार(?: में)? लिखो|खाते में लिखो|udhar(?: mein)? likho)[^,।]*/gi, "")
    .replace(/(?:\+?91[-\s]?)?[6-9]\d{9}/g, "")
    .replace(/\b(बिल बनाओ|bill banao|bill|बिल|upi|gpay|phonepe|paytm)\b/gi, "")
    .trim();

  const segments = splitListSegments(cleanedText);
  const lines: ParsedBillResult["lines"] = [];

  for (const seg of segments) {
    if (seg.length < 2) continue;
    const { quantity, unit, priceHint, cleaned } = extractQtyAndPrice(seg);
    const { best } = matchCatalogItem(cleaned || seg, catalog, priceHint, unit);
    if (!best) continue;
    const shopPrice = stockPriceByItemId.get(best.id);
    const unitPrice = priceHint ?? shopPrice ?? best.mrp ?? 0;
    lines.push({
      catalogItemId: best.id,
      itemName: `${best.nameHi} (${best.sizeValue}${best.sizeUnit})`,
      quantity: quantity > 0 ? quantity : 1,
      unitPrice,
    });
  }

  return {
    isKhata,
    payment,
    customerName,
    customerPhone,
    lines,
  };
}

export interface ParsedWholesaleRate {
  raw: string;
  catalogItemId: string;
  itemName: string;
  packSize: string;
  rate: number;
}

/** Parse wholesaler rate list messages (text/voice/photo OCR text). */
export async function parseWholesaleRates(
  rawText: string,
  catalog: CatalogItem[]
): Promise<ParsedWholesaleRate[]> {
  const segments = splitListSegments(rawText);
  const results: ParsedWholesaleRate[] = [];

  for (const seg of segments) {
    const rateMatch = seg.match(/(?:₹|rs\.?|रेट|rate)?\s*(\d{2,5})\s*(?:₹|rs\.?|रुपये|रुपए|rupaye)?\s*$/i);
    const anyPriceMatch = rateMatch || seg.match(/₹\s*(\d{2,5})|(\d{3,5})/);
    const rateVal = Number.parseFloat(anyPriceMatch?.[1] || anyPriceMatch?.[2] || "");
    if (!Number.isFinite(rateVal) || rateVal <= 0) continue;

    const withoutRate = seg.replace(anyPriceMatch![0], " ").trim();
    const { unit, cleaned } = extractQtyAndPrice(withoutRate);
    const { best } = matchCatalogItem(cleaned || withoutRate, catalog, null, unit);
    if (!best) continue;

    let packSize = `${best.sizeValue}${best.sizeUnit}`;
    if (/(पेटी|peti|box|carton)/i.test(seg)) packSize = "पेटी";
    else if (/(बोरी|bori|bag)/i.test(seg)) packSize = "बोरी";
    else if (/(टिन|tin|15\s*l|15\s*लीटर)/i.test(seg)) packSize = "15L Tin";

    results.push({
      raw: seg,
      catalogItemId: best.id,
      itemName: best.nameHi,
      packSize,
      rate: rateVal,
    });
  }

  return results;
}

export type AssistantReplyTone = "friendly" | "strict_exact";

export async function generateAssistantReply(params: {
  personaPrompt: string;
  tone: AssistantReplyTone;
  coreMessage: string;
  ownerName?: string;
}): Promise<string> {
  // Never joke or embellish on money, khata, orders, or complaints
  if (params.tone === "strict_exact") {
    return params.coreMessage;
  }

  // Optional live LLM polishing when configured
  const llm = await callExternalLlm(
    params.personaPrompt,
    `दुकानदार का नाम: ${params.ownerName || "भैया"}\nमुख्य जानकारी (इसे बिल्कुल न बदलें, कोई नई कीमत न जोड़ें):\n${params.coreMessage}\n1-2 छोटी, मिलनसार हिंदी लाइनों में जवाब दें:`
  );
  if (llm) return llm;

  const firstName = params.ownerName ? params.ownerName.split(" ")[0] : "";
  const greeting = firstName ? `${firstName} भैया` : "भैया";
  const friendlyTails = [
    `बढ़िया चल रहा है काम ${greeting}!`,
    `आज बिक्री ज़ोरदार रहे ${greeting}!`,
    `मौसम अच्छा है, ग्राहक भी खुश रहेंगे ${greeting}!`,
  ];
  const tail = friendlyTails[Math.floor(Math.random() * friendlyTails.length)];
  return `${params.coreMessage} ${tail}`;
}
