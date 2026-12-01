import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
}
const reply = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } })

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (request.method !== 'POST') return reply(405, { error: 'Method not allowed' })
  try {
    const token = request.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
    if (!token) return reply(401, { error: 'Authentication required' })
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: auth, error: authError } = await admin.auth.getUser(token)
    if (authError || !auth.user) return reply(401, { error: 'Authentication required' })
    const body = await request.json().catch(() => null)
    const id = body?.tmdb_id
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return reply(400, { error: 'Invalid movie ID' })

    const { data: existing, error: lookupError } = await admin.from('movies').select('id').eq('tmdb_id', id).maybeSingle()
    if (lookupError) return reply(503, { error: 'Catalog unavailable' })
    if (existing) return reply(200, { id: existing.id })

    const key = Deno.env.get('TMDB_KEY')
    if (!key) return reply(503, { error: 'Catalog unavailable' })
    const url = new URL(`https://api.themoviedb.org/3/movie/${id}`)
    const requestedLanguage = body?.language
    const language = ['pt-BR', 'en-US', 'es-ES'].includes(requestedLanguage) ? requestedLanguage : 'pt-BR'
    url.searchParams.set('language', language)
    const headers = key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : undefined
    if (!headers) url.searchParams.set('api_key', key)
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(5000) })
    if (response.status === 404) return reply(404, { error: 'Movie not found' })
    if (!response.ok) return reply(503, { error: 'Catalog unavailable' })
    const movie = await response.json()
    const title = typeof movie.title === 'string' ? movie.title.trim() : ''
    if (movie.id !== id || !title || title.length > 500) return reply(502, { error: 'Invalid catalog response' })
    const year = Number(movie.release_date?.slice(0, 4))
    const poster = typeof movie.poster_path === 'string' && /^\/[a-zA-Z0-9]+\.(jpg|png|webp)$/.test(movie.poster_path)
      ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null
    const { error: insertError } = await admin.from('movies').upsert({
      tmdb_id: id, title, poster_url: poster,
      year: year >= 1888 && year <= new Date().getFullYear() + 2 ? year : null,
    }, { onConflict: 'tmdb_id', ignoreDuplicates: true })
    if (insertError) return reply(503, { error: 'Catalog unavailable' })
    const { data, error } = await admin.from('movies').select('id').eq('tmdb_id', id).single()
    return error ? reply(503, { error: 'Catalog unavailable' }) : reply(200, { id: data.id })
  } catch {
    return reply(503, { error: 'Catalog unavailable' })
  }
})
