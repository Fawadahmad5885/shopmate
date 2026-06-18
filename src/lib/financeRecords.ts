import type { Receipt, ReceiptItem, ReceiptWithItems } from "@/src/types";

/** Stored in finance_records.note for multi-line sales created in the app */
export const SALE_NOTE_KIND = "sale_receipt" as const;

/** Personal voice flow: line items stored on expense records */
export const VOICE_EXPENSE_NOTE_KIND = "voice_expense" as const;
/** Personal receipt scan: same shape as voice_expense, different `kind` for clarity */
export const RECEIPT_EXPENSE_NOTE_KIND = "receipt_expense" as const;

export type SaleNotePayload = {
  kind: typeof SALE_NOTE_KIND;
  items: {
    item_name: string;
    quantity: number;
    price: number;
    /** snake_case in JSON from API */
    inventory_item_id?: string;
  }[];
  /** Total cost of goods sold for this sale (PKR), from server when selling from stock */
  total_cogs?: number;
};

export function parseSaleNote(note: string | null | undefined): SaleNotePayload | null {
  if (!note) return null;
  try {
    const j = JSON.parse(note) as Partial<SaleNotePayload>;
    if (j?.kind === SALE_NOTE_KIND && Array.isArray(j.items)) {
      return j as SaleNotePayload;
    }
  } catch {
    /* ignore invalid JSON */
  }
  return null;
}

export function amountToNumber(amount: unknown): number {
  if (typeof amount === "number") return amount;
  if (typeof amount === "string") return parseFloat(amount) || 0;
  return 0;
}

/** Maps a finance_records row to the legacy receipt list shape */
export function financeRowToReceipt(row: {
  id: string;
  user_id: string;
  amount: unknown;
  created_at: string;
  source?: string | null;
  cogs_amount?: unknown;
}): Receipt {
  const cogs = row.cogs_amount;
  return {
    id: row.id,
    user_id: row.user_id,
    total_amount: amountToNumber(row.amount),
    created_at: row.created_at,
    ...(row.source ? { source: row.source } : {}),
    ...(cogs != null
      ? { cogsAmount: amountToNumber(cogs) }
      : {}),
  };
}

export function financeRowToReceiptWithItems(row: {
  id: string;
  user_id: string;
  amount: unknown;
  created_at: string;
  note: string | null;
}): ReceiptWithItems {
  const total = amountToNumber(row.amount);
  const parsed = parseSaleNote(row.note) ?? parseVoiceExpenseNote(row.note);
  const items: ReceiptItem[] =
    parsed?.items?.map((it, i) => ({
      id: `line-${i}`,
      item_name: it.item_name,
      quantity: it.quantity,
      price: it.price,
      ...(it.inventory_item_id
        ? { inventory_item_id: it.inventory_item_id }
        : {}),
    })) ?? [];
  return {
    id: row.id,
    user_id: row.user_id,
    total_amount: total,
    created_at: row.created_at,
    items,
  };
}

export function buildSaleNotePayload(
  items: (Pick<ReceiptItem, "item_name" | "quantity" | "price"> & {
    inventory_item_id?: string;
  })[],
  totalCogs?: number
): string {
  const payload: SaleNotePayload = {
    kind: SALE_NOTE_KIND,
    items: items.map((i) => ({
      item_name: i.item_name,
      quantity: i.quantity,
      price: i.price,
      ...(i.inventory_item_id ? { inventory_item_id: i.inventory_item_id } : {}),
    })),
    ...(totalCogs != null && totalCogs > 0 ? { total_cogs: totalCogs } : {}),
  };
  return JSON.stringify(payload);
}

export type VoiceExpenseNotePayload = {
  kind: typeof VOICE_EXPENSE_NOTE_KIND | typeof RECEIPT_EXPENSE_NOTE_KIND;
  items: { item_name: string; quantity: number; price: number }[];
};

export function parseVoiceExpenseNote(
  note: string | null | undefined
): VoiceExpenseNotePayload | null {
  if (!note) return null;
  try {
    const j = JSON.parse(note) as Partial<VoiceExpenseNotePayload>;
    if (
      (j?.kind === VOICE_EXPENSE_NOTE_KIND ||
        j?.kind === RECEIPT_EXPENSE_NOTE_KIND) &&
      Array.isArray(j.items)
    ) {
      return j as VoiceExpenseNotePayload;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function buildVoiceExpenseNotePayload(
  items: Pick<ReceiptItem, "item_name" | "quantity" | "price">[]
): string {
  const payload: VoiceExpenseNotePayload = {
    kind: VOICE_EXPENSE_NOTE_KIND,
    items: items.map((i) => ({
      item_name: i.item_name,
      quantity: i.quantity,
      price: i.price,
    })),
  };
  return JSON.stringify(payload);
}

export function buildReceiptExpenseNotePayload(
  items: Pick<ReceiptItem, "item_name" | "quantity" | "price">[]
): string {
  const payload: VoiceExpenseNotePayload = {
    kind: RECEIPT_EXPENSE_NOTE_KIND,
    items: items.map((i) => ({
      item_name: i.item_name,
      quantity: i.quantity,
      price: i.price,
    })),
  };
  return JSON.stringify(payload);
}
