const records = new Map<string, unknown>();
const localPreview = new URLSearchParams(location.search).get("localPreview") === "1";

// Built assets use the platform's file mock endpoint only when embedded by the local preview.
function endpoint(key: string): string {
  return `/__mock-data/records/${encodeURIComponent(key)}`;
}

export async function readMockStorage<T>(
  key: string,
  validate: (value: unknown) => value is T,
): Promise<T | null> {
  let value = records.get(key);
  if (localPreview) {
    const response = await fetch(endpoint(key), { cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Cannot read mock record: ${key}`);
    ({ data: value } = await response.json());
  }
  if (value === undefined) return null;
  if (!validate(value)) throw new Error(`Invalid mock record: ${key}`);
  return structuredClone(value);
}

export async function writeMockStorage<T>(key: string, value: T): Promise<void> {
  if (!localPreview) {
    records.set(key, structuredClone(value));
    return;
  }
  const response = await fetch(endpoint(key), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: value }),
  });
  if (!response.ok) throw new Error(`Cannot save mock record: ${key}`);
}
