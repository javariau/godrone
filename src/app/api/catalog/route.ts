// GET /api/catalog — katalog untuk pelanggan login.
// Pakai anon client + JWT user → RLS `authenticated` berlaku di cloud.
import { NextResponse } from 'next/server';
import { getAnonClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const sb = await getAnonClient();
  const { data: merchants, error: merchantError } = await sb
    .from('merchants')
    .select('*')
    .eq('is_active', true)
    .order('name')
    .limit(50);
  if (merchantError) return NextResponse.json({ error: 'Katalog restoran belum dapat dimuat.' }, { status: 502 });
  const activeMerchants = merchants ?? [];
  if (activeMerchants.length === 0) return NextResponse.json({ merchant: null, merchants: [], menu: [] });

  const { data: menu, error: menuError } = await sb
    .from('menu_items')
    .select('*')
    .in('merchant_id', activeMerchants.map((merchant) => merchant.id))
    .order('created_at', { ascending: false })
    .limit(300);
  if (menuError) return NextResponse.json({ error: 'Menu restoran belum dapat dimuat.' }, { status: 502 });

  return NextResponse.json({
    merchant: activeMerchants[0],
    merchants: activeMerchants,
    menu: menu ?? [],
  });
}
