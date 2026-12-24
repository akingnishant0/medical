import { NextRequest, NextResponse } from "next/server";
import { findShopById, listShops, updateShop } from "@/lib/repo";
import { getAuthenticatedShopSession } from "@/lib/session";
import {
  normalizeDomain,
  isValidDomainName,
  getDnsInstructions,
  verifyDomainDns,
  vercelDomainProvider,
} from "@/lib/domains/vercel";

export async function GET(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const shop = auth.shop;

  return NextResponse.json({
    customDomain: shop.customDomain || null,
    domainStatus: shop.domainStatus || "none",
    domainVerifiedAt: shop.domainVerifiedAt || null,
    dnsInstructions: shop.customDomain ? getDnsInstructions(shop.customDomain) : null,
  });
}

export async function POST(req: NextRequest) {
  let auth;
  try {
    auth = await getAuthenticatedShopSession(req);
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
  if (!auth) return NextResponse.json({ error: "दुकानदार लॉगिन ज़रूरी है।" }, { status: 401 });

  const body = (await req.json()) as {
    action: "save_domain" | "check_dns" | "remove_domain" | "dismiss_qr_onboarding";
    domain?: string;
  };
  const shop = auth.shop;

  if (body.action === "dismiss_qr_onboarding") {
    await updateShop(shop.id, { qrOnboardingShown: true });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "remove_domain") {
    if (shop.customDomain) {
      await vercelDomainProvider.removeDomain(shop.customDomain);
    }
    await updateShop(shop.id, {
      customDomain: null,
      domainStatus: "none",
      domainVerifiedAt: null,
    });
    return NextResponse.json({ ok: true, domainStatus: "none" });
  }

  if (body.action === "save_domain") {
    const clean = normalizeDomain(body.domain || "");
    if (!isValidDomainName(clean)) {
      return NextResponse.json(
        { error: "कृपया सही डोमेन लिखें (उदाहरण: guptakirana.in या shop.guptakirana.in)।" },
        { status: 400 }
      );
    }
    const allShops = await listShops();
    const taken = allShops.find(
      (s) => s.id !== shop.id && (s.customDomain || "").toLowerCase() === clean
    );
    if (taken) {
      return NextResponse.json({ error: "यह डोमेन पहले से दूसरी दुकान से जुड़ा है।" }, { status: 409 });
    }
    await updateShop(shop.id, {
      customDomain: clean,
      domainStatus: "pending_dns",
      domainVerifiedAt: null,
      qrOnboardingShown: true,
    });

    return NextResponse.json({
      ok: true,
      customDomain: clean,
      domainStatus: "pending_dns",
      dnsInstructions: getDnsInstructions(clean),
    });
  }

  if (body.action === "check_dns") {
    const domain = body.domain ? normalizeDomain(body.domain) : shop.customDomain;
    if (!domain || !isValidDomainName(domain)) {
      return NextResponse.json({ error: "पहले अपना सही डोमेन नाम सेव करें।" }, { status: 400 });
    }
    const allShops = await listShops();
    const conflict = allShops.find(
      (s) => s.id !== shop.id && normalizeDomain(s.customDomain || "") === domain
    );
    if (conflict) {
      return NextResponse.json({ error: "यह डोमेन पहले से दूसरी दुकान से जुड़ा है।" }, { status: 409 });
    }
    const result = await verifyDomainDns(domain);
    let nextStatus = shop.domainStatus || "none";
    if (result.verified) {
      await vercelDomainProvider.attachDomain(result.domain);
      nextStatus = "verified";
      await updateShop(shop.id, {
        customDomain: result.domain,
        domainStatus: "verified",
        domainVerifiedAt: new Date().toISOString(),
      });
    }
    return NextResponse.json({
      ok: true,
      result,
      domainStatus: nextStatus,
      dnsInstructions: getDnsInstructions(domain),
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
