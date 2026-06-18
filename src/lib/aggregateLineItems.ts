export type AggregatedLineItem = {
  /** Case-normalized key (trim + lowercase) for stable gradients/icons */
  key: string;
  displayName: string;
  totalQty: number;
  totalAmount: number;
};

function titleCaseFromKey(key: string): string {
  return key
    .split(/\s+/)
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : ""))
    .filter(Boolean)
    .join(" ");
}

/**
 * Merges line items by name ignoring case and extra spaces, e.g. "rice" and "Rice" → one row.
 */
export function aggregateLineItems(
  lines: { item_name: string; quantity: number; price: number }[]
): AggregatedLineItem[] {
  const map = new Map<
    string,
    { displayName: string; totalQty: number; totalAmount: number }
  >();
  for (const it of lines) {
    const raw = (it.item_name ?? "").trim();
    const key = raw.toLowerCase();
    if (!key) continue;
    const qty = Number(it.quantity) || 0;
    const price = Number(it.price) || 0;
    const lineAmt = qty * price;
    const cur = map.get(key);
    if (!cur) {
      map.set(key, {
        displayName: raw || titleCaseFromKey(key),
        totalQty: qty,
        totalAmount: lineAmt,
      });
    } else {
      cur.totalQty += qty;
      cur.totalAmount += lineAmt;
      if (raw.length > cur.displayName.length) cur.displayName = raw;
    }
  }
  return Array.from(map.entries())
    .map(([key, v]) => ({
      key,
      displayName: v.displayName,
      totalQty: v.totalQty,
      totalAmount: v.totalAmount,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);
}

/** Deterministic “random” pair of hues per item for horizontal gradients */
export function gradientForKey(key: string): [string, string] {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  }
  const hi = Math.abs(h) % 360;
  const h2 = (hi + 35 + (Math.abs(h >> 3) % 50)) % 360;
  return [`hsl(${hi}, 78%, 52%)`, `hsl(${h2}, 72%, 46%)`];
}

export function softIconBackgroundFromKey(key: string): string {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  }
  const hi = Math.abs(h) % 360;
  return `hsla(${hi}, 70%, 92%, 1)`;
}

export function iconColorFromKey(key: string): string {
  const [a] = gradientForKey(key);
  return a;
}

/** Pick a stable index in 0..mod-1 for icons, avatars, etc. */
export function indexFromKey(key: string, mod: number): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  }
  return Math.abs(h) % mod;
}
