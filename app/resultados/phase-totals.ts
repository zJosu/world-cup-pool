import type { PhasePoints } from './scoring'

/** Grand total shown in the points header: every phase is counted exactly once. */
export function grandTotal(p: PhasePoints): number {
  return p.grupos + p.clasif + p.awards + p.knockout
}

/**
 * Total of the "Partidos" breakdown card. It only covers the group-stage matches:
 * knockout exact scores are listed (and counted) in the "Cuadro" card.
 */
export function partidosTotal(p: PhasePoints): number {
  return p.grupos
}
