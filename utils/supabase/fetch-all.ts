// PostgREST (and therefore Supabase) caps every response at `max_rows`
// (1000 by default), even when the query asks for `.limit(10000)`. Anything
// that can grow past that, such as every participant's predictions, has to be
// read page by page or the extra rows are silently dropped.

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

export const SUPABASE_PAGE_SIZE = 1000

/**
 * Reads every row of a query by requesting consecutive ranges.
 * `page(from, to)` must return the query with `.range(from, to)` applied, and the
 * query needs a deterministic `.order(...)` so pages never overlap or skip rows.
 * Returns the same `{ data, error }` shape as a Supabase query.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => Page<T>,
  pageSize: number = SUPABASE_PAGE_SIZE,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1)
    if (error) return { data: rows, error }
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) return { data: rows, error: null }
  }
}
