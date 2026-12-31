import { ListOrdered, Trophy, Target } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { cookies } from 'next/headers'
import type { AwardPicks } from '@/app/resultados/scoring'
import {
  buildOfficialResults, scoreParticipant,
  type BracketRow, type OfficialMatchRow, type ParticipantPicks,
} from '@/app/resultados/participant-score'
import { grandTotal } from '@/app/resultados/phase-totals'
import { fetchAll } from '@/utils/supabase/fetch-all'

type ByUser<T> = T & { usuario_id: string }

type ExtrasRow = ByUser<AwardPicks & { campeon_equipo_id: number | null }>

type OficialRow = AwardPicks & { campeon_equipo_id: number | null }

type UsuarioRow = { id: string; nombre: string }

type Fila = {
  id: string
  nombre: string
  total: number
  desglose: { partidos: number; clasif: number; premios: number; cuadro: number; aciertosExactos: number; acertados1x2: number }
}

const MEDAL: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' }

function groupByUser<T>(rows: ByUser<T>[] | null): Map<string, ByUser<T>[]> {
  const byUser = new Map<string, ByUser<T>[]>()
  for (const r of rows ?? []) {
    if (!byUser.has(r.usuario_id)) byUser.set(r.usuario_id, [])
    byUser.get(r.usuario_id)!.push(r)
  }
  return byUser
}

