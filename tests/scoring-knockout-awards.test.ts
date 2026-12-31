import { describe, expect, it } from 'vitest'
import { HARDCODED_R32 } from '@/app/predicciones/bracket'
import { awardsPoints, bracketPoints } from '@/app/resultados/scoring'

/** Full bracket where the lower feeder slot always advances. */
function fullBracket(): Map<string, number> {
  const bracket = new Map<string, number>()
  HARDCODED_R32.forEach((m, i) => bracket.set(`R32:${i + 1}`, m.teamA))
  const rounds = [['R32', 'R16', 8], ['R16', 'QF', 4], ['QF', 'SF', 2], ['SF', 'F', 1]] as const
  for (const [prev, ronda, slots] of rounds) {
    for (let slot = 1; slot <= slots; slot++) {
      bracket.set(`${ronda}:${slot}`, bracket.get(`${prev}:${slot * 2 - 1}`)!)
    }
  }
  return bracket
}

describe('bracketPoints (phase 4)', () => {
  it('gives the maximum of 70 for a perfect bracket', () => {
    expect(bracketPoints(fullBracket(), fullBracket())).toMatchObject({ base: 30, exact: 32, champion: 8, total: 70 })
  })

  it('gives nothing without predictions or without results', () => {
    expect(bracketPoints(new Map(), fullBracket()).total).toBe(0)
    expect(bracketPoints(fullBracket(), new Map()).total).toBe(0)
  })

  it('gives +1 for a winner without the pairing bonus when the opponent is wrong', () => {
    const real = new Map([['R32:1', 17], ['R32:2', 33], ['R16:1', 17]])
    const user = new Map([['R32:1', 17], ['R32:2', 23], ['R16:1', 17]])
    expect(bracketPoints(user, real)).toMatchObject({ base: 2, exact: 0, total: 2 })
  })

  it.each([
    ['R16:1', 'R32', 1],
    ['QF:1', 'R16', 2],
    ['SF:1', 'QF', 4],
    ['F:1', 'SF', 8],
  ])('gives the %s pairing bonus as soon as both teams are known, whoever wins', (key, feeder, bonus) => {
    const teams: [string, number][] = [[`${feeder}:1`, 17], [`${feeder}:2`, 33]]
    const res = bracketPoints(new Map([...teams, [key, 33]]), new Map(teams))
    expect(res).toMatchObject({ base: 2, exact: bonus, champion: 0, total: 2 + bonus })
  })

  it('gives +8 for the champion even when a finalist is wrong', () => {
    const real = new Map([['SF:1', 17], ['SF:2', 9], ['F:1', 17]])
    const user = new Map([['SF:1', 17], ['SF:2', 1], ['F:1', 17]])
    expect(bracketPoints(user, real)).toMatchObject({ base: 1, exact: 0, champion: 8, total: 9 })
  })

  it('does not score the third-place match', () => {
    expect(bracketPoints(new Map([['P3:1', 17]]), new Map([['P3:1', 17]])).total).toBe(0)
  })
})

describe('awardsPoints (phase 3)', () => {
  const SLOTS = ['GK', 'LD', 'DF1', 'DF2', 'LI', 'MC1', 'MC2', 'MC3', 'ED', 'DC', 'EI']
  const xi = (ids: number[]) => Object.fromEntries(ids.map((id, i) => [SLOTS[i], id]))
  const ELEVEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  const none = {
    pichichi_jugador_id: null, mvp_jugador_id: null, guante_oro_jugador_id: null, joven_jugador_id: null, best_xi: null,
  }

  it.each([
    ['pichichi_jugador_id', 8],
    ['mvp_jugador_id', 8],
    ['guante_oro_jugador_id', 5],
    ['joven_jugador_id', 5],
  ])('scores %s with %i points', (field, pts) => {
    expect(awardsPoints({ ...none, [field]: 7 }, { ...none, [field]: 7 }).total).toBe(pts)
    expect(awardsPoints({ ...none, [field]: 7 }, { ...none, [field]: 8 }).total).toBe(0)
  })

  it('gives nothing while the official awards are empty', () => {
    expect(awardsPoints(null, none).total).toBe(0)
    expect(awardsPoints(none, none).total).toBe(0)
    expect(awardsPoints({ ...none, mvp_jugador_id: 7 }, null).total).toBe(0)
  })

  it('gives +3 per best XI player, whatever position they were placed in', () => {
    const user = xi([11, 2, 3, 20, 21, 22, 23, 24, 25, 26, 27])
    expect(awardsPoints({ ...none, best_xi: xi(ELEVEN) }, { ...none, best_xi: user }))
      .toMatchObject({ bestXIAciertos: 3, bestXIFull: false, bestXI: 9, total: 9 })
  })

  it('adds +20 for the complete best XI', () => {
    expect(awardsPoints({ ...none, best_xi: xi(ELEVEN) }, { ...none, best_xi: xi([...ELEVEN].reverse()) }))
      .toMatchObject({ bestXIAciertos: 11, bestXIFull: true, bestXI: 53, total: 53 })
  })

  it('does not score the best XI until all 11 official players are set', () => {
    expect(awardsPoints({ ...none, best_xi: xi(ELEVEN.slice(0, 10)) }, { ...none, best_xi: xi(ELEVEN) }).total).toBe(0)
  })
})
