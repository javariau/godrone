// GET /api/my/orders — daftar pesanan milik pelanggan login.
import { NextResponse } from 'next/server';
import { getAnonClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const sb = await getAnonClient();
  const { data, error } = await sb
    .from('transactions')
    .select('*')
    .eq('user_id', session.id)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ orders: data || [] });
}
