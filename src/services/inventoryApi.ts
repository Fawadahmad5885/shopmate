import { API_BASE_URL } from "@/src/config/api";

export type InventoryUnitApi = "kg" | "l" | "pcs";

export type InventoryItemResponse = {
  id: string;
  name: string;
  unit: InventoryUnitApi;
  quantityOnHand: string;
  averageUnitCost: string;
};

export async function fetchInventory(
  accessToken: string
): Promise<InventoryItemResponse[]> {
  // No Cache-Control/Pragma request headers: cross-origin (Expo Web) preflight only
  // allows headers listed in shopmatedashboard/middleware CORS. Use t= for cache busting.
  const res = await fetch(`${API_BASE_URL}/inventory?t=${Date.now()}`, {
    method: "GET",
    cache: "no-store",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err =
      body &&
      typeof body === "object" &&
      "error" in body &&
      typeof (body as { error: unknown }).error === "string"
        ? (body as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(err);
  }
  const items = (body as { items?: InventoryItemResponse[] }).items;
  return items ?? [];
}

export type RestockPayload =
  | {
      inventoryItemId: string;
      quantity: number;
      totalCost: number;
    }
  | {
      name: string;
      unit: InventoryUnitApi;
      quantity: number;
      totalCost: number;
    };

export async function restockInventory(
  accessToken: string,
  payload: RestockPayload
): Promise<InventoryItemResponse> {
  const body: Record<string, unknown> = {
    quantity: payload.quantity,
    totalCost: payload.totalCost,
  };
  if ("inventoryItemId" in payload) {
    body.inventoryItemId = payload.inventoryItemId;
  } else {
    body.name = payload.name;
    body.unit = payload.unit;
  }

  const res = await fetch(`${API_BASE_URL}/inventory/restock`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err =
      data &&
      typeof data === "object" &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(err);
  }
  const item = (data as { item: InventoryItemResponse }).item;
  if (!item) throw new Error("Invalid response");
  return item;
}
