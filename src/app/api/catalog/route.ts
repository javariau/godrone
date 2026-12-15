// GET /api/catalog — katalog publik untuk pelanggan login (anon read + RLS).
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const sb = getServiceClient();
  const { data: merchants } = await sb.from('merchants').select('*').eq('is_active', true).limit(1);
  const merchant = merchants?.[0] || null;
  if (!merchant) return NextResponse.json({ merchant: null, menu: [] });

  const { data: menu } = await sb.from('menu_items').select('*').eq('merchant_id', merchant.id).order('created_at');
  return NextResponse.json({ merchant, menu: menu || [] });
}
