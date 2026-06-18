import { API_BASE_URL } from "@/src/config/api";

export type ShopCustomerResponse = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  accountBalance: string;
  createdAt: string;
  updatedAt: string;
};

export type CustomerSaleResponse = {
  id: string;
  amount: string;
  happenedAt: string;
  createdAt: string;
  source: string;
};

function parseError(body: unknown, status: number): string {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof (body as { error: unknown }).error === "string"
  ) {
    return (body as { error: string }).error;
  }
  return `Request failed (${status})`;
}

export async function fetchCustomers(
  accessToken: string
): Promise<ShopCustomerResponse[]> {
  const res = await fetch(`${API_BASE_URL}/customers?t=${Date.now()}`, {
    method: "GET",
    cache: "no-store",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(body, res.status));
  const customers = (body as { customers?: ShopCustomerResponse[] }).customers;
  return customers ?? [];
}

export async function createCustomer(
  accessToken: string,
  payload: { name: string; phone?: string; email?: string; notes?: string }
): Promise<ShopCustomerResponse> {
  const res = await fetch(`${API_BASE_URL}/customers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(body, res.status));
  const customer = (body as { customer?: ShopCustomerResponse }).customer;
  if (!customer) throw new Error("Invalid response");
  return customer;
}

export async function fetchCustomerDetail(
  accessToken: string,
  customerId: string
): Promise<{ customer: ShopCustomerResponse; sales: CustomerSaleResponse[] }> {
  const res = await fetch(`${API_BASE_URL}/customers/${customerId}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(body, res.status));
  const data = body as {
    customer?: ShopCustomerResponse;
    sales?: CustomerSaleResponse[];
  };
  if (!data.customer) throw new Error("Invalid response");
  return { customer: data.customer, sales: data.sales ?? [] };
}

export async function updateCustomer(
  accessToken: string,
  customerId: string,
  payload: {
    name?: string;
    phone?: string | null;
    email?: string | null;
    notes?: string | null;
  }
): Promise<ShopCustomerResponse> {
  const res = await fetch(`${API_BASE_URL}/customers/${customerId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(body, res.status));
  const customer = (body as { customer?: ShopCustomerResponse }).customer;
  if (!customer) throw new Error("Invalid response");
  return customer;
}

export async function assignSaleToCustomer(
  accessToken: string,
  customerId: string,
  saleRecordId: string
): Promise<{
  saleId: string;
  customerId: string;
  customerName: string;
  accountBalance: string;
  alreadyAssigned?: boolean;
}> {
  const res = await fetch(`${API_BASE_URL}/customers/assign-sale`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ customerId, saleRecordId }),
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseError(body, res.status));
  return body as {
    saleId: string;
    customerId: string;
    customerName: string;
    accountBalance: string;
    alreadyAssigned?: boolean;
  };
}
