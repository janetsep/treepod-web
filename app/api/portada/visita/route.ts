import { NextRequest, NextResponse } from 'next/server';
import { bookingExposure, readTicket } from '@/lib/home-experiment';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: NextRequest) {
  const exposure = bookingExposure(req.headers.get('cookie') || '');
  if (req.headers.get('origin') !== req.nextUrl.origin || !exposure || await req.text() !== exposure.variant) return new NextResponse(null, {status:403});
  const {error} = await supabaseAdmin.from('portada_visitas_v1').upsert(exposure, {onConflict:'id',ignoreDuplicates:true});
  return new NextResponse(null, {status:error ? 503 : 204});
}

export async function DELETE(req: NextRequest) {
  if (req.headers.get('origin') !== req.nextUrl.origin) return new NextResponse(null,{status:403});
  const exposure = readTicket(await req.text());
  if (!exposure) return new NextResponse(null,{status:204});
  // A withdrawal also wins against a delayed first impression.
  const {error} = await supabaseAdmin.from('portada_visitas_v1').upsert({...exposure, withdrawn:true});
  return new NextResponse(null, {status:error ? 503 : 204});
}
