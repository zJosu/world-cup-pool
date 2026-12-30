// Creates fictional participants with predictions in the LOCAL Supabase stack.
// Refuses to run against anything that is not localhost, so it can never touch production.
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Run through `npm run demo:seed` (needs the local Supabase env).')
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  throw new Error(`Refusing to seed a non-local database: ${url}`)
}
const sb = createClient(url, key, { auth: { persistSession: false } })

// Deterministic PRNG so every run produces the same demo data.
function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32)
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)]
const sign = (a, b) => (a > b ? 'L' : a < b ? 'V' : 'X')
const must = (res, what) => { if (res.error) throw new Error(`${what}: ${res.error.message}`); return res.data }

const PASSWORD = 'demo1234'
const NAMES = ['ane', 'markel', 'leire', 'unai', 'june', 'iker', 'nerea', 'aitor', 'maialen', 'xabier', 'oihane', 'jon', 'amaia', 'asier', 'itziar', 'mikel', 'garazi', 'ander', 'lur', 'koldo']

const equipos = must(await sb.from('equipos').select('*'), 'equipos')
const partidos = must(await sb.from('partidos').select('*').eq('fase', 'Fase de Grupos'), 'partidos')
const jugadores = must(await sb.from('jugadores').select('id, equipo_id, posicion').limit(5000), 'jugadores')

const grupos = [...new Set(equipos.map((e) => e.grupo))].sort()
// Real final group tables from the official results.
const pts = new Map(equipos.map((e) => [e.id, { p: 0, gd: 0, gf: 0 }]))
for (const m of partidos) {
  const a = pts.get(m.equipo_local_id), b = pts.get(m.equipo_visitante_id)
  const [x, y] = [m.goles_local_oficial, m.goles_visitante_oficial]
  a.gf += x; b.gf += y; a.gd += x - y; b.gd += y - x
  if (x > y) a.p += 3; else if (x < y) b.p += 3; else { a.p++; b.p++ }
}
const real = Object.fromEntries(grupos.map((g) => [
  g,
  equipos.filter((e) => e.grupo === g).sort((a, b) => {
    const A = pts.get(a.id), B = pts.get(b.id)
    return B.p - A.p || B.gd - A.gd || B.gf - A.gf || a.id - b.id
  }).map((e) => e.id),
]))

const byPos = (pos) => jugadores.filter((j) => j.posicion === pos)
const XI = { GK: 'portero', LI: 'defensa', LD: 'defensa', DF1: 'defensa', DF2: 'defensa', MC1: 'centrocampista', MC2: 'centrocampista', MC3: 'centrocampista', EI: 'delantero', ED: 'delantero', DC: 'delantero' }

async function ensureUser(email) {
  const { data } = await sb.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  if (data?.user) return data.user.id
  const list = must(await sb.auth.admin.listUsers({ perPage: 200 }), 'listUsers')
  return list.users.find((u) => u.email === email).id
}

await ensureUser('admin@example.com')

for (const [i, name] of NAMES.entries()) {
  const r = rng(1000 + i)
  const skill = 0.35 + r() * 0.35 // how often this participant follows the real result
  const id = await ensureUser(`${name}@example.com`)

  const preds = partidos.map((m) => {
    let gl, gv
    if (r() < skill) { gl = m.goles_local_oficial; gv = m.goles_visitante_oficial }
    else { gl = Math.floor(r() * 4); gv = Math.floor(r() * 3) }
    return { usuario_id: id, partido_id: m.id, resultado: sign(gl, gv), goles_local: gl, goles_visitante: gv }
  })
  must(await sb.from('predicciones').upsert(preds, { onConflict: 'usuario_id,partido_id' }), 'predicciones')

  await sb.from('clasificaciones_grupos').delete().eq('usuario_id', id)
  const clasif = []
  const thirds = []
  for (const g of grupos) {
    const order = [...real[g]]
    if (r() > skill) { const k = Math.floor(r() * 3); [order[k], order[k + 1]] = [order[k + 1], order[k]] }
    order.forEach((equipo_id, k) => clasif.push({ usuario_id: id, grupo: g, equipo_id, posicion: k + 1 }))
    thirds.push(order[2])
  }
  must(await sb.from('clasificaciones_grupos').insert(clasif), 'clasificaciones')
  await sb.from('ranking_terceros').delete().eq('usuario_id', id)
  must(await sb.from('ranking_terceros').insert(thirds.slice(0, 8).map((equipo_id, k) => ({ usuario_id: id, equipo_id, posicion: k + 1 }))), 'terceros')

  const best_xi = {}
  const used = new Set()
  for (const [slot, pos] of Object.entries(XI)) {
    let p
    do { p = pick(r, byPos(pos)) } while (used.has(p.id))
    used.add(p.id); best_xi[slot] = p.id
  }
  must(await sb.from('predicciones_extras').upsert({
    usuario_id: id,
    campeon_equipo_id: pick(r, equipos).id,
    pichichi_jugador_id: pick(r, byPos('delantero')).id,
    mvp_jugador_id: pick(r, byPos('centrocampista')).id,
    guante_oro_jugador_id: pick(r, byPos('portero')).id,
    joven_jugador_id: pick(r, byPos('delantero')).id,
    best_xi,
  }, { onConflict: 'usuario_id' }), 'extras')
}
console.log(`Seeded ${NAMES.length} demo users (password: ${PASSWORD}) + admin@example.com`)
