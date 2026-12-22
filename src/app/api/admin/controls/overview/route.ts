import { NextRequest, NextResponse } from "next/server";
import { CATEGORY_LIST, CATEGORY_REGISTRY, type CategoryId } from "@/config/categories";
import { requireAdminCapability, isGuardResponse } from "@/lib/admin/guard";
import {
  computeCategoryCounts,
  filterShopsForAdmin,
  maskPhone,
  shopListStatus,
  shopSubcategory,
  type ShopListStatus,
} from "@/lib/admin/stats";
import { adminCan } from "@/lib/admin/roles";
import { listAdminAuditLogsRepo, listShopDocumentsRepo, listShopModuleStatesRepo, listShops } from "@/lib/repo";
import { listShopPlansRepo } from "@/lib/repo/plans";

const STATUSES: ShopListStatus[] = ["active", "pending", "unclaimed", "expiring", "expired", "paused"];

export async function GET(req: NextRequest) {
  const admin = requireAdminCapability(req, "view");
  if (isGuardResponse(admin)) return admin;

  const url = new URL(req.url);
  const shops = await listShops();
  const now = Date.now();

  const shopId = url.searchParams.get("shopId");
  if (shopId) {
    const shop = shops.find((s) => s.id === shopId);
    if (!shop) return NextResponse.json({ error: "दुकान नहीं मिली।" }, { status: 404 });
    const cfg = CATEGORY_REGISTRY[(shop.categoryId || "other") as CategoryId] || CATEGORY_REGISTRY.other;
    const privateKeys = new Set(cfg.privateFields || []);
    const profile = Object.fromEntries(
      Object.entries((shop.profile || {}) as Record<string, unknown>).filter(([k]) => !privateKeys.has(k))
    );
    const [docs, moduleStates, audit, planHistory] = await Promise.all([
      listShopDocumentsRepo(shop.id),
      listShopModuleStatesRepo(shop.id),
      listAdminAuditLogsRepo(200),
      listShopPlansRepo(shop.id),
    ]);
    return NextResponse.json({
      shop: {
        id: shop.id,
        name: shop.name,
        slug: shop.slug || shop.id,
        categoryId: shop.categoryId || "other",
        categoryLabelHi: cfg.labelHi,
        subcategory: shopSubcategory(shop),
        area: shop.area,
        district: shop.district || null,
        pincode: shop.pincode,
        status: shop.status,
        listStatus: shopListStatus(shop, now),
        planStatus: shop.planStatus || null,
        paidUntil: shop.paidUntil || null,
        phoneMasked: maskPhone(shop.phone),
        profile,
      },
      documents: docs.map((d) => ({
        id: d.id,
        title: d.title,
        verifiedAt: d.verifiedAt || null,
        validTill: d.validTill || null,
        isPublic: d.isPublic,
      })),
      planHistory,
      moduleStates,
      history: audit
        .filter((a) => a.targetId === shop.id || (a.meta as { shopId?: string })?.shopId === shop.id)
        .slice(0, 50),
    });
  }

  const filtered = filterShopsForAdmin(
    shops,
    {
      categoryId: url.searchParams.get("category") || undefined,
      subcategory: url.searchParams.get("sub") || undefined,
      status: (STATUSES as string[]).includes(url.searchParams.get("status") || "")
        ? (url.searchParams.get("status") as ShopListStatus)
        : undefined,
      district: url.searchParams.get("district") || undefined,
      plan: url.searchParams.get("plan") || undefined,
      q: url.searchParams.get("q") || undefined,
    },
    now
  );

  const live = shops.filter((s) => s.status !== "deleted");
  return NextResponse.json({
    role: admin.role,
    can: {
      changePrices: adminCan(admin.session.role, "change_prices"),
      changeModules: adminCan(admin.session.role, "change_modules"),
      changeIntegrations: adminCan(admin.session.role, "change_integrations"),
      extendOrSuspend: adminCan(admin.session.role, "extend_or_suspend_plan"),
    },
    categories: CATEGORY_LIST.map((c) => ({ id: c.id, labelHi: c.labelHi, emoji: c.emoji })),
    counts: computeCategoryCounts(live, now),
    filterOptions: {
      districts: [...new Set(live.map((s) => s.district).filter(Boolean) as string[])].sort(),
      subcategories: [...new Set(live.map(shopSubcategory).filter(Boolean) as string[])].sort(),
      plans: [...new Set(live.map((s) => s.planStatus).filter(Boolean) as string[])].sort(),
    },
    total: filtered.length,
    shops: filtered.slice(0, 200).map((s) => ({
      id: s.id,
      name: s.name,
      categoryId: s.categoryId || "other",
      subcategory: shopSubcategory(s),
      area: s.area,
      district: s.district || null,
      listStatus: shopListStatus(s, now),
      planStatus: s.planStatus || null,
      paidUntil: s.paidUntil || null,
    })),
  });
}
