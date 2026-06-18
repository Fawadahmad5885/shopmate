/** DB column `profiles.monthly_budget_pkr` (optional, personal users). */
export function parseMonthlyBudgetPkr(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const n = parseFloat(String(value));
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}
