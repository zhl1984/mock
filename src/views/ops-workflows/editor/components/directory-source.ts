export type DirectoryRow = { path: string; count: number };

/** Group paths at every depth; root files deliberately have their own output. */
export function scanDirectory(
  files: Iterable<Pick<File, "webkitRelativePath">>,
) {
  const counts = new Map<string, number>();
  let root = "";
  for (const file of files) {
    const [name, ...parts] = file.webkitRelativePath.split("/");
    if (parts.length === 0) continue;
    root = name;
    const directories = parts.slice(0, -1);
    const paths = directories.length
      ? directories.map((_, i) => directories.slice(0, i + 1).join("/"))
      : ["."];
    for (const path of paths) counts.set(path, (counts.get(path) ?? 0) + 1);
  }
  return {
    root,
    rows: Array.from(counts, ([path, count]) => ({ path, count })).sort(
      (a, b) => a.path.localeCompare(b.path),
    ),
  };
}

/** Read the saved directory snapshot defensively; it never contains file bytes. */
export function readDirectories(
  value: string | number | undefined,
): DirectoryRow[] {
  const parsed = parseArray(value);
  return parsed.filter(
    (row): row is DirectoryRow =>
      !!row &&
      typeof row === "object" &&
      "path" in row &&
      typeof row.path === "string" &&
      "count" in row &&
      typeof row.count === "number",
  );
}

/** Saved checkboxes use relative path as identity; switching roots clears selections. */
export function readRoutes(value: string | number | undefined): string[] {
  return parseArray(value).filter(
    (item): item is string => typeof item === "string",
  );
}

function parseArray(value: string | number | undefined): unknown[] {
  try {
    const parsed: unknown = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
