export type SortDirection = "asc" | "desc";

export interface SortRequest<K extends string> {
  key: K;
  dir: SortDirection;
}

function isAllowed<K extends string>(allowed: readonly K[], value: string): value is K {
  return allowed.some((key) => key === value);
}

/**
 * Read `sort` and `dir` from a request URL. `sort` must be one of `allowed`;
 * `dir` defaults to `desc` and requires `sort`. `sort` is undefined when neither
 * was given; `error` describes an invalid one.
 */
export function parseSortParams<K extends string>(
  url: URL,
  allowed: readonly K[],
): { sort?: SortRequest<K>; error?: string } {
  const rawKey = url.searchParams.get("sort");
  const rawDir = url.searchParams.get("dir");
  if (rawKey === null) {
    return rawDir === null ? {} : { error: "Invalid sort direction" };
  }
  if (!isAllowed(allowed, rawKey)) return { error: "Invalid sort" };
  if (rawDir !== null && rawDir !== "asc" && rawDir !== "desc") {
    return { error: "Invalid sort direction" };
  }
  return { sort: { key: rawKey, dir: rawDir ?? "desc" } };
}
