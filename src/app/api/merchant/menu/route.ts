// GET /api/merchant/menu — menu resto milik mitra login.
import { NextResponse } from 'next/server';
import { getAnonClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (session.role !== 'merchant') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const sb = await getAnonClient();
  const { data: mu } = await sb.from('merchant_users').select('merchant_id').eq('user_id', session.id).maybeSingle();
  if (!mu) return NextResponse.json({ menu: [] });

  const { data, error } = await sb.from('menu_items').select('*').eq('merchant_id', mu.merchant_id).order('created_at');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ menu: data || [] });
}
