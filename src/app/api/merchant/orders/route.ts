// GET /api/merchant/orders — pesanan resto milik mitra login (dengan item).
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase-server';
import { getSession } from '@/lib/session';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (session.role !== 'merchant' && session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const sb = getServiceClient();
  const { data: mu } = await sb.from('merchant_users').select('merchant_id').eq('user_id', session.id).maybeSingle();
  if (!mu) return NextResponse.json({ orders: [] });

  const { data: txns, error } = await sb
    .from('transactions')
    .select('*')
    .eq('merchant_id', mu.merchant_id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // ambil item untuk semua txn sekaligus
  const ids = (txns || []).map((t) => t.id);
  let itemsByTxn: Record<string, any[]> = {};
  if (ids.length) {
    const { data: items } = await sb.from('transaction_items').select('*').in('transaction_id', ids);
    for (const it of items || []) {
      (itemsByTxn[it.transaction_id] ||= []).push(it);
    }
  }
  const orders = (txns || []).map((t) => ({ ...t, items: itemsByTxn[t.id] || [] }));
  return NextResponse.json({ orders });
}
