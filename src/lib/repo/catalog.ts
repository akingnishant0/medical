import { eq } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { catalogItem, catalogSubmission } from "@/db/schema";
import { getStore, saveStore, makeId } from "@/lib/store";
import type { CatalogItem, CatalogSubmission } from "@/lib/types";

const catalogItemSelect = {
  id: catalogItem.id,
  barcode: catalogItem.barcode,
  brand: catalogItem.brand,
  nameHi: catalogItem.nameHi,
  nameEn: catalogItem.nameEn,
  category: catalogItem.category,
  sizeValue: catalogItem.sizeValue,
  sizeUnit: catalogItem.sizeUnit,
  mrp: catalogItem.mrp,
  imageUrl: catalogItem.imageUrl,
  imageSource: catalogItem.imageSource,
  imageLicense: catalogItem.imageLicense,
  isLoose: catalogItem.isLoose,
  aliases: catalogItem.aliases,
  hsn: catalogItem.hsn,
  gstRate: catalogItem.gstRate,
  scheduleType: catalogItem.scheduleType,
  createdAt: catalogItem.createdAt,
  updatedAt: catalogItem.updatedAt,
};

export async function listCatalogItems(): Promise<CatalogItem[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = await db.select(catalogItemSelect).from(catalogItem);
    return rows.map((r) => ({
      id: r.id,
      barcode: r.barcode,
      brand: r.brand,
      nameHi: r.nameHi,
      nameEn: r.nameEn,
      category: r.category,
      sizeValue: Number(r.sizeValue),
      sizeUnit: r.sizeUnit as CatalogItem["sizeUnit"],
      mrp: r.mrp !== null ? Number(r.mrp) : null,
      imageUrl: r.imageUrl,
      imageSource: r.imageSource,
      imageLicense: r.imageLicense,
      isLoose: r.isLoose,
      aliases: r.aliases,
      // Pharmacy billing needs these: GST split and the Schedule H1 register depend on them.
      hsn: r.hsn ?? null,
      gstRate: r.gstRate !== null && r.gstRate !== undefined ? Number(r.gstRate) : 0,
      scheduleType: (r.scheduleType as CatalogItem["scheduleType"]) || "none",
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }
  return getStore().catalogItems;
}

export async function createCatalogSubmission(
  input: Omit<CatalogSubmission, "id" | "status" | "createdAt">
): Promise<CatalogSubmission> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [row] = await db
      .insert(catalogSubmission)
      .values({
        shopId: input.shopId,
        nameHi: input.nameHi,
        nameEn: input.nameEn,
        brand: input.brand,
        category: input.category,
        sizeValue: String(input.sizeValue),
        sizeUnit: input.sizeUnit,
        mrp: input.mrp !== null ? String(input.mrp) : null,
        barcode: input.barcode,
        status: "pending",
      })
      .returning();
    return {
      id: row.id,
      shopId: row.shopId,
      nameHi: row.nameHi,
      nameEn: row.nameEn,
      brand: row.brand,
      category: row.category,
      sizeValue: Number(row.sizeValue),
      sizeUnit: row.sizeUnit as CatalogItem["sizeUnit"],
      mrp: row.mrp !== null ? Number(row.mrp) : null,
      barcode: row.barcode,
      status: row.status as CatalogSubmission["status"],
      reviewedBy: null,
      reviewedAt: null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  const state = getStore();
  if (!state.catalogSubmissions) state.catalogSubmissions = [];
  const sub: CatalogSubmission = {
    ...input,
    id: makeId("catsub"),
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  state.catalogSubmissions.push(sub);
  saveStore(state);
  return sub;
}

export interface CatalogCsvRowInput {
  barcode: string | null;
  brand: string;
  nameHi: string;
  nameEn: string;
  category: string;
  sizeValue: number;
  sizeUnit: CatalogItem["sizeUnit"];
  mrp: number | null;
  imageUrl: string | null;
  imageSource: string | null;
  imageLicense: string | null;
  isLoose: boolean;
  aliases: string[];
}

/** Upserts parsed CSV catalog rows into Supabase or JSON store. */
export async function importCatalogItemsRepo(
  items: CatalogCsvRowInput[]
): Promise<{ added: number; updated: number; total: number }> {
  const now = new Date();
  const nowIso = now.toISOString();
  let added = 0;
  let updated = 0;

  if (getDataBackend() === "supabase") {
    const db = getDb();
    const existingRows = await db.select(catalogItemSelect).from(catalogItem);
    for (const row of items) {
      const existing = existingRows.find(
        (c) =>
          (row.barcode && c.barcode === row.barcode) ||
          (c.nameEn.toLowerCase() === row.nameEn.toLowerCase() &&
            Number(c.sizeValue) === row.sizeValue &&
            c.sizeUnit === row.sizeUnit)
      );
      if (existing) {
        const mergedAliases = Array.from(new Set([...existing.aliases, ...row.aliases]));
        await db
          .update(catalogItem)
          .set({
            brand: row.brand || existing.brand,
            nameHi: row.nameHi,
            sizeValue: String(row.sizeValue),
            sizeUnit: row.sizeUnit,
            mrp: row.mrp !== null ? String(row.mrp) : null,
            imageUrl: row.imageUrl || existing.imageUrl,
            imageSource: row.imageSource || existing.imageSource,
            imageLicense: row.imageLicense || existing.imageLicense,
            category: row.category,
            isLoose: row.isLoose,
            aliases: mergedAliases,
            updatedAt: now,
          })
          .where(eq(catalogItem.id, existing.id));
        updated++;
      } else {
        await db.insert(catalogItem).values({
          barcode: row.barcode,
          brand: row.brand,
          nameHi: row.nameHi,
          nameEn: row.nameEn,
          category: row.category,
          sizeValue: String(row.sizeValue),
          sizeUnit: row.sizeUnit,
          mrp: row.mrp !== null ? String(row.mrp) : null,
          imageUrl: row.imageUrl,
          imageSource: row.imageSource,
          imageLicense: row.imageLicense,
          isLoose: row.isLoose,
          aliases: row.aliases,
        });
        added++;
      }
    }
    return { added, updated, total: existingRows.length + added };
  }

  const state = getStore();
  for (const row of items) {
    const existing = state.catalogItems.find(
      (c) =>
        (row.barcode && c.barcode === row.barcode) ||
        (c.nameEn.toLowerCase() === row.nameEn.toLowerCase() &&
          c.sizeValue === row.sizeValue &&
          c.sizeUnit === row.sizeUnit)
    );
    if (existing) {
      existing.brand = row.brand || existing.brand;
      existing.nameHi = row.nameHi;
      existing.sizeValue = row.sizeValue;
      existing.sizeUnit = row.sizeUnit;
      existing.mrp = row.mrp;
      existing.imageUrl = row.imageUrl || existing.imageUrl;
      existing.imageSource = row.imageSource || existing.imageSource;
      existing.imageLicense = row.imageLicense || existing.imageLicense;
      existing.category = row.category;
      existing.isLoose = row.isLoose;
      existing.aliases = Array.from(new Set([...existing.aliases, ...row.aliases]));
      existing.updatedAt = nowIso;
      updated++;
    } else {
      state.catalogItems.push({
        id: makeId("cat"),
        barcode: row.barcode,
        brand: row.brand,
        nameHi: row.nameHi,
        nameEn: row.nameEn,
        category: row.category,
        sizeValue: row.sizeValue,
        sizeUnit: row.sizeUnit,
        mrp: row.mrp,
        imageUrl: row.imageUrl,
        imageSource: row.imageSource,
        imageLicense: row.imageLicense,
        isLoose: row.isLoose,
        aliases: row.aliases,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      added++;
    }
  }
  saveStore(state);
  return { added, updated, total: state.catalogItems.length };
}

export async function createCatalogItemRepo(input: {
  barcode: string | null;
  brand: string;
  nameHi: string;
  nameEn: string;
  category: string;
  sizeValue: number;
  sizeUnit: CatalogItem["sizeUnit"];
  mrp: number | null;
  isLoose: boolean;
  aliases: string[];
}): Promise<CatalogItem> {
  if (getDataBackend() === "supabase") {
    const [row] = await getDb()
      .insert(catalogItem)
      .values({
        barcode: input.barcode,
        brand: input.brand,
        nameHi: input.nameHi,
        nameEn: input.nameEn,
        category: input.category,
        sizeValue: String(input.sizeValue),
        sizeUnit: input.sizeUnit,
        mrp: input.mrp !== null ? String(input.mrp) : null,
        isLoose: input.isLoose,
        aliases: input.aliases,
      })
      .returning(catalogItemSelect);
    return {
      id: row.id,
      barcode: row.barcode,
      brand: row.brand,
      nameHi: row.nameHi,
      nameEn: row.nameEn,
      category: row.category,
      sizeValue: Number(row.sizeValue),
      sizeUnit: row.sizeUnit as CatalogItem["sizeUnit"],
      mrp: row.mrp !== null ? Number(row.mrp) : null,
      imageUrl: row.imageUrl,
      imageSource: row.imageSource,
      imageLicense: row.imageLicense,
      isLoose: row.isLoose,
      aliases: row.aliases,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
  const state = getStore();
  const now = new Date().toISOString();
  const item: CatalogItem = {
    id: makeId("cat"),
    barcode: input.barcode,
    brand: input.brand,
    nameHi: input.nameHi,
    nameEn: input.nameEn,
    category: input.category,
    sizeValue: input.sizeValue,
    sizeUnit: input.sizeUnit,
    mrp: input.mrp,
    imageUrl: null,
    imageSource: null,
    imageLicense: null,
    isLoose: input.isLoose,
    aliases: input.aliases,
    createdAt: now,
    updatedAt: now,
  };
  state.catalogItems.push(item);
  saveStore(state);
  return item;
}
