import { supabase } from "@/src/services/supabase";

export async function deleteFinanceRecord(
  recordId: string,
  profileId: string
): Promise<void> {
  const { error } = await supabase
    .from("finance_records")
    .delete()
    .eq("id", recordId)
    .eq("user_id", profileId);
  if (error) throw error;
}

export type UpdateFinanceRecordFields = {
  amount: number;
  note: string | null;
  category?: string;
};

export async function updateFinanceRecord(
  recordId: string,
  profileId: string,
  fields: UpdateFinanceRecordFields
): Promise<void> {
  const payload: Record<string, unknown> = {
    amount: fields.amount,
    note: fields.note,
  };
  if (fields.category !== undefined) {
    payload.category = fields.category;
  }
  const { error } = await supabase
    .from("finance_records")
    .update(payload)
    .eq("id", recordId)
    .eq("user_id", profileId);
  if (error) throw error;
}
