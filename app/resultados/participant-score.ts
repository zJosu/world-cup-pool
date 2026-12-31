// Scores one participant across every phase. The leaderboard and the results page
// both use it, so their totals cannot drift apart.

import type { Resultado } from '@/app/predicciones/standings'
import {
  awardsPoints, bracketPoints, classificationGroupPoints, matchPoints, signoFromGoles,
  type AwardPicks, type AwardPoints, type ClasifGroupResult, type KnockoutScoreResult, type PhasePoints,
} from './scoring'

export type OfficialMatchRow = {
  id: number
  grupo: string | null
  fase: string | null
  jornada: number // matchday in the group stage, slot inside a knockout round
  equipo_local_id: number
  equipo_visitante_id: number
  goles_local_oficial: number | null
  goles_visitante_oficial: number | null
}

export type BracketRow = { ronda: string; slot: number; ganador_equipo_id: number }

export type OfficialResults = {
  groupMatches: OfficialMatchRow[]
  /** Teams of each group in final order. */
  groupOrder: Map<string, number[]>
  /** Groups with their 6 matches played, the only ones that award points. */
  closedGroups: Set<string>
  awards: AwardPicks | null
  /** "ronda:slot" → winner equipo_id. */
  bracket: Map<string, number>
  /** "ronda:slot" → official score. */
  koScores: Map<string, { gl: number; gv: number }>
}

export type ParticipantPicks = {
  matches: { partido_id: number; resultado: Resultado; goles_local: number | null; goles_visitante: number | null }[]
  groups: { grupo: string; equipo_id: number; posicion: number }[]
  awards: AwardPicks | null
  bracket: BracketRow[]
  koScores: { ronda: string; slot: number; goles_local: number; goles_visitante: number }[]
}

export type ParticipantScore = {
  phases: PhasePoints
  /** partido_id → points, or null without an official result or a prediction. */
  matchPts: Map<number, 3 | 1 | 0 | null>
  exactos: number
  acertados1x2: number
  clasif: ClasifGroupResult[]
  awards: AwardPoints
  bracket: KnockoutScoreResult
  koExact: number
}

export function bracketMap(rows: BracketRow[]): Map<string, number> {
  return new Map(rows.map((r) => [`${r.ronda}:${r.slot}`, r.ganador_equipo_id]))
}

/** Final order of every group: points, goal difference, goals scored, team name. */
function computeGroupOrder(matches: OfficialMatchRow[], teamNames: Map<number, string>): Map<string, number[]> {
  const groups = new Map<string, Map<number, { pts: number; dg: number; gf: number }>>()
  for (const m of matches) {
    if (!groups.has(m.grupo!)) groups.set(m.grupo!, new Map())
    const group = groups.get(m.grupo!)!
    for (const id of [m.equipo_local_id, m.equipo_visitante_id]) {
      if (!group.has(id)) group.set(id, { pts: 0, dg: 0, gf: 0 })
    }
    const gl = m.goles_local_oficial
    const gv = m.goles_visitante_oficial
    if (gl == null || gv == null) continue
    const home = group.get(m.equipo_local_id)!
    const away = group.get(m.equipo_visitante_id)!
    home.gf += gl; home.dg += gl - gv
    away.gf += gv; away.dg += gv - gl
    const signo = signoFromGoles(gl, gv)
    if (signo === 'L') home.pts += 3
    else if (signo === 'V') away.pts += 3
    else { home.pts++; away.pts++ }
  }

  const name = (id: number) => teamNames.get(id) ?? ''
  const order = new Map<string, number[]>()
  for (const [grupo, teams] of groups) {
    const sorted = [...teams.entries()].sort(([idA, a], [idB, b]) =>
      b.pts - a.pts || b.dg - a.dg || b.gf - a.gf || name(idA).localeCompare(name(idB)))
    order.set(grupo, sorted.map(([id]) => id))
  }
  return order
}

export function buildOfficialResults({ matches, teamNames, awards, bracket }: {
  matches: OfficialMatchRow[]
  teamNames: Map<number, string>
  awards: (AwardPicks & { campeon_equipo_id: number | null }) | null
  bracket: BracketRow[]
}): OfficialResults {
  const groupMatches = matches.filter((m) => m.grupo != null)

  const played = new Map<string, number>()
  for (const m of groupMatches) {
    if (m.goles_local_oficial == null || m.goles_visitante_oficial == null) continue
    played.set(m.grupo!, (played.get(m.grupo!) ?? 0) + 1)
  }

  const winners = bracketMap(bracket)
  // Fallback: the champion from the awards form counts as the winner of the final.
  if (!winners.has('F:1') && awards?.campeon_equipo_id) winners.set('F:1', awards.campeon_equipo_id)

  const koScores = new Map<string, { gl: number; gv: number }>()
  for (const m of matches) {
    if (m.grupo != null || !m.fase || m.goles_local_oficial == null || m.goles_visitante_oficial == null) continue
    koScores.set(`${m.fase}:${m.jornada}`, { gl: m.goles_local_oficial, gv: m.goles_visitante_oficial })
  }

  return {
    groupMatches,
    groupOrder: computeGroupOrder(groupMatches, teamNames),
    closedGroups: new Set([...played].filter(([, n]) => n >= 6).map(([grupo]) => grupo)),
    awards,
    bracket: winners,
    koScores,
  }
}

export function scoreParticipant(official: OfficialResults, picks: ParticipantPicks): ParticipantScore {
  // Phase 1: group-stage matches
  const predById = new Map(picks.matches.map((p) => [p.partido_id, p]))
  const matchPts: ParticipantScore['matchPts'] = new Map()
  let grupos = 0
  let exactos = 0
  let acertados1x2 = 0
  for (const m of official.groupMatches) {
    const pts = matchPoints(
      { goles_local: m.goles_local_oficial, goles_visitante: m.goles_visitante_oficial },
      predById.get(m.id),
    )
    matchPts.set(m.id, pts)
    grupos += pts ?? 0
    if (pts === 3) exactos++
    else if (pts === 1) acertados1x2++
  }

  // Phase 2: group classification
  const clasif = classificationGroupPoints(picks.groups, official.groupOrder, official.closedGroups)

  // Phase 3: awards and best XI
  const awards = awardsPoints(official.awards, picks.awards)

  // Phase 4: bracket, plus +1 per exact score. Exact scores are predicted on the real
  // fixture, so they do not depend on the pairings of the participant's bracket.
  const bracket = bracketPoints(bracketMap(picks.bracket), official.bracket)
  let koExact = 0
  for (const p of picks.koScores) {
    const off = official.koScores.get(`${p.ronda}:${p.slot}`)
    if (off && off.gl === p.goles_local && off.gv === p.goles_visitante) koExact++
  }

  return {
    phases: {
      grupos,
      clasif: clasif.reduce((sum, r) => sum + r.pts, 0),
      awards: awards.total,
      knockout: bracket.total + koExact,
    },
    matchPts, exactos, acertados1x2, clasif, awards, bracket, koExact,
  }
}
