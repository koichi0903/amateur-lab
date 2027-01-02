type SearchRead<T,E> = { data: T[] | null; count: number | null; error: E | null };
type SearchError = { code?: string; message?: string };

export async function readSearchPage<T,E extends SearchError>(
  exact: () => PromiseLike<SearchRead<T,E>>,
  lookahead: () => PromiseLike<SearchRead<T,E>>,
  offset: number,
  pageSize: number,
) {
  const first = await exact();
  if (!first.error) {
    const rows = first.data ?? [];
    return { rows, total: first.count, hasNext: first.count !== null && offset + rows.length < first.count, error: null as E | null, recovered: false };
  }
  // A verified statement-timeout on the combined count/data query can hide valid rows.
  // Retry just the retrieval, with one extra row, never invent an exact total.
  if (first.error.code !== "57014") return { rows: [] as T[], total: null, hasNext: false, error: first.error, recovered: false };
  const retry = await lookahead();
  if (retry.error) return { rows: [] as T[], total: null, hasNext: false, error: retry.error, recovered: false };
  const retrieved = retry.data ?? [];
  const hasNext = retrieved.length > pageSize;
  const rows = retrieved.slice(0,pageSize);
  const total = !hasNext && (offset === 0 || rows.length > 0) ? offset + rows.length : null;
  return { rows, total, hasNext, error: null as E | null, recovered: true };
}
