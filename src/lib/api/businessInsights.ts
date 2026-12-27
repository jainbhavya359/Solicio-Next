export async function fetchInsight<T>(
  path: string,
  email: string,
  signal: AbortSignal,
  filters?: Record<string, string>,
): Promise<T> {
  const query = new URLSearchParams({ ...filters, email });

  const separator = path.includes("?") ? "&" : "?";
  const response = await fetch(`${path}${separator}${query}`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`Unable to load ${path} (${response.status})`);
  return response.json() as Promise<T>;
}

export interface ValuationRow {
  product: string;
  unit: string;
  quantity: number;
  rate: number;
  value: number;
}

export async function fetchValuationComparison(
  email: string, from: string, to: string, signal: AbortSignal
) {
  const result = await fetchInsight<{
    items: ValuationRow[];
    comparison?: { items: ValuationRow[] };
  }>("/api/stock-valuation", email, signal, {
    date: to,
    ...(from !== to && { compareDate: from }),
  });
  if (from !== to && !result.comparison) throw new Error("Missing opening valuation");
  return { opening: result.comparison?.items ?? result.items, closing: result.items };
}
