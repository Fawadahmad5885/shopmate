import { API_BASE_URL } from "@/src/config/api";

export type SaleLine = {
  inventoryItemId: string;
  quantity: number;
  unitPrice: number;
};

export type CompleteSaleResponse = {
  id: string;
  userId: string;
  amount: string;
  cogsAmount: string | null;
  createdAt: string;
  note: string | null;
};

export async function completeSale(
  accessToken: string,
  lines: SaleLine[],
  happenedAt: string,
  options?: { source?: "manual" | "voice" | "receipt_image" }
): Promise<CompleteSaleResponse> {
  const res = await fetch(`${API_BASE_URL}/sales/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      lines,
      happenedAt,
      ...(options?.source ? { source: options.source } : {}),
    }),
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
  return body as CompleteSaleResponse;
}
