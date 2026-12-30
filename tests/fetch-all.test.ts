import { describe, expect, it } from 'vitest'
import { fetchAll } from '@/utils/supabase/fetch-all'

// Fake table that behaves like PostgREST with max_rows = 1000: it never returns
// more than 1000 rows per request, whatever range is asked for.
function fakeTable(total: number, maxRows = 1000) {
  const all = Array.from({ length: total }, (_, i) => ({ id: i }))
  const calls: [number, number][] = []
  const page = async (from: number, to: number) => {
    calls.push([from, to])
    return { data: all.slice(from, Math.min(to + 1, from + maxRows)), error: null }
  }
  return { page, calls }
}

describe('fetchAll', () => {
  it('returns every row when the table is larger than the server row cap', async () => {
    const { page, calls } = fakeTable(2500)
    const { data, error } = await fetchAll(page)
    expect(error).toBeNull()
    expect(data).toHaveLength(2500)
    expect(new Set(data.map((r) => r.id)).size).toBe(2500)
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })

  it('does one request for a small table', async () => {
    const { page, calls } = fakeTable(88)
    expect((await fetchAll(page)).data).toHaveLength(88)
    expect(calls).toHaveLength(1)
  })

  it('handles an exact multiple of the page size and an empty table', async () => {
    expect((await fetchAll(fakeTable(2000).page)).data).toHaveLength(2000)
    expect((await fetchAll(fakeTable(0).page)).data).toEqual([])
  })

  it('stops and reports the error, keeping the rows read so far', async () => {
    let n = 0
    const page = async () =>
      n++ === 0
        ? { data: Array.from({ length: 1000 }, (_, i) => ({ id: i })), error: null }
        : { data: null, error: { message: 'boom' } }
    const res = await fetchAll(page)
    expect(res.error?.message).toBe('boom')
    expect(res.data).toHaveLength(1000)
  })
})
