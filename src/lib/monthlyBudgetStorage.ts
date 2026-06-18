import type { User } from "@supabase/supabase-js";
import { supabase } from "@/src/services/supabase";
import { parseMonthlyBudgetPkr } from "@/src/lib/profileBudget";

const META_KEY = "monthly_budget_pkr";

/**
 * PostgREST returns 400 when `select`/`update` references a column that does not
 * exist yet. We then store the budget on `auth.users.raw_user_meta_data` instead.
 */
export function shouldFallbackBudgetToUserMetadata(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as {
    code?: string;
    message?: string;
    details?: string;
    hint?: string;
  };
  const text = `${e.message || ""} ${e.details || ""} ${e.hint || ""}`.toLowerCase();
  if (text.includes("monthly_budget_pkr")) return true;
  if (text.includes("schema cache") && text.includes("column")) return true;
  if (text.includes("column") && text.includes("does not exist")) return true;
  if (e.code === "42703") return true;
  return false;
}

function readBudgetFromMetadata(user: User | null): number | null {
  if (!user?.user_metadata) return null;
  const raw = (user.user_metadata as Record<string, unknown>)[META_KEY];
  return parseMonthlyBudgetPkr(raw);
}

/**
 * Load monthly budget: `profiles.monthly_budget_pkr` if the column exists, else user metadata.
 */
export async function fetchMonthlyBudgetPkr(
  profileId: string,
  user: User | null
): Promise<number | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("monthly_budget_pkr")
    .eq("id", profileId)
    .maybeSingle();

  if (!error) {
    return parseMonthlyBudgetPkr(data?.monthly_budget_pkr);
  }
  if (shouldFallbackBudgetToUserMetadata(error)) {
    const { data: session } = await supabase.auth.getUser();
    return readBudgetFromMetadata(session.user ?? user);
  }
  console.warn("fetchMonthlyBudgetPkr:", error);
  return null;
}

/**
 * Save monthly budget to `profiles` or, if the column is missing, to `user_metadata`.
 */
export async function saveMonthlyBudgetPkr(
  profileId: string,
  user: User,
  value: number | null
): Promise<{ storage: "profile" | "metadata" }> {
  const { error } = await supabase
    .from("profiles")
    .update({ monthly_budget_pkr: value })
    .eq("id", profileId);

  if (!error) {
    return { storage: "profile" };
  }

  if (!shouldFallbackBudgetToUserMetadata(error)) {
    throw error;
  }

  const { data: session } = await supabase.auth.getUser();
  const u = session.user ?? user;
  const prev = (u.user_metadata || {}) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...prev };
  if (value == null) {
    next[META_KEY] = null;
  } else {
    next[META_KEY] = value;
  }

  const { error: uErr } = await supabase.auth.updateUser({
    data: next,
  });
  if (uErr) throw uErr;

  return { storage: "metadata" };
}
