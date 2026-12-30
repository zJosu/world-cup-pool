import { describe, expect, it } from 'vitest'
import { computeGroupStandings, type Resultado } from '@/app/predicciones/standings'

const equipos = [1, 2, 3, 4].map((id) => ({ id, nombre: `T${id}`, codigo_bandera: 'xx', grupo: 'A' }))
const partidos = [
  { id: 1, grupo: 'A', equipo_local_id: 1, equipo_visitante_id: 2 },
  { id: 2, grupo: 'A', equipo_local_id: 3, equipo_visitante_id: 4 },
  { id: 3, grupo: 'A', equipo_local_id: 1, equipo_visitante_id: 3 },
]

describe('computeGroupStandings', () => {
  it('awards 3 points per win and 1 per draw', () => {
    const picks = new Map<number, Resultado>([[1, 'L'], [2, 'X'], [3, 'V']])
    const rows = computeGroupStandings(equipos, partidos, picks).get('A')!
    const byId = Object.fromEntries(rows.map((r) => [r.equipo_id, r]))
    expect(byId[1]).toMatchObject({ pj: 2, g: 1, p: 1, puntos: 3 })
    expect(byId[3]).toMatchObject({ pj: 2, g: 1, e: 1, puntos: 4 })
    expect(byId[2]).toMatchObject({ pj: 1, p: 1, puntos: 0 })
  })
  it('sorts by points and breaks ties by team id', () => {
    const picks = new Map<number, Resultado>([[1, 'X'], [2, 'X']])
    const order = computeGroupStandings(equipos, partidos, picks).get('A')!.map((r) => r.equipo_id)
    expect(order).toEqual([1, 2, 3, 4])
  })
  it('ignores matches without a pick', () => {
    const rows = computeGroupStandings(equipos, partidos, new Map()).get('A')!
    expect(rows.every((r) => r.pj === 0 && r.puntos === 0)).toBe(true)
  })
})
