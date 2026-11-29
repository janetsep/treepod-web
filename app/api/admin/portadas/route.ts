import { getVerifiedAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function GET(request: Request) {
  if (!await getVerifiedAdmin(request)) return Response.json({error:'No autorizado'}, {status:401});
  const { data, error } = await supabaseAdmin.rpc('resultados_portadas_por_edicion');
  if (error) return Response.json({error:'No se pudieron consultar los resultados.'}, {status:503});
  return Response.json(data, {headers:{'Cache-Control':'private, no-store'}});
}
