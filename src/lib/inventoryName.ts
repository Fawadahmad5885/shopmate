/**
 * Normalizes a product name so variants match the same stock line:
 * "rice" / "Rice" / "RICE", "eggs" / "Eggs", extra spaces, and common Unicode quirks.
 */
export function normalizeProductNameForMatch(name: string): string {
  const s = name
    .trim()
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, ""); // zero-width, BOM
  // Strip wrapping quotes
  const unquoted = s.replace(/^["'`]+|["'`]+$/g, "");
  // Collapse whitespace (including non-breaking space after NFKC)
  const collapsed = unquoted.replace(/\s+/g, " ").trim();
  // Trailing/leading junk punctuation the parser might attach
  const cleaned = collapsed.replace(
    /^[.,;:!?\-–—]+|[.,;:!?\-–—]+$/g,
    ""
  );
  return cleaned.toLocaleLowerCase("en");
}

/**
 * True if two labels refer to the same product for stock matching.
 */
export function productNamesMatch(a: string, b: string): boolean {
  return normalizeProductNameForMatch(a) === normalizeProductNameForMatch(b);
}

export type HasInventoryName = { name: string };

/**
 * Finds a stock row by voice or typed name (e.g. "rice" matches "Rice", "eggs" matches "Eggs").
 */
export function findInventoryRowForName<T extends HasInventoryName>(
  items: T[],
  spokenOrTypedName: string
): T | undefined {
  const want = normalizeProductNameForMatch(spokenOrTypedName);
  return items.find(
    (row) => normalizeProductNameForMatch(row.name) === want
  );
}
