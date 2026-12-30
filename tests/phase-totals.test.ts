import { describe, expect, it } from 'vitest'
import { grandTotal, partidosTotal } from '@/app/resultados/phase-totals'

const points = { grupos: 149, clasif: 41, awards: 0, knockout: 2 }

describe('phase totals', () => {
  it('adds every phase once to get the grand total', () => {
    expect(grandTotal(points)).toBe(192)
  })

  it('does not count knockout points in the Partidos card', () => {
    expect(partidosTotal(points)).toBe(149)
  })

  it('keeps the cards consistent with the grand total', () => {
    expect(partidosTotal(points) + points.clasif + points.awards + points.knockout).toBe(grandTotal(points))
  })
})
