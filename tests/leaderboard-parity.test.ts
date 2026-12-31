import { isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhasePoints } from '@/app/resultados/scoring'

// Renders the leaderboard and the results page over the same in-memory data and
// checks that both report the same points for the same participant.

type Row = Record<string, unknown>
let tables: Record<string, Row[]> = {}

/** Top-level column names of a PostgREST select, e.g. "id, team:team_id(id, name)" -> id, team. */
function columns(select: string): string[] {
  const flat = select.replace(/\((?:[^()]|\([^()]*\))*\)/g, '')
  return flat.split(',').map((c) => c.trim().split(':')[0])
}

/** Minimal query builder. It only returns the selected columns, like the real API. */
function query(table: string) {
  let rows = tables[table] ?? []
  let cols: string[] = []
  const result = () => rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null])))
  const q = {
    select: (s: string) => { cols = columns(s); return q },
    eq: (col: string, v: unknown) => { rows = rows.filter((r) => r[col] === v); return q },
    in: (col: string, vs: unknown[]) => { rows = rows.filter((r) => vs.includes(r[col])); return q },
    order: () => q,
    limit: () => q,
    range: (from: number, to: number) => { rows = rows.slice(from, to + 1); return q },
    maybeSingle: async () => ({ data: result()[0] ?? null, error: null }),
    then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: result(), error: null }),
  }
  return q
}

const client = { from: query, auth: { getUser: async () => ({ data: { user: { id: 'u1', email: 'ane@example.com' } } }) } }
vi.mock('next/headers', () => ({ cookies: async () => ({}) }))
vi.mock('@/utils/supabase/server', () => ({ createClient: () => client }))
vi.mock('@/utils/supabase/admin', () => ({ createAdminClient: () => client, isAdminEmail: () => false }))
vi.mock('@/app/resultados/ResultadosClient', () => ({ ResultadosClient: () => null }))
vi.mock('@/components/UserPredictionsSelect', () => ({ UserPredictionsSelect: () => null }))

function findPhasePoints(node: ReactNode): PhasePoints | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findPhasePoints(child)
      if (found) return found
    }
    return null
  }
  if (!isValidElement<{ phasePoints?: PhasePoints; children?: ReactNode }>(node)) return null
  return node.props.phasePoints ?? findPhasePoints(node.props.children)
}

async function totals() {
  const { default: ClasificacionPage } = await import('@/app/clasificacion/page')
  const { default: ResultadosPage } = await import('@/app/resultados/page')
  const { grandTotal } = await import('@/app/resultados/phase-totals')
  const html = renderToStaticMarkup(await ClasificacionPage())
  const leaderboard = Number(/>(\d+)<\/span><span[^>]*>pts</.exec(html)?.[1])
  const results = grandTotal(findPhasePoints(await ResultadosPage({}))!)
  return { leaderboard, results }
}

const NO_AWARDS = {
  pichichi_jugador_id: null, mvp_jugador_id: null, guante_oro_jugador_id: null, joven_jugador_id: null,
  best_xi: null, campeon_equipo_id: null,
}

beforeEach(() => {
  tables = {
    usuarios: [{ id: 'u1', nombre: 'ane' }],
    predicciones_extras: [{ ...NO_AWARDS, usuario_id: 'u1', pichichi_jugador_id: 100, campeon_equipo_id: 17 }],
    resultados_oficiales: [{ ...NO_AWARDS, id: 1 }],
  }
})

describe('leaderboard and results page totals', () => {
  it('both include the best XI', async () => {
    const slots = ['GK', 'LD', 'DF1', 'DF2', 'LI', 'MC1', 'MC2', 'MC3', 'ED', 'DC', 'EI']
    const best_xi = Object.fromEntries(slots.map((slot, i) => [slot, i + 1]))
    tables.resultados_oficiales[0].best_xi = best_xi
    tables.predicciones_extras[0].best_xi = best_xi
    expect(await totals()).toEqual({ leaderboard: 53, results: 53 })
  })

  it('both score the champion set in the awards form when the final has no result yet', async () => {
    tables.resultados_oficiales[0].campeon_equipo_id = 17
    tables.predicciones_bracket = [{ usuario_id: 'u1', ronda: 'F', slot: 1, ganador_equipo_id: 17 }]
    expect(await totals()).toEqual({ leaderboard: 8, results: 8 })
  })

  it('both break a full tie in a group the same way', async () => {
    const names = ['Delta', 'Charlie', 'Bravo', 'Alfa']
    const team = (id: number) => ({ id, nombre: names[id - 1], codigo_bandera: 'xx', grupo: 'A' })
    const pairs = [[1, 2], [3, 4], [1, 3], [2, 4], [1, 4], [2, 3]]
    tables.equipos = [1, 2, 3, 4].map(team)
    tables.partidos = pairs.map(([a, b], i) => ({
      id: i + 1, fecha: '2026-06-12T19:00:00+00:00', grupo: 'A', fase: 'Fase de Grupos', jornada: 1,
      equipo_local_id: a, equipo_visitante_id: b, equipo_local: team(a), equipo_visitante: team(b),
      goles_local_oficial: 0, goles_visitante_oficial: 0,
    }))
    tables.clasificaciones_grupos = [4, 3, 2, 1].map((equipo_id, i) => ({ usuario_id: 'u1', grupo: 'A', equipo_id, posicion: i + 1 }))
    expect(await totals()).toEqual({ leaderboard: 5, results: 5 })
  })

  it('both give +1 for an exact knockout score, without asking for the predicted pairing', async () => {
    const team = (id: number) => ({ id, nombre: `Equipo ${id}`, codigo_bandera: 'xx', grupo: null })
    tables.partidos = [{
      id: 90, fecha: '2026-07-04T21:00:00+00:00', grupo: null, fase: 'R16', jornada: 1,
      equipo_local_id: 14, equipo_visitante_id: 33, equipo_local: team(14), equipo_visitante: team(33),
      goles_local_oficial: 1, goles_visitante_oficial: 2,
    }]
    tables.predicciones_bracket = [
      { usuario_id: 'u1', ronda: 'R32', slot: 1, ganador_equipo_id: 17 },
      { usuario_id: 'u1', ronda: 'R32', slot: 2, ganador_equipo_id: 23 },
    ]
    tables.predicciones_marcadores_ko = [{ usuario_id: 'u1', ronda: 'R16', slot: 1, goles_local: 1, goles_visitante: 2 }]
    expect(await totals()).toEqual({ leaderboard: 1, results: 1 })
  })
})
