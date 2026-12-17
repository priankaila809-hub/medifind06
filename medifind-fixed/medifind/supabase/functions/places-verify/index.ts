// Supabase Edge Function: Google Places lookups for pharmacy owners. NOT YET DEPLOYED OR TESTED.
// The Google key exists only here, as a secret:  supabase secrets set GOOGLE_MAPS_API_KEY=... ALLOWED_ORIGIN=https://your-site.netlify.app
// Enable "Places API (New)" in Google Cloud and restrict the key to that API.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'

const KEY = Deno.env.get('GOOGLE_MAPS_API_KEY') ?? ''
const ORIGIN = Deno.env.get('ALLOWED_ORIGIN') ?? ''
const DAILY_LIMIT = 10
const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Vary': 'Origin',
}
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })

// same rules as js/services/verify.js
const STOP = new Set('pharmacy pharma medico drug drugs house store stores and the medicine medical hall ltd limited chemist dhaka bangladesh road rd bazar bazaar market'.split(' '))
const words = (s = '') => s.toLowerCase().match(/[a-z0-9]+/g) ?? []
const toks = (s?: string) => { const w = words(s), k = w.filter(x => !STOP.has(x)); return new Set(k.length ? k : w) }
const overlap = (a?: string, b?: string, size = Math.min) => {
  const A = toks(a), B = toks(b)
  if (!A.size || !B.size) return 0
  let n = 0
  A.forEach(w => B.has(w) && n++)
  return n / size(A.size, B.size)
}
const compare = (app: any, p: any) =>
  overlap(app.name, p.name, Math.max) >= .6 &&
  overlap(app.address, p.address) >= .5 &&
  (!p.businessStatus || p.businessStatus === 'OPERATIONAL')
    ? 'verified'
    : 'mismatch'

// Essentials/Pro-level fields only. Phone numbers are a more expensive field tier.
const MASK = 'places.id,places.displayName,places.formattedAddress,places.location,places.businessStatus'
const shape = (p: any) => ({
  id: p.id,
  name: p.displayName?.text,
  address: p.formattedAddress,
  lat: p.location?.latitude,
  lng: p.location?.longitude,
  businessStatus: p.businessStatus,
  phone: null,
})

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (!KEY) return json({ error: 'Google Maps key is not configured.' }, 503)

  const auth = req.headers.get('Authorization') ?? ''
  const asUser = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: auth } } }
  )
  const { data: { user } } = await asUser.auth.getUser()
  if (!user) return json({ error: 'Log in first' }, 401)

  const body = await req.json().catch(() => ({}))
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  if (body.action === 'search') {
    const q = String(body.query ?? '').trim().slice(0, 120)
    if (q.length < 4) return json({ error: 'Query too short' }, 400)

    const { data: n } = await admin.rpc('bump_place_lookup', { uid: user.id })
    if ((n ?? 0) > DAILY_LIMIT) {
      return json({ error: 'Daily location search limit reached. Enter your location manually.' }, 429)
    }

    const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': MASK },
      body: JSON.stringify({ textQuery: q, maxResultCount: 5, regionCode: 'BD' }),
    })
    if (!r.ok) return json({ error: 'Google lookup failed' }, 502)
    return json({ results: ((await r.json()).places ?? []).map(shape) })
  }

  if (body.action === 'select') {
    if (!body.applicationId || !body.placeId) {
      return json({ error: 'applicationId and placeId are required' }, 400)
    }

    const { data: app } = await asUser
      .from('pharmacy_applications')
      .select('id,status,address,pharmacies(name)')
      .eq('id', body.applicationId)
      .single() // RLS: own application only
    if (!app || !['draft', 'needs_info', 'rejected'].includes(app.status)) {
      return json({ error: 'Not allowed' }, 403)
    }

    const { data: n } = await admin.rpc('bump_place_lookup', { uid: user.id })
    if ((n ?? 0) > DAILY_LIMIT) {
      return json({ error: 'Daily location search limit reached. Enter your location manually.' }, 429)
    }

    const r = await fetch('https://places.googleapis.com/v1/places/' + encodeURIComponent(String(body.placeId)), {
      headers: { 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': MASK.replaceAll('places.', '') },
    })
    if (!r.ok) return json({ error: 'Listing not found' }, 404)

    const place = shape(await r.json())
    const status = compare({ name: (app as any).pharmacies?.name, address: app.address }, place)
    const { error: upErr } = await admin
      .from('pharmacy_applications')
      .update({
        place_id: place.id,
        place_snapshot: place,
        place_checked_at: new Date().toISOString(),
        loc_status: status,
      })
      .eq('id', app.id)
    if (upErr) return json({ error: 'Could not save location check' }, 500)

    return json({ place, loc_status: status })
  }

  return json({ error: 'Unknown action' }, 400)
})
