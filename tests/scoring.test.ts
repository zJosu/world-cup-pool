import { describe, expect, it } from 'vitest'
import { classificationGroupPoints, matchPoints, signoFromGoles } from '@/app/resultados/scoring'

describe('signoFromGoles', () => {
  it('maps goals to 1X2', () => {
    expect(signoFromGoles(2, 1)).toBe('L')
    expect(signoFromGoles(0, 0)).toBe('X')
    expect(signoFromGoles(0, 3)).toBe('V')
  })
})

describe('matchPoints (phase 1)', () => {
  const official = { goles_local: 2, goles_visitante: 1 }

  it('gives 3 for an exact score', () => {
    expect(matchPoints(official, { resultado: 'L', goles_local: 2, goles_visitante: 1 })).toBe(3)
  })
  it('gives 1 for the right 1X2 with the wrong score', () => {
    expect(matchPoints(official, { resultado: 'L', goles_local: 3, goles_visitante: 0 })).toBe(1)
  })
  it('gives 1 when only the 1X2 pick exists (no score entered)', () => {
    expect(matchPoints(official, { resultado: 'L', goles_local: null, goles_visitante: null })).toBe(1)
  })
  it('gives 0 for a miss', () => {
    expect(matchPoints(official, { resultado: 'V', goles_local: 0, goles_visitante: 1 })).toBe(0)
  })
  it('returns null while the match has no official result or no prediction', () => {
    expect(matchPoints({ goles_local: null, goles_visitante: null }, { resultado: 'L', goles_local: 1, goles_visitante: 0 })).toBeNull()
    expect(matchPoints(official, undefined)).toBeNull()
    expect(matchPoints(undefined, undefined)).toBeNull()
  })
})

describe('classificationGroupPoints (phase 2)', () => {
  const actual = new Map([['A', [1, 2, 3, 4]]])
  const picks = (order: number[]) => order.map((equipo_id, i) => ({ grupo: 'A', equipo_id, posicion: i + 1 }))

  it('gives +5 for the exact group order', () => {
    expect(classificationGroupPoints(picks([1, 2, 3, 4]), actual)[0]).toMatchObject({ pts: 5, tipo: 'exacto' })
  })
  it('gives +2 for the right top two in any order (no stacking with bottom two)', () => {
    expect(classificationGroupPoints(picks([2, 1, 4, 3]), actual)[0]).toMatchObject({ pts: 2, tipo: 'top2' })
  })
  it('gives 0 for a miss and flags incomplete picks', () => {
    expect(classificationGroupPoints(picks([1, 3, 2, 4]), actual)[0]).toMatchObject({ pts: 0, tipo: 'miss' })
    expect(classificationGroupPoints(picks([3, 4, 1, 2]), actual)[0]).toMatchObject({ pts: 0, tipo: 'miss' })
    expect(classificationGroupPoints(picks([1, 2]), actual)[0]).toMatchObject({ pts: 0, tipo: 'sin_pick' })
  })
  it('does not award points for groups that are not closed yet', () => {
    expect(classificationGroupPoints(picks([1, 2, 3, 4]), actual, new Set())[0]).toMatchObject({ pts: 0, tipo: 'pendiente' })
  })
})
