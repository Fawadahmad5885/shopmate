import { API_BASE_URL } from "@/src/config/api";

export type CreateFinanceRecordPayload = {
  recordType: "expense" | "revenue";
  amount: number;
  category: string;
  note?: string;
  source: "manual" | "voice" | "receipt_image";
  happenedAt: string;
};

/**
 * @param accessToken - Supabase session access token (not the anon key)
 */
export async function createFinanceRecord(
  accessToken: string,
  payload: CreateFinanceRecordPayload
) {
  const res = await fetch(`${API_BASE_URL}/records/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    const message =
      body &&
      typeof body === "object" &&
      "error" in body &&
      typeof (body as { error: unknown }).error === "string"
        ? (body as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }

  return body;
}
