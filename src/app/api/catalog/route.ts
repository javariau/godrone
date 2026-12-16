// GET /api/catalog — katalog untuk pelanggan login.
// Pakai anon client + JWT user → RLS `authenticated` berlaku di cloud.
import { NextResponse } from 'next/server';
import { getAnonClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const sb = await getAnonClient();
  const { data: merchants } = await sb.from('merchants').select('*').eq('is_active', true).limit(1);
  const merchant = merchants?.[0] || null;
  if (!merchant) return NextResponse.json({ merchant: null, menu: [] });

  const { data: menu } = await sb.from('menu_items').select('*').eq('merchant_id', merchant.id).order('created_at');
  return NextResponse.json({ merchant, menu: menu || [] });
}
