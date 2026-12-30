// Restablecer contraseñas y borrar cuentas. Necesita la clave de servicio, por eso
// no puede hacerse desde el navegador. Los permisos los decide la base de datos.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { action, id, password } = await req.json()
    if (action === 'reset_password' && (typeof password !== 'string' || password.length < 8)) {
      return reply(400, { error: 'weak_password' })
    }
    const url = Deno.env.get('SUPABASE_URL')!
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const auth = await caller.rpc('admin_authorize_account', { p_id: id, p_action: action })
    if (auth.error) return reply(403, { error: 'forbidden' })

    const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { error } =
      action === 'reset_password'
        ? await service.auth.admin.updateUserById(id, { password })
        : await service.auth.admin.deleteUser(id)
    return error ? reply(400, { error: 'unknown' }) : reply(200, { ok: true })
  } catch {
    return reply(400, { error: 'unknown' })
  }
})