export default async function ClasificacionPage() {
  const cookieStore = await cookies()
  const supabase = createClient(cookieStore)

  const { data: { user } } = await supabase.auth.getUser()

  const [
    { data: usuariosData },
    { data: extrasData },
    { data: prediccionesData },
    { data: partidosData },
    { data: oficialData },
    { data: clasifPicksData },
    { data: bracketData },
    { data: realBracketData },
    { data: koScoresData },
    { data: equiposData },
  ] = await Promise.all([
    supabase.from('usuarios').select('id, nombre'),
    supabase.from('predicciones_extras').select('usuario_id, campeon_equipo_id, pichichi_jugador_id, mvp_jugador_id, guante_oro_jugador_id, joven_jugador_id, best_xi'),
    fetchAll((f, t) => supabase.from('predicciones').select('usuario_id, partido_id, resultado, goles_local, goles_visitante').order('usuario_id').order('partido_id').range(f, t)),
    supabase.from('partidos').select('id, grupo, fase, jornada, equipo_local_id, equipo_visitante_id, goles_local_oficial, goles_visitante_oficial').limit(1000),
    supabase.from('resultados_oficiales').select('campeon_equipo_id, pichichi_jugador_id, mvp_jugador_id, guante_oro_jugador_id, joven_jugador_id, best_xi').eq('id', 1).maybeSingle(),
    fetchAll((f, t) => supabase.from('clasificaciones_grupos').select('usuario_id, grupo, equipo_id, posicion').order('usuario_id').order('grupo').order('posicion').range(f, t)),
    fetchAll((f, t) => createAdminClient().from('predicciones_bracket').select('usuario_id, ronda, slot, ganador_equipo_id').order('usuario_id').order('ronda').order('slot').range(f, t)),
    createAdminClient().from('resultados_bracket').select('ronda, slot, ganador_equipo_id'),
    fetchAll((f, t) => createAdminClient().from('predicciones_marcadores_ko').select('usuario_id, ronda, slot, goles_local, goles_visitante').order('usuario_id').order('ronda').order('slot').range(f, t)),
    supabase.from('equipos').select('id, nombre'),
  ])

  const usuarios = (usuariosData ?? []) as UsuarioRow[]
  const extras = (extrasData ?? []) as ExtrasRow[]

  const official = buildOfficialResults({
    matches: (partidosData ?? []) as OfficialMatchRow[],
    teamNames: new Map(((equiposData ?? []) as { id: number; nombre: string }[]).map((e) => [e.id, e.nombre])),
    awards: (oficialData ?? null) as OficialRow | null,
    bracket: (realBracketData ?? []) as BracketRow[],
  })

  const submittedIds = new Set(
    extras.filter((e) => e.campeon_equipo_id != null || e.pichichi_jugador_id != null).map((e) => e.usuario_id),
  )

  const extrasByUser = new Map(extras.map((e) => [e.usuario_id, e]))
  const predsByUser = groupByUser(prediccionesData as ByUser<ParticipantPicks['matches'][number]>[] | null)
  const clasifPicksByUser = groupByUser(clasifPicksData as ByUser<ParticipantPicks['groups'][number]>[] | null)
  const bracketByUser = groupByUser(bracketData as ByUser<BracketRow>[] | null)
  const koScoresByUser = groupByUser(koScoresData as ByUser<ParticipantPicks['koScores'][number]>[] | null)

  const filas: Fila[] = usuarios
    .filter((u) => submittedIds.has(u.id))
    .map((u) => {
      const score = scoreParticipant(official, {
        matches: predsByUser.get(u.id) ?? [],
        groups: clasifPicksByUser.get(u.id) ?? [],
        awards: extrasByUser.get(u.id) ?? null,
        bracket: bracketByUser.get(u.id) ?? [],
        koScores: koScoresByUser.get(u.id) ?? [],
      })
      return {
        id: u.id,
        nombre: u.nombre,
        total: grandTotal(score.phases),
        desglose: {
          partidos: score.phases.grupos,
          clasif: score.phases.clasif,
          premios: score.phases.awards,
          cuadro: score.phases.knockout,
          aciertosExactos: score.exactos,
          acertados1x2: score.acertados1x2,
        },
      }
    })

  filas.sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre))

  return (
    <div className="min-h-full">
      <div className="sticky top-0 z-40 relative overflow-hidden hero-bg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/cris-leo-ney.png"
          alt="Jugadores del Mundial"
          className="w-full h-auto block md:max-h-[300px] md:object-contain md:object-center"
          style={{ display: 'block' }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.7) 40%, rgba(0,0,0,0) 100%)',
          }}
        />
        <div className="absolute bottom-0 left-0 right-0 z-10 px-4 pb-5">
          <div className="flex items-center gap-2 mb-1.5">
            <ListOrdered size={13} style={{ color: '#C9A84C' }} />
            <span
              className="text-[10px] font-bold uppercase tracking-widest"
              style={{ color: '#C9A84C' }}
            >
              FIFA WORLD CUP 2026
            </span>
          </div>
          <h1 className="text-3xl font-black text-white tracking-tight">Clasificación</h1>
        </div>
        <div className="absolute bottom-0 left-0 right-0 z-10 h-[4px] fifa-rainbow" />
      </div>

      <div className="px-4 py-5">
        {filas.length === 0 ? (
          <div className="py-10 flex flex-col items-center gap-3 text-center">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center"
              style={{ background: '#f0e8c8' }}
            >
              <Trophy size={28} style={{ color: '#C9A84C' }} />
            </div>
            <p className="text-gray-500 text-sm font-medium">Aún no hay participantes</p>
            <p className="text-gray-400 text-xs max-w-xs">
              Cuando alguien envíe su porra aparecerá aquí.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filas.map((p, i) => {
              const pos = i + 1
              const isMe = p.id === user?.id
              const medal = MEDAL[pos]
              return (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl shadow-sm px-4 py-3"
                  style={
                    isMe
                      ? { boxShadow: '0 0 0 2px #004d40', background: 'rgba(0,77,64,0.03)' }
                      : undefined
                  }
                >
                  <div className="flex items-center gap-3">
                    <div className="w-7 shrink-0 flex items-center justify-center">
                      {medal ? (
                        <span className="text-lg">{medal}</span>
                      ) : (
                        <span className="text-[13px] font-black tabular-nums text-gray-400">{pos}</span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-900 truncate">
                        {p.nombre}
                        {isMe && (
                          <span
                            className="ml-1.5 text-[10px] font-black uppercase tracking-wide"
                            style={{ color: '#004d40' }}
                          >
                            (tú)
                          </span>
                        )}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-gray-400 flex-wrap">
                        <span className="flex items-center gap-0.5">
                          <Target size={9} /> {p.desglose.aciertosExactos} exactos
                        </span>
                        <span className="opacity-60">·</span>
                        <span>{p.desglose.acertados1x2} 1X2</span>
                        {p.desglose.clasif > 0 && (
                          <>
                            <span className="opacity-60">·</span>
                            <span style={{ color: '#004d40' }}>+{p.desglose.clasif} clasif</span>
                          </>
                        )}
                        {p.desglose.premios > 0 && (
                          <>
                            <span className="opacity-60">·</span>
                            <span style={{ color: '#b58a1f' }}>+{p.desglose.premios} premios</span>
                          </>
                        )}
                        {p.desglose.cuadro > 0 && (
                          <>
                            <span className="opacity-60">·</span>
                            <span style={{ color: '#7c3aed' }}>+{p.desglose.cuadro} cuadro</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className="text-lg font-black tabular-nums"
                        style={{ color: p.total > 0 ? '#004d40' : '#cbd5e1' }}
                      >
                        {p.total}
                      </span>
                      <span className="text-[10px] text-gray-400 ml-0.5">pts</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="h-6" />
    </div>
  )
}
