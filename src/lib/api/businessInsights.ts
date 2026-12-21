export async function fetchInsight<T>(
  path: string,
  email: string,
  signal: AbortSignal,
  date?: string,
): Promise<T> {
  const query = new URLSearchParams({ email });
  if (date) query.set("date", date);

  const separator = path.includes("?") ? "&" : "?";
  const response = await fetch(`${path}${separator}${query}`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`Unable to load ${path} (${response.status})`);
  return response.json() as Promise<T>;
}
