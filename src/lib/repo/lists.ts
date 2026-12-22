import { eq, desc, and } from "drizzle-orm";
import { getDataBackend, getDb } from "@/db";
import { customerListOrder } from "@/db/schema";
import { getStore, saveStore, makeId } from "@/lib/store";
import type { CustomerListOrder, CustomerListStatus } from "@/lib/types";

function mapListRow(r: typeof customerListOrder.$inferSelect): CustomerListOrder {
  return {
    id: r.id,
    buyerId: r.buyerId,
    buyerName: r.buyerName,
    buyerPhone: r.buyerPhone,
    shopId: r.shopId,
    rawList: r.rawList,
    items: (r.items as CustomerListOrder["items"]) || [],
    fulfillment: r.fulfillment as CustomerListOrder["fulfillment"],
    eta: r.eta,
    note: r.note,
    status: r.status as CustomerListStatus,
    shopNote: r.shopNote,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function listBuyerPackingListsRepo(buyerId: string): Promise<CustomerListOrder[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = await db
      .select()
      .from(customerListOrder)
      .where(eq(customerListOrder.buyerId, buyerId))
      .orderBy(desc(customerListOrder.createdAt));
    return rows.map(mapListRow);
  }
  return (getStore().customerListOrders || [])
    .filter((o) => o.buyerId === buyerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listShopPackingListsRepo(shopId: string): Promise<CustomerListOrder[]> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const rows = await db
      .select()
      .from(customerListOrder)
      .where(eq(customerListOrder.shopId, shopId))
      .orderBy(desc(customerListOrder.createdAt));
    return rows.map(mapListRow);
  }
  return (getStore().customerListOrders || [])
    .filter((o) => o.shopId === shopId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createPackingListRepo(
  input: Omit<CustomerListOrder, "id" | "status" | "shopNote" | "createdAt" | "updatedAt">
): Promise<CustomerListOrder> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [row] = await db
      .insert(customerListOrder)
      .values({
        buyerId: input.buyerId,
        buyerName: input.buyerName,
        buyerPhone: input.buyerPhone,
        shopId: input.shopId,
        rawList: input.rawList,
        items: input.items,
        fulfillment: input.fulfillment,
        eta: input.eta,
        note: input.note,
        status: "sent",
      })
      .returning();
    return mapListRow(row);
  }

  const state = getStore();
  if (!state.customerListOrders) state.customerListOrders = [];
  const now = new Date().toISOString();
  const order: CustomerListOrder = {
    ...input,
    id: makeId("lst"),
    status: "sent",
    shopNote: null,
    createdAt: now,
    updatedAt: now,
  };
  state.customerListOrders.push(order);
  saveStore(state);
  return order;
}

export async function updatePackingListStatusRepo(params: {
  listId: string;
  shopId: string;
  status: CustomerListStatus;
  shopNote?: string;
}): Promise<CustomerListOrder | null> {
  if (getDataBackend() === "supabase") {
    const db = getDb();
    const [updated] = await db
      .update(customerListOrder)
      .set({
        status: params.status,
        ...(params.shopNote !== undefined ? { shopNote: params.shopNote || null } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(customerListOrder.id, params.listId), eq(customerListOrder.shopId, params.shopId)))
      .returning();
    return updated ? mapListRow(updated) : null;
  }

  const state = getStore();
  const order = (state.customerListOrders || []).find(
    (o) => o.id === params.listId && o.shopId === params.shopId
  );
  if (!order) return null;
  order.status = params.status;
  if (params.shopNote !== undefined) order.shopNote = params.shopNote || null;
  order.updatedAt = new Date().toISOString();
  saveStore(state);
  return order;
}
